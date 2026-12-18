import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import type { ICiQueueGateway } from '../../domain/gateways/ci-queue.gateway.interface';
import type { CiQueueSnapshot } from '../../domain/types/ci-queue.type';

interface QueueHandle {
  snapshot(): CiQueueSnapshot;
  setPaused(paused: boolean): number;
  cancel(id: string): boolean;
  resolve(id: string): boolean;
  close(): void;
}

type OpenQueue = (home?: string) => QueueHandle;

const LIBRARY = 'scripts/lib/ci-queue.cjs';

/** 실행 위치(소스·빌드 결과·저장소 루트)와 상관없이 저장소의 대기열 모듈을 찾는다 */
export function resolveQueueLibrary(): string {
  const candidates = [
    path.resolve(process.cwd(), LIBRARY),
    path.resolve(process.cwd(), '..', LIBRARY),
    path.resolve(process.cwd(), '../..', LIBRARY),
    path.resolve(__dirname, '../../../../../..', LIBRARY),
    path.resolve(__dirname, '../../../../..', LIBRARY),
  ];
  const match = candidates.find((candidate) => existsSync(candidate));
  if (!match) throw new Error('CI/CD 대기열 모듈을 찾지 못했습니다.');
  return match;
}

/**
 * 에이전트가 쓰는 명령줄 도구와 같은 SQLite 대기열을 연다.
 * 요청마다 열고 닫아 다른 프로세스의 잠금을 오래 잡지 않는다.
 */
@Injectable()
export class HostCiQueueGateway implements ICiQueueGateway {
  private openQueue: OpenQueue | null = null;

  constructor(private readonly home?: string) {}

  private use<T>(action: (queue: QueueHandle) => T): T {
    if (!this.openQueue) {
      const library = resolveQueueLibrary();
      this.openQueue = (
        createRequire(library)(library) as { openQueue: OpenQueue }
      ).openQueue;
    }
    const queue = this.openQueue(this.home);
    try {
      return action(queue);
    } finally {
      queue.close();
    }
  }

  snapshot(): CiQueueSnapshot {
    return this.use((queue) => queue.snapshot());
  }

  setPaused(paused: boolean): void {
    this.use((queue) => queue.setPaused(paused));
  }

  cancel(id: string): boolean {
    return this.use((queue) => queue.cancel(id));
  }

  resolve(id: string): boolean {
    return this.use((queue) => queue.resolve(id));
  }
}
