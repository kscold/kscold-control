export type CiQueueJobStatus =
  'waiting' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';

export interface CiQueueJob {
  id: string;
  kind: 'ci' | 'cd';
  service: string;
  status: CiQueueJobStatus;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  exitCode: number | null;
  lostContact: boolean;
  canResolve: boolean;
  position?: number;
}

export interface CiQueueSnapshot {
  paused: boolean;
  running: CiQueueJob | null;
  waiting: CiQueueJob[];
  history: CiQueueJob[];
}
