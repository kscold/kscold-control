import type { CiQueueSnapshot } from '../types/ci-queue.type';

export const CI_QUEUE_GATEWAY = Symbol('CI_QUEUE_GATEWAY');

/** 호스트 전체가 함께 쓰는 CI/CD 대기열 저장소 */
export interface ICiQueueGateway {
  snapshot(): CiQueueSnapshot;
  setPaused(paused: boolean): void;
  /** 대기 중인 작업만 취소한다. 바뀌었으면 true */
  cancel(id: string): boolean;
  /** 연락이 끊기고 프로세스가 없는 실행만 중단으로 정리한다. 바뀌었으면 true */
  resolve(id: string): boolean;
}
