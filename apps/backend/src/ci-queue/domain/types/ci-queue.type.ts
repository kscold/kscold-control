export type CiQueueKind = 'ci' | 'cd';

export type CiQueueJobStatus =
  'waiting' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';

/** 대기열 작업 한 건. 명령·비밀값은 저장하지 않으므로 여기에도 없다 */
export interface CiQueueJob {
  id: string;
  kind: CiQueueKind;
  service: string;
  status: CiQueueJobStatus;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  exitCode: number | null;
  /** 실행 중인데 2분 넘게 소식이 없음 */
  lostContact: boolean;
  /** 연락이 끊겼고 실행 프로세스도 모두 사라져 관리자가 정리할 수 있음 */
  canResolve: boolean;
  /** 대기 중일 때 몇 번째 차례인지(1부터) */
  position?: number;
}

export interface CiQueueSnapshot {
  paused: boolean;
  running: CiQueueJob | null;
  waiting: CiQueueJob[];
  history: CiQueueJob[];
}
