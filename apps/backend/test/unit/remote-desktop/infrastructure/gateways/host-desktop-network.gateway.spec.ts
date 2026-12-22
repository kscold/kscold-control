import type { MockInstance } from 'vitest';
import { EventEmitter, once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HostDesktopNetworkGateway,
  resolveLanBridgeScript,
} from '@/remote-desktop/infrastructure/gateways/host-desktop-network.gateway';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));

vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn,
}));

/** 실제 자식 프로세스처럼 표준 입출력과 종료 신호를 흉내 낸다 */
class FakeHelper extends EventEmitter {
  readonly stdin = new PassThrough();
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  killed = false;
  readonly kill = vi.fn((signal?: NodeJS.Signals) => {
    void signal;
    this.killed = true;
    return true;
  });

  finish(code: number | null, signal: NodeJS.Signals | null = null) {
    this.exitCode = code;
    this.signalCode = signal;
    this.stdout.end();
    this.stderr.end();
    // 실제 자식처럼 표준 출력·오류를 다 읽은 뒤 close 를 낸다.
    setImmediate(() => this.emit('close', code, signal));
  }
}

describe('이 서버에서 원격 대상에 닿는 길', () => {
  let config: ConfigService;
  let gateway: HostDesktopNetworkGateway;
  let helpers: FakeHelper[];
  let warn: MockInstance;

  beforeEach(() => {
    helpers = [];
    spawn.mockReset().mockImplementation(() => {
      const helper = new FakeHelper();
      helpers.push(helper);
      return helper;
    });
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    config = new ConfigService({});
    gateway = new HostDesktopNetworkGateway(config);
  });

  afterEach(() => {
    gateway.onModuleDestroy();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  // ConfigService.set 은 process.env 에도 써서 다음 시험으로 새므로 환경 변수를 잠깐 바꾼다.
  function bridge(python = '/usr/bin/python3') {
    vi.stubEnv('REMOTE_DESKTOP_LAN_BRIDGE', python);
  }

  async function started() {
    await vi.waitFor(() => expect(helpers).toHaveLength(1));
    return helpers[0];
  }

  async function listening() {
    const server = createServer((socket) => socket.destroy());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return server;
  }

  it('저장소의 같은 망 도우미 스크립트를 찾는다', () => {
    const script = resolveLanBridgeScript();
    expect(script.endsWith('scripts/remote-desktop-lan-bridge.py')).toBe(true);
    expect(existsSync(script)).toBe(true);
  });

  it('도우미를 설정하지 않으면 지금처럼 node 가 바로 확인하고 붙는다', async () => {
    const server = await listening();
    const { port } = server.address() as AddressInfo;
    expect(gateway.relaying()).toBe(false);
    await expect(gateway.probe('127.0.0.1', port)).resolves.toBe(true);
    const route = await gateway.open('10.0.0.5', 3389);
    expect(route).toMatchObject({
      host: '10.0.0.5',
      port: 3389,
      relayed: false,
    });
    route.close();
    expect(spawn).not.toHaveBeenCalled();
    server.close();
  });

  it('도우미를 켜도 루프백(이 컴퓨터·SSH 터널)은 node 가 바로 붙는다', async () => {
    bridge();
    const server = await listening();
    const { port } = server.address() as AddressInfo;
    expect(gateway.relaying()).toBe(true);
    await expect(gateway.probe('127.0.0.1', port)).resolves.toBe(true);
    await expect(gateway.open('127.0.0.1', 5900)).resolves.toMatchObject({
      host: '127.0.0.1',
      port: 5900,
      relayed: false,
    });
    expect(spawn).not.toHaveBeenCalled();
    server.close();
  });

  it('같은 망 상태 확인은 도우미의 종료 코드로 판단하고 백엔드 비밀값은 넘기지 않는다', async () => {
    bridge();
    vi.stubEnv('JWT_SECRET', 'not-a-real-secret');
    const online = gateway.probe('10.0.0.5', 3389);
    const helper = await started();
    const [python, args, options] = spawn.mock.calls[0];
    expect(python).toBe('/usr/bin/python3');
    expect(args).toEqual([
      '-I',
      resolveLanBridgeScript(),
      'probe',
      '10.0.0.5',
      '3389',
      '1500',
    ]);
    expect(options.stdio).toEqual(['ignore', 'ignore', 'pipe']);
    expect(options.env.JWT_SECRET).toBeUndefined();
    expect(options.env.PATH).toBe(process.env.PATH);
    helper.finish(0);
    await expect(online).resolves.toBe(true);
  });

  it('도우미가 닿지 않는다고 답하면 꺼짐이고, 도우미 자체 문제면 기록한다', async () => {
    bridge();
    const offline = gateway.probe('10.0.0.5', 3389);
    (await started()).finish(1);
    await expect(offline).resolves.toBe(false);
    expect(warn).not.toHaveBeenCalled();

    helpers = [];
    const broken = gateway.probe('10.0.0.5', 3389);
    const helper = await started();
    helper.stderr.write('주소는 IPv4 숫자만 받습니다\n');
    helper.finish(2);
    await expect(broken).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'probe',
        detail: '주소는 IPv4 숫자만 받습니다',
      }),
    );
  });

  it('도우미를 실행하지 못하면 꺼짐으로 보고 원인을 기록한다', async () => {
    bridge('/missing/python3');
    const online = gateway.probe('10.0.0.5', 3389);
    const helper = await started();
    helper.emit('error', new Error('spawn /missing/python3 ENOENT'));
    helper.finish(-2);
    await expect(online).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.stringContaining('ENOENT'),
      }),
    );
  });

  it('파이썬 경로가 절대 경로가 아니면 도우미를 띄우지 않는다', async () => {
    bridge('python3');
    await expect(gateway.probe('10.0.0.5', 3389)).resolves.toBe(false);
    await expect(gateway.open('10.0.0.5', 3389)).rejects.toThrow(
      '같은 망 중계를 열지 못했습니다.',
    );
    expect(spawn).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.stringContaining('절대 경로'),
      }),
    );
  });

  it('깨우기는 도우미로 9·7번 포트에 보내고 실패하면 오류를 낸다', async () => {
    bridge();
    const sent = gateway.wake('00:00:5e:00:53:01', '10.0.0.255');
    const helper = await started();
    expect(spawn.mock.calls[0][1].slice(2)).toEqual([
      'wake',
      '00:00:5e:00:53:01',
      '10.0.0.255',
      '9',
      '7',
    ]);
    helper.finish(0);
    await expect(sent).resolves.toBeUndefined();

    helpers = [];
    const failed = gateway.wake('00:00:5e:00:53:01', '10.0.0.255');
    (await started()).finish(1);
    await expect(failed).rejects.toThrow('깨우기 신호를 보내지 못했습니다.');
  });

  it('중계는 도우미가 알린 포트를 루프백 길로 돌려주고, 닫으면 도우미를 끝낸다', async () => {
    bridge();
    const opening = gateway.open('10.0.0.5', 3389);
    const helper = await started();
    expect(spawn.mock.calls[0][1].slice(2)).toEqual([
      'relay',
      '10.0.0.5',
      '3389',
      '20000',
    ]);
    expect(spawn.mock.calls[0][2].stdio).toEqual(['pipe', 'pipe', 'pipe']);
    helper.stdout.write('54321\n');
    const route = await opening;
    expect(route).toMatchObject({
      host: '127.0.0.1',
      port: 54321,
      relayed: true,
    });
    expect(helper.kill).not.toHaveBeenCalled();
    route.close();
    route.close();
    expect(helper.stdin.writableEnded).toBe(true);
    expect(helper.kill).toHaveBeenCalledTimes(1);
    expect(helper.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('중계 중 도우미가 알리는 연결 실패 원인은 몇 줄만 기록한다', async () => {
    bridge();
    const opening = gateway.open('10.0.0.5', 3389);
    const helper = await started();
    helper.stdout.write('54321\n');
    await opening;
    for (let index = 0; index < 8; index += 1)
      helper.stderr.write(
        '대상에 연결하지 못함: [Errno 65] No route to host\n',
      );
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(5));
    await new Promise((resolve) => setImmediate(resolve));
    expect(warn).toHaveBeenCalledTimes(5);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'relay',
        detail: '대상에 연결하지 못함: [Errno 65] No route to host',
      }),
    );
  });

  it('포트를 알리기 전에 도우미가 끝나면 중계를 열지 못한 것으로 기록한다', async () => {
    bridge();
    const opening = gateway.open('10.0.0.5', 3389);
    const helper = await started();
    helper.stderr.write(
      '중계 포트를 열지 못함: [Errno 24] Too many open files\n',
    );
    helper.finish(1);
    await expect(opening).rejects.toThrow('같은 망 중계를 열지 못했습니다.');
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'relay',
        detail: '중계 포트를 열지 못함: [Errno 24] Too many open files',
      }),
    );
  });

  it('포트 줄이 이상하면 도우미를 끝내고 실패한다', async () => {
    bridge();
    const opening = gateway.open('10.0.0.5', 3389);
    const helper = await started();
    helper.stdout.write('not-a-port\n');
    await expect(opening).rejects.toThrow('같은 망 중계를 열지 못했습니다.');
    expect(helper.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('포트를 제때 알리지 않으면 도우미를 끝내고 실패한다', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    bridge();
    const opening = gateway.open('10.0.0.5', 3389);
    const rejected =
      expect(opening).rejects.toThrow('같은 망 중계를 열지 못했습니다.');
    const helper = await started();
    await vi.advanceTimersByTimeAsync(5_000);
    await rejected;
    expect(helper.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('서버가 내려가면 살아 있는 중계 도우미를 모두 끝낸다', async () => {
    bridge();
    const opening = gateway.open('10.0.0.5', 3389);
    const helper = await started();
    helper.stdout.write('54321\n');
    await opening;
    gateway.onModuleDestroy();
    expect(helper.stdin.writableEnded).toBe(true);
    expect(helper.kill).toHaveBeenCalledWith('SIGTERM');
  });
});
