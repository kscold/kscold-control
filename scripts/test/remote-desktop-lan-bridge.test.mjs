import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// 백엔드가 쓰는 것과 같은 방식(-I)으로 도우미를 실행한다.
// 운영과 같은 파이썬으로 시험하려면 REMOTE_DESKTOP_LAN_BRIDGE 에 그 경로를 준다.
const helper = fileURLToPath(
  new URL('../remote-desktop-lan-bridge.py', import.meta.url),
);
const python = process.env.REMOTE_DESKTOP_LAN_BRIDGE || 'python3';
const usable =
  spawnSync(python, [
    '-I',
    '-c',
    'import sys; sys.exit(sys.version_info < (3, 8))',
  ]).status === 0;
const options = {
  timeout: 20_000,
  skip: usable ? false : `${python} 3.8 이상이 없어 건너뜀`,
};

function start(args, stdin = 'ignore') {
  const child = spawn(python, ['-I', helper, ...args], {
    stdio: [stdin, 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
  child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
  // 'close' 는 표준 출력·오류를 다 읽은 뒤에 온다.
  const done = once(child, 'close').then(([code]) => code);
  return { child, done, stdout: () => stdout, stderr: () => stderr };
}

async function run(...args) {
  const helperRun = start(args);
  return {
    code: await helperRun.done,
    stdout: helperRun.stdout(),
    stderr: helperRun.stderr(),
  };
}

async function echoServer(t) {
  const sockets = new Set();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.once('close', () => sockets.delete(socket));
    // 받은 그대로 돌려주고, 상대가 보내기를 끝내면 이쪽도 끝낸다.
    socket.pipe(socket);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return server.address().port;
}

// 잠깐 열었다 닫아 지금은 아무도 듣지 않는 포트를 얻는다.
async function closedPort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function startRelay(t, port, acceptMs = '20000') {
  const relay = start(['relay', '127.0.0.1', String(port), acceptMs], 'pipe');
  t.after(() => relay.child.kill('SIGKILL'));
  const line = await new Promise((resolve, reject) => {
    const check = () => {
      const text = relay.stdout();
      if (text.includes('\n')) resolve(text.slice(0, text.indexOf('\n')));
    };
    relay.child.stdout.on('data', check);
    relay.done.then(() =>
      reject(new Error(`포트를 알리지 않고 끝남: ${relay.stderr()}`)),
    );
  });
  assert.match(line, /^\d{1,5}$/);
  return { ...relay, port: Number(line) };
}

function closed(socket) {
  socket.on('error', () => undefined);
  return new Promise((resolve) => socket.once('close', resolve));
}

async function echo(port, payload) {
  const socket = connect(port, '127.0.0.1');
  const chunks = [];
  socket.on('data', (chunk) => chunks.push(chunk));
  const finished = closed(socket);
  await once(socket, 'connect');
  // 다 보낸 뒤 보내기 끝을 알리면 에코 서버도 다 돌려준 뒤 끝낸다(반쪽 닫기 전달 확인).
  socket.end(payload);
  await finished;
  return Buffer.concat(chunks);
}

test('probe 는 열린 포트에 0, 닫힌 포트에 1을 돌려준다', options, async (t) => {
  const open = await echoServer(t);
  assert.equal((await run('probe', '127.0.0.1', String(open), '1000')).code, 0);
  const shut = await closedPort();
  assert.equal((await run('probe', '127.0.0.1', String(shut), '1000')).code, 1);
});

test('잘못된 인자는 아무것도 하지 않고 2로 끝난다', options, async () => {
  for (const args of [
    ['probe', 'localhost', '80'],
    ['probe', '127.0.0.1', '0'],
    ['probe', '127.0.0.1', '65536'],
    ['probe', '127.0.0.1', '٣٣'],
    ['relay', '010.0.0.1', '3389'],
    ['relay', '127.0.0.1'],
    ['wake', '00:00:5e:00:53', '127.0.0.1'],
    ['wake', '00:00:5e:00:53:01', '127.0.0.1', '9x'],
    ['nope'],
    [],
  ]) {
    const result = await run(...args);
    assert.equal(result.code, 2, args.join(' '));
    assert.equal(result.stdout, '', args.join(' '));
  }
});

test(
  'relay 는 포트 한 줄만 알리고 여러 연결을 동시에·연달아 중계한다',
  options,
  async (t) => {
    const relay = await startRelay(t, await echoServer(t));
    const marker = Buffer.from('relay-content-must-not-be-logged');
    const payloads = [0, 1, 2].map((index) =>
      Buffer.concat([marker, randomBytes(256 * 1024 + index)]),
    );
    const echoed = await Promise.all(
      payloads.map((payload) => echo(relay.port, payload)),
    );
    echoed.forEach((data, index) => assert.ok(data.equals(payloads[index])));
    // 앞 연결이 다 끝난 뒤의 새 연결(FreeRDP 재연결)도 받는다.
    assert.ok((await echo(relay.port, marker)).equals(marker));
    relay.child.stdin.end();
    assert.equal(await relay.done, 0);
    assert.equal(relay.stdout(), `${relay.port}\n`);
    assert.ok(!relay.stderr().includes(marker.toString()));
  },
);

test(
  'relay 는 표준 입력이 닫히면 중계 중인 연결까지 닫고 끝난다',
  options,
  async (t) => {
    const relay = await startRelay(t, await echoServer(t));
    const socket = connect(relay.port, '127.0.0.1');
    const socketClosed = closed(socket);
    await once(socket, 'connect');
    socket.write('ping');
    await once(socket, 'data');
    relay.child.stdin.end();
    assert.equal(await relay.done, 0);
    await socketClosed;
  },
);

test(
  'relay 는 첫 연결이 제때 오지 않으면 스스로 끝난다',
  options,
  async (t) => {
    const relay = await startRelay(t, await echoServer(t), '200');
    assert.equal(await relay.done, 1);
    assert.match(relay.stderr(), /첫 연결/);
  },
);

test(
  'relay 는 대상에 못 붙으면 그 연결만 닫고 다음 연결을 계속 받는다',
  options,
  async (t) => {
    const relay = await startRelay(t, await closedPort());
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const socket = connect(relay.port, '127.0.0.1');
      await closed(socket);
    }
    assert.equal(relay.child.exitCode, null);
    relay.child.stdin.end();
    assert.equal(await relay.done, 0);
    assert.match(relay.stderr(), /대상에 연결하지 못함: \[Errno \d+\]/);
    assert.ok(!relay.stderr().includes('127.0.0.1'));
  },
);

test(
  'relay 는 동시 연결을 8개까지만 잇고 자리가 나면 다시 받는다',
  options,
  async (t) => {
    const relay = await startRelay(t, await echoServer(t));
    const held = [];
    for (let index = 0; index < 8; index += 1) {
      const socket = connect(relay.port, '127.0.0.1');
      socket.on('error', () => undefined);
      await once(socket, 'connect');
      socket.write('x');
      // 에코가 돌아오면 대상까지 이어진 연결이다.
      await once(socket, 'data');
      held.push(socket);
    }
    await closed(connect(relay.port, '127.0.0.1'));
    held[0].destroy();
    // 끊긴 연결의 자리가 비는 데 잠깐 걸리므로 몇 번 다시 시도한다.
    let echoed = Buffer.alloc(0);
    for (let attempt = 0; attempt < 40 && !echoed.length; attempt += 1) {
      echoed = await echo(relay.port, Buffer.from('again'));
      if (!echoed.length)
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(echoed.toString(), 'again');
    held.forEach((socket) => socket.destroy());
    relay.child.stdin.end();
    assert.equal(await relay.done, 0);
    assert.match(relay.stderr(), /동시 연결이 많아/);
  },
);

test('wake 는 매직 패킷을 지정한 포트마다 보낸다', options, async (t) => {
  const receivers = [createSocket('udp4'), createSocket('udp4')];
  t.after(() => receivers.forEach((receiver) => receiver.close()));
  for (const receiver of receivers) {
    receiver.bind(0, '127.0.0.1');
    await once(receiver, 'listening');
  }
  const messages = receivers.map((receiver) => once(receiver, 'message'));
  const result = await run(
    'wake',
    '00-00-5E-00-53-01',
    '127.0.0.1',
    ...receivers.map((receiver) => String(receiver.address().port)),
  );
  assert.equal(result.code, 0, result.stderr);
  const mac = Buffer.from('00005e005301', 'hex');
  const expected = Buffer.concat([
    Buffer.alloc(6, 0xff),
    ...Array.from({ length: 16 }, () => mac),
  ]);
  for (const [message] of await Promise.all(messages))
    assert.ok(message.equals(expected));
});
