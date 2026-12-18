import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  CI_QUEUE_GATEWAY,
  type ICiQueueGateway,
} from '../../domain/gateways/ci-queue.gateway.interface';
import type { CiQueueSnapshot } from '../../domain/types/ci-queue.type';

/**
 * CI/CD 대기열 관리.
 * 실행 중인 작업은 절대 강제로 끝내지 않는다. 대기 취소와, 프로세스가 이미 사라진 실행 정리만 한다.
 */
@Injectable()
export class ManageCiQueueUseCase {
  constructor(
    @Inject(CI_QUEUE_GATEWAY) private readonly gateway: ICiQueueGateway,
  ) {}

  status(): CiQueueSnapshot {
    return this.gateway.snapshot();
  }

  setPaused(paused: boolean): CiQueueSnapshot {
    this.gateway.setPaused(paused);
    return this.gateway.snapshot();
  }

  cancel(id: string): CiQueueSnapshot {
    if (!this.gateway.cancel(id)) {
      throw new ConflictException(
        '이미 시작했거나 끝난 작업이라 취소할 수 없습니다.',
      );
    }
    return this.gateway.snapshot();
  }

  resolve(id: string): CiQueueSnapshot {
    if (!this.gateway.resolve(id)) {
      throw new ConflictException(
        '아직 실행 중이거나 연락이 끊긴 작업이 아니라 정리할 수 없습니다.',
      );
    }
    return this.gateway.snapshot();
  }
}
