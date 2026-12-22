import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { childProcessEnv } from '../../../common/utils/child-process-env.util';
import type {
  DesktopRoute,
  IDesktopNetworkGateway,
} from '../../domain/gateways/desktop-network.gateway.interface';
import {
  isPrivateIPv4,
  probeTcp,
  sendMagicPacket,
  WAKE_PORTS,
} from './remote-desktop-network';

const SCRIPT = 'scripts/remote-desktop-lan-bridge.py';
// 상태 확인은 지금까지처럼 1.5초 안에 붙는지만 본다.
const PROBE_TIMEOUT_MS = 1_500;
// 중계는 첫 연결을 이 시간 안에 못 받으면 스스로 끝난다. 연결표 유효 시간(30초)보다 짧다.
const RELAY_ACCEPT_TIMEOUT_MS = 20_000;
// 도우미가 결과를 내거나 중계 포트를 알릴 때까지 기다리는 한도
const HELPER_TIMEOUT_MS = 5_000;
// 중계 중 도우미가 남기는 진단은 중계마다 이 줄 수까지만 기록한다.
const RELAY_LOG_LINES = 5;

/** 실행 위치(소스·빌드 결과·저장소 루트)와 상관없이 저장소의 같은 망 도우미를 찾는다 */
export function resolveLanBridgeScript(): string {
  const candidates = [
    path.resolve(__dirname, '../../../../../..', SCRIPT),
    path.resolve(process.cwd(), SCRIPT),
    path.resolve(process.cwd(), '../..', SCRIPT),
  ];
  const match = candidates.find((candidate) => existsSync(candidate));
  if (!match) throw new Error(`같은 망 도우미(${SCRIPT})를 찾지 못했습니다.`);
  return match;
}

// 도우미 출력을 줄 단위로 넘긴다. 줄바꿈 없이 길게 이어지는 출력은 잘라 메모리를 막는다.
function readLines(stream: Readable, onLine: (line: string) => void) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk: string) => {
    buffer += chunk;
    let index: number;
    while ((index = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line) onLine(line.slice(0, 200));
    }
    if (buffer.length > 4_096) buffer = '';
  });
}

// 표준 입력을 닫으면 도우미가 스스로 끝나고, 혹시 남아 있으면 신호로 끝낸다.
function stop(child: ChildProcess) {
  if (child.stdin && !child.stdin.writableEnded) child.stdin.end();
  if (!child.killed && child.exitCode === null && child.signalCode === null)
    child.kill('SIGTERM');
}

function reason(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 이 서버의 망으로 원격 대상에 닿는다.
 * REMOTE_DESKTOP_LAN_BRIDGE 에 파이썬 경로가 있으면 같은 망 주소는 그 파이썬으로 띄운
 * 도우미(scripts/remote-desktop-lan-bridge.py)가 대신 붙는다. macOS 15 는 launchd·PM2 로 띄운
 * node 의 같은 망 연결을 로컬 네트워크 권한으로 막지만, 애플이 서명한 /usr/bin/python3 는 막지 않는다.
 */
@Injectable()
export class HostDesktopNetworkGateway
  implements IDesktopNetworkGateway, OnModuleDestroy
{
  private readonly logger = new Logger(HostDesktopNetworkGateway.name);
  // 살아 있는 중계 도우미. 서버가 내려갈 때 함께 끝낸다.
  private readonly relays = new Set<ChildProcess>();

  constructor(private readonly config: ConfigService) {}

  relaying(): boolean {
    return Boolean(this.interpreter());
  }

  async probe(host: string, port: number): Promise<boolean> {
    if (!this.bridged(host)) return probeTcp(host, port, PROBE_TIMEOUT_MS);
    const result = await this.run([
      'probe',
      host,
      String(port),
      String(PROBE_TIMEOUT_MS),
    ]);
    // 1 은 "닿지 않음"이라는 정상 답이고, 그 밖의 결과는 도우미 문제라 기록한다.
    if (result.code !== 0 && result.code !== 1)
      this.warn('probe', result.detail);
    return result.code === 0;
  }

  async wake(mac: string, broadcast: string): Promise<void> {
    if (!this.bridged(broadcast)) return sendMagicPacket(mac, broadcast);
    const result = await this.run([
      'wake',
      mac,
      broadcast,
      ...WAKE_PORTS.map(String),
    ]);
    if (result.code === 0) return;
    this.warn('wake', result.detail);
    throw new Error('깨우기 신호를 보내지 못했습니다.');
  }

  async open(host: string, port: number): Promise<DesktopRoute> {
    if (!this.bridged(host))
      return { host, port, relayed: false, close: () => undefined };
    return this.relay(host, port);
  }

  onModuleDestroy() {
    for (const child of this.relays) stop(child);
    this.relays.clear();
  }

  private interpreter() {
    return this.config.get<string>('REMOTE_DESKTOP_LAN_BRIDGE')?.trim() || '';
  }

  // 도우미는 같은 망(사설 IPv4) 주소에만 쓴다. 루프백(이 컴퓨터·SSH 터널)은 권한 제한이 없어 node 가 바로 붙는다.
  private bridged(host: string) {
    return this.relaying() && isPrivateIPv4(host);
  }

  private spawnHelper(args: string[], stdin: 'pipe' | 'ignore') {
    const python = this.interpreter();
    if (!path.isAbsolute(python))
      throw new Error(
        'REMOTE_DESKTOP_LAN_BRIDGE 는 파이썬의 절대 경로여야 합니다.',
      );
    // -I 로 PYTHON* 환경 변수·사용자 패키지·스크립트 폴더를 읽지 않고, 비밀값이 든 백엔드 환경도 넘기지 않는다.
    return spawn(python, ['-I', resolveLanBridgeScript(), ...args], {
      stdio: [stdin, stdin === 'pipe' ? 'pipe' : 'ignore', 'pipe'],
      env: childProcessEnv(process.env),
      windowsHide: true,
    });
  }

  // 상태 확인·깨우기처럼 결과 코드만 받는 짧은 실행
  private run(
    args: string[],
  ): Promise<{ code: number | null; detail: string }> {
    return new Promise((resolve) => {
      let child: ChildProcess;
      try {
        child = this.spawnHelper(args, 'ignore');
      } catch (error) {
        resolve({ code: null, detail: reason(error) });
        return;
      }
      let lastLine = '';
      let settled = false;
      const finish = (code: number | null, detail: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ code, detail });
      };
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        finish(null, '도우미가 제때 끝나지 않았습니다.');
      }, HELPER_TIMEOUT_MS);
      readLines(child.stderr!, (line) => {
        lastLine = line;
      });
      child.once('error', (error) =>
        finish(null, `도우미를 실행하지 못했습니다: ${error.message}`),
      );
      child.once('close', (code, signal) =>
        finish(code, lastLine || `도우미 종료(${code ?? signal})`),
      );
    });
  }

  // 루프백의 빈 포트에서 대상까지 중계하는 도우미를 띄우고, 알려 준 포트를 길로 돌려준다.
  private relay(host: string, port: number): Promise<DesktopRoute> {
    return new Promise((resolve, reject) => {
      let child: ChildProcess;
      try {
        child = this.spawnHelper(
          ['relay', host, String(port), String(RELAY_ACCEPT_TIMEOUT_MS)],
          'pipe',
        );
      } catch (error) {
        this.warn('relay', reason(error));
        reject(new Error('같은 망 중계를 열지 못했습니다.'));
        return;
      }
      this.relays.add(child);
      let settled = false;
      let lastLine = '';
      let logged = 0;
      const fail = (detail: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        stop(child);
        this.relays.delete(child);
        this.warn('relay', detail);
        reject(new Error('같은 망 중계를 열지 못했습니다.'));
      };
      const timer = setTimeout(
        () => fail('중계 포트를 제때 알리지 않았습니다.'),
        HELPER_TIMEOUT_MS,
      );
      // 도우미가 먼저 끝나면 쓰기 쪽 파이프 오류가 날 수 있다. 끝남은 close 에서 다룬다.
      child.stdin!.on('error', () => undefined);
      readLines(child.stderr!, (line) => {
        lastLine = line;
        // 중계 중 진단(대상 연결 실패 등)은 내용 없이 원인만 오므로 몇 줄만 남긴다.
        if (settled && logged < RELAY_LOG_LINES) {
          logged += 1;
          this.warn('relay', line);
        }
      });
      readLines(child.stdout!, (line) => {
        if (settled) return;
        const relayPort = Number(line);
        if (!/^\d{1,5}$/.test(line) || relayPort < 1 || relayPort > 65_535)
          return fail('중계 포트를 읽지 못했습니다.');
        settled = true;
        clearTimeout(timer);
        resolve({
          host: '127.0.0.1',
          port: relayPort,
          relayed: true,
          close: () => stop(child),
        });
      });
      child.once('error', (error) =>
        fail(`도우미를 실행하지 못했습니다: ${error.message}`),
      );
      child.once('close', (code, signal) => {
        this.relays.delete(child);
        fail(lastLine || `도우미 종료(${code ?? signal})`);
      });
    });
  }

  private warn(action: 'probe' | 'wake' | 'relay', detail: string) {
    this.logger.warn({
      event: 'remote-desktop.lan-bridge-failed',
      action,
      detail,
    });
  }
}
