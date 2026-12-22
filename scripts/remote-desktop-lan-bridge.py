"""Control 원격 데스크톱의 같은 망 도우미. 표준 라이브러리만 쓴다.

macOS 15 부터 '로컬 네트워크' 권한이 없는 프로세스(launchd·PM2 로 띄운 node,
Colima 같은 VM)는 같은 망 주소로 나가는 연결이 EHOSTUNREACH 로 막힌다.
애플이 서명한 /usr/bin/python3 는 이 제한을 받지 않으므로, 백엔드가 이 도우미를
띄워 상태 확인·깨우기·연결 중계를 맡긴다. 설정은 docs/remote-desktop.md 참고.

  probe HOST PORT [TIMEOUT_MS]   TCP 로 붙으면 종료 코드 0, 못 붙으면 1
  relay HOST PORT [ACCEPT_MS]    127.0.0.1 의 빈 포트를 열어 번호를 한 줄 출력하고,
                                 받은 연결마다 HOST:PORT 로 양방향 중계한다.
                                 첫 연결을 ACCEPT_MS(기본 20초) 안에 못 받거나
                                 표준 입력이 닫히면(부모 종료) 끝난다.
  wake MAC BROADCAST [PORT ...]  매직 패킷을 보낸다(기본 9번·7번 포트).

인자가 틀리면 종료 코드 2. 주소는 IPv4 숫자만 받아 DNS 를 쓰지 않는다.
주고받는 내용은 어디에도 남기지 않고, 표준 오류에는 진단 한 줄만 쓴다.
"""

import os
import re
import socket
import sys
import threading

OCTET = r"(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])"
IPV4 = re.compile(r"\A" + OCTET + r"(\." + OCTET + r"){3}\Z")
MAC = re.compile(r"\A[0-9a-fA-F]{2}([:-])[0-9a-fA-F]{2}(\1[0-9a-fA-F]{2}){4}\Z")
DIGITS = re.compile(r"\A[0-9]{1,7}\Z")

PROBE_TIMEOUT_MS = 1500
ACCEPT_TIMEOUT_MS = 20000
WAKE_PORTS = (9, 7)
# 중계가 대상에 붙을 때 기다리는 시간(초). 백엔드의 TCP 연결 대기와 같다.
CONNECT_TIMEOUT = 10.0
# 동시에 중계하는 연결 수. FreeRDP 는 보안 협상을 다시 하며 새 연결을 열기도 한다.
MAX_CONNECTIONS = 8
CHUNK = 65536

USAGE = "사용법: probe HOST PORT [TIMEOUT_MS] | relay HOST PORT [ACCEPT_MS] | wake MAC BROADCAST [PORT ...]"


class UsageError(Exception):
    pass


def report(message):
    # 진단 한 줄만 쓴다. 표준 오류가 닫혀 있어도 도우미는 계속 일한다.
    try:
        sys.stderr.write(message + "\n")
        sys.stderr.flush()
    except (OSError, ValueError):
        pass


def describe(error):
    # 주소를 빼고 원인만 남긴다. 예: [Errno 65] No route to host
    if isinstance(error, socket.timeout):
        return "시간 초과"
    return "[Errno {}] {}".format(error.errno, error.strerror) if error.errno else str(error)


def address(value):
    if not IPV4.match(value):
        raise UsageError("주소는 IPv4 숫자만 받습니다")
    return value


def number(value, low, high, label):
    if not DIGITS.match(value) or not low <= int(value) <= high:
        raise UsageError("{} 값이 올바르지 않습니다".format(label))
    return int(value)


def probe(host, port, timeout_ms):
    connection = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    connection.settimeout(timeout_ms / 1000)
    try:
        connection.connect((host, port))
        return 0
    except OSError:
        return 1
    finally:
        connection.close()


def magic_packet(mac):
    target = bytes.fromhex(re.sub("[:-]", "", mac))
    return b"\xff" * 6 + target * 16


def wake(mac, broadcast, ports):
    packet = magic_packet(mac)
    sender = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sender.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        for port in ports:
            sender.sendto(packet, (broadcast, port))
        return 0
    except OSError as error:
        report("깨우기 신호를 보내지 못함: " + describe(error))
        return 1
    finally:
        sender.close()


def pump(source, target):
    # 한쪽에서 받은 바이트를 그대로 다른 쪽에 쓴다. 다 읽으면 상대에게 보내기 끝을 알린다.
    try:
        while True:
            data = source.recv(CHUNK)
            if not data:
                break
            target.sendall(data)
        target.shutdown(socket.SHUT_WR)
    except OSError:
        # 한쪽이 끊기면 반대 방향도 멈추도록 양쪽을 모두 닫는다.
        for side in (source, target):
            try:
                side.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass


def serve(client, host, port, slots):
    upstream = None
    try:
        try:
            upstream = socket.create_connection((host, port), timeout=CONNECT_TIMEOUT)
        except OSError as error:
            report("대상에 연결하지 못함: " + describe(error))
            return
        upstream.settimeout(None)
        for side in (client, upstream):
            try:
                # 화면·입력 지연을 늘리지 않도록 작은 조각도 바로 보낸다. 이미 끊긴 소켓이면 넘어간다.
                side.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            except OSError:
                pass
        back = threading.Thread(target=pump, args=(upstream, client), daemon=True)
        back.start()
        pump(client, upstream)
        back.join()
    finally:
        if upstream is not None:
            upstream.close()
        client.close()
        slots.release()


def watch_parent():
    # 부모(백엔드)가 끝나거나 표준 입력을 닫으면 EOF 가 온다. 그때 모든 중계를 바로 끝낸다.
    try:
        while os.read(0, 4096):
            pass
    except OSError:
        pass
    os._exit(0)


def accept(listener):
    # 받기 전에 상대가 끊은 연결은 건너뛰고 다음 연결을 기다린다.
    while True:
        try:
            return listener.accept()[0]
        except ConnectionAbortedError:
            continue


def relay(host, port, accept_ms):
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        listener.bind(("127.0.0.1", 0))
        listener.listen(MAX_CONNECTIONS)
    except OSError as error:
        report("중계 포트를 열지 못함: " + describe(error))
        return 1
    print(listener.getsockname()[1], flush=True)
    threading.Thread(target=watch_parent, daemon=True).start()
    slots = threading.BoundedSemaphore(MAX_CONNECTIONS)
    listener.settimeout(accept_ms / 1000)
    try:
        client = accept(listener)
    except socket.timeout:
        report("첫 연결이 오지 않아 중계를 끝냄")
        return 1
    listener.settimeout(None)
    while True:
        if slots.acquire(blocking=False):
            threading.Thread(target=serve, args=(client, host, port, slots), daemon=True).start()
        else:
            report("동시 연결이 많아 새 연결을 닫음")
            client.close()
        client = accept(listener)


def main(argv):
    command, arguments = (argv[0], argv[1:]) if argv else ("", [])
    try:
        if command == "probe" and 2 <= len(arguments) <= 3:
            timeout = number(arguments[2], 1, 60000, "대기 시간") if len(arguments) == 3 else PROBE_TIMEOUT_MS
            return probe(address(arguments[0]), number(arguments[1], 1, 65535, "포트"), timeout)
        if command == "relay" and 2 <= len(arguments) <= 3:
            accept = number(arguments[2], 1, 600000, "첫 연결 대기 시간") if len(arguments) == 3 else ACCEPT_TIMEOUT_MS
            return relay(address(arguments[0]), number(arguments[1], 1, 65535, "포트"), accept)
        if command == "wake" and len(arguments) >= 2:
            if not MAC.match(arguments[0]):
                raise UsageError("MAC 주소 형식이 올바르지 않습니다")
            ports = [number(value, 1, 65535, "포트") for value in arguments[2:]] or list(WAKE_PORTS)
            return wake(arguments[0], address(arguments[1]), ports)
    except UsageError as error:
        report(str(error))
        return 2
    report(USAGE)
    return 2


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        sys.exit(130)
