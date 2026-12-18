import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { openQueue } from '../lib/ci-queue.cjs';

const cli = fileURLToPath(new URL('../ci-queue.mjs', import.meta.url));

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'queue-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  let now = Date.now();
  function connect() {
    const queue = openQueue(home, () => now);
    t.after(() => queue.close());
    return queue;
  }
  return { home, connect, advance: (ms) => { now += ms; } };
}

test('다른 연결의 CI와 CD가 먼저 요청한 순서대로 한 자리만 사용한다', (t) => {
  const { connect } = fixture(t);
  const a = connect();
  const b = connect();
  const first = a.enqueue('frontend', 'ci');
  const second = b.enqueue('server', 'cd');
  assert.equal(b.claim(second), 'waiting');
  assert.equal(a.claim(first), 'running');
  assert.equal(b.claim(second), 'waiting');
  assert.equal(b.cancel(first), false);
  assert.equal(b.resolve(first), false);
  assert.equal(b.snapshot().running.id, first);
  assert.deepEqual(b.snapshot().waiting.map(job => job.id), [second]);
  a.finish(first, 17);
  assert.equal(b.claim(second), 'running');
  assert.equal(a.finish(first, 0), false);
  assert.equal(b.snapshot().running.id, second);
  b.finish(second, 0);
  assert.deepEqual(a.snapshot().history.map(job => [job.status, job.exitCode]), [
    ['succeeded', 0], ['failed', 17],
  ]);
});

test('재접속해도 일시 정지와 취소가 유지되고 진행 중인 배포는 건드리지 않는다', (t) => {
  const { connect } = fixture(t);
  const queue = connect();
  const active = queue.enqueue('api', 'cd');
  queue.claim(active);
  queue.setPaused(true);
  const other = connect();
  assert.equal(other.snapshot().paused, true);
  assert.equal(other.snapshot().running.id, active);
  const cancelled = other.enqueue('site', 'ci');
  const blocked = other.enqueue('admin', 'ci');
  queue.finish(active, 0);
  assert.equal(other.claim(cancelled), 'waiting');
  assert.equal(queue.cancel(cancelled), true);
  assert.equal(other.claim(cancelled), 'cancelled');
  assert.equal(other.claim(blocked), 'waiting');
  other.setPaused(false);
  assert.equal(queue.claim(blocked), 'running');
});

test('오래된 대기는 건너뛰되 실행 중 연락이 끊긴 작업은 자동으로 풀지 않는다', (t) => {
  const { connect, advance } = fixture(t);
  const queue = connect();
  queue.enqueue('abandoned', 'ci');
  advance(180_000);
  const id = queue.enqueue('release', 'cd');
  assert.equal(queue.claim(id), 'running');
  assert.equal(queue.snapshot().history[0].status, 'interrupted');
  advance(180_000);
  const next = queue.enqueue('other', 'ci');
  assert.equal(queue.claim(next), 'waiting');
  assert.equal(queue.snapshot().running.lostContact, true);
  assert.equal(queue.resolve(id), false);
  queue.heartbeat(id);
  assert.equal(queue.snapshot().running.lostContact, false);
  queue.finish(id, null);
  assert.equal(queue.claim(next), 'running');
});

test('명령이 들어갈 자리가 없는 서비스명과 작업 종류만 허용한다', (t) => {
  const queue = fixture(t).connect();
  for (const label of ['', '../tmp', 'run --token=x', 'a'.repeat(65), 'service\n']) {
    assert.throws(() => queue.enqueue(label, 'cd'));
  }
  assert.throws(() => queue.enqueue('site', 'script'));
  assert.equal(queue.snapshot().waiting.length, 0);
});

async function until(read) {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    if (read()) return;
    await wait(50);
  }
  assert.fail('대기열 상태가 바뀌지 않았습니다.');
}

test('서로 다른 프로세스가 실제 명령을 겹치지 않고 실행하고 실패 코드를 보존한다', async (t) => {
  const { home, connect } = fixture(t);
  const queue = connect();
  function launch(service, kind, program) {
    const child = spawn(process.execPath, [cli, 'run', service, kind, '--', process.execPath, '-e', program], {
      env: { ...process.env, HOME: home }, stdio: ['pipe', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return { child, done: once(child, 'close'), output: () => output };
  }
  const a = launch('app', 'ci', "console.log('ready'); process.stdin.once('data', () => process.exit(19))");
  await until(() => a.output().includes('ready'));
  const b = launch('api', 'cd', "console.log('next')");
  await until(() => queue.snapshot().waiting.length === 1);
  assert.equal(queue.snapshot().running.service, 'app');
  assert.doesNotMatch(JSON.stringify(queue.snapshot()), /console|stdin/);
  assert.doesNotMatch(b.output(), /next/);
  a.child.stdin.end('finish');
  assert.equal((await a.done)[0], 19);
  assert.equal((await b.done)[0], 0);
  assert.match(b.output(), /next/);
  assert.equal(queue.snapshot().running, null);
});

test('대기열 안에서 다시 감싼 명령은 줄을 서지 않고 바로 실행한다', async (t) => {
  const { home, connect } = fixture(t);
  const queue = connect();
  const holder = queue.enqueue('outer', 'cd');
  queue.claim(holder);
  const child = spawn(process.execPath, [cli, 'run', 'inner', 'cd', '--', process.execPath, '-e', 'process.exit(3)'], {
    env: { ...process.env, HOME: home, KSCOLD_CI_ACTIVE: '1' }, stdio: 'ignore',
  });
  const [code] = await once(child, 'close');
  assert.equal(code, 3);
  assert.equal(queue.snapshot().waiting.length, 0);
  assert.equal(queue.snapshot().running.id, holder);
});

test('대기 목록에 차례 번호를 붙인다', (t) => {
  const queue = fixture(t).connect();
  const first = queue.enqueue('a', 'ci');
  queue.claim(first);
  queue.enqueue('b', 'ci');
  queue.enqueue('c', 'cd');
  assert.deepEqual(queue.snapshot().waiting.map(job => [job.service, job.position]), [['b', 1], ['c', 2]]);
});
