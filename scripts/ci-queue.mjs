#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { alive, openQueue } from './lib/ci-queue.cjs';
import { runQueued } from './lib/ci-queue-runner.mjs';

const usage = [
  'kscold-ci run <서비스명> <ci|cd> -- <명령> [인자...]',
  'kscold-ci status | pause | resume | cancel <ID> | resolve <ID>',
].join('\n');

async function runDirect(command, args) {
  const child = spawn(command, args, { stdio: 'inherit', shell: false });
  return new Promise((resolve) => {
    child.once('error', error => resolve(error.code === 'ENOENT' ? 127 : 126));
    child.once('close', (status, reason) => resolve(reason ? 128 + constants.signals[reason] : status));
  });
}

async function run(service, kind, command, args) {
  if (process.env.KSCOLD_CI_ACTIVE) {
    // 이미 대기열 자리를 잡은 명령 안이므로 다시 줄을 서면 자기 자신을 기다리게 된다. 바로 실행한다.
    return runDirect(command, args);
  }
  const abort = new AbortController();
  const grouped = process.platform !== 'win32';
  let target;
  let signal;
  for (const name of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    process.on(name, () => {
      signal = name;
      abort.abort();
      if (target) {
        try {
          process.kill(target, name);
        } catch (error) {
          if (error.code !== 'ESRCH') console.error('[CI/CD] 종료 신호를 전달하지 못했습니다.');
        }
      }
    });
  }

  const result = await runQueued({
    service, kind, signal: abort.signal,
    onWaiting: id => console.error('[CI/CD] 대기 중:', id),
  }, async (heartbeat) => {
    const child = spawn(command, args, {
      stdio: 'inherit', detached: grouped, shell: false,
      env: { ...process.env, KSCOLD_CI_ACTIVE: '1' },
    });
    target = child.pid && grouped ? -child.pid : child.pid;
    if (target) heartbeat(target);
    const code = await new Promise((resolve) => {
      child.once('error', error => {
        console.error('[CI/CD] 실행 오류:', error.code);
        if (!child.pid) resolve(error.code === 'ENOENT' ? 127 : 126);
      });
      child.once('close', (status, reason) => {
        if (reason) signal = reason;
        resolve(status);
      });
    });
    // 빌드 도구의 부모만 종료되면 같은 그룹의 하위 작업이 끝날 때까지 기다린다.
    while (grouped && alive(target)) await wait(500);
    target = undefined;
    return code;
  });
  if (result === 125) console.error('[CI/CD] 대기가 취소되었거나 만료되었습니다.');
  return signal ? 128 + constants.signals[signal] : result;
}

async function main([action, ...args]) {
  if (action === 'run' && args[2] === '--' && args[3]) {
    return run(args[0], args[1], args[3], args.slice(4));
  }
  if (action === '--help') {
    console.log(usage);
    return 0;
  }
  const queue = openQueue();
  try {
    if (action === 'status' && !args.length) console.log(JSON.stringify(queue.snapshot(), null, 2));
    else if (['pause', 'resume'].includes(action) && !args.length) queue.setPaused(action === 'pause');
    else if (['cancel', 'resolve'].includes(action) && args.length === 1) {
      if (!queue[action](args[0])) throw new Error('상태가 변경되었거나 처리할 수 없는 작업입니다.');
    } else throw new Error(usage);
    return 0;
  } finally {
    queue.close();
  }
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error('[CI/CD]', error.message);
  process.exitCode = 1;
}
