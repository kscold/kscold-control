import { setTimeout as wait } from 'node:timers/promises';
import { openQueue } from './ci-queue.cjs';

export async function runQueued({ service, kind, signal, onWaiting }, execute) {
  const queue = openQueue();
  try {
    const id = queue.enqueue(service, kind);
    let notified = false;
    while (true) {
      if (signal?.aborted) {
        queue.cancel(id);
        return 130;
      }
      const state = queue.claim(id);
      if (state === 'running') break;
      if (state !== 'waiting') return 125;
      if (!notified) onWaiting?.(id);
      notified = true;
      await wait(1000);
    }

    function heartbeat(child) {
      try {
        if (!queue.heartbeat(id, child)) throw new Error('실행 자리가 없습니다.');
      } catch {
        // 저장소 일시 장애로 배포 도중에 프로세스를 끊지 않는다.
        console.error('[CI/CD] 실행 신호를 저장하지 못했습니다.');
      }
    }
    const timer = setInterval(heartbeat, 10_000);
    let code = 1;
    try {
      code = await execute(heartbeat);
      return code;
    } finally {
      clearInterval(timer);
      // 기록 실패로 실제 명령의 종료 코드를 덮어쓰지 않는다.
      try {
        if (!queue.finish(id, code)) console.error('[CI/CD] 대기열 종료 상태를 기록하지 못했습니다.');
      } catch {
        console.error('[CI/CD] 대기열 종료 상태를 기록하지 못했습니다.');
      }
    }
  } finally {
    queue.close();
  }
}
