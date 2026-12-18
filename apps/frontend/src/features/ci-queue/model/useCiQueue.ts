import { useCallback, useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { ciQueueService } from '../api/ci-queue.service';

const REFRESH_MS = 5_000;
const load = (signal: AbortSignal) => ciQueueService.getStatus(signal);

export type CiQueueAction =
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'cancel'; id: string }
  | { type: 'resolve'; id: string };

/** 대기열 상태를 5초마다 다시 읽고, 바꾼 뒤에는 바로 다시 읽는다 */
export function useCiQueue() {
  const resource = usePollingResource(load, REFRESH_MS);
  const [busy, setBusy] = useState(false);
  const { reload } = resource;

  const perform = useCallback(
    async (action: CiQueueAction) => {
      setBusy(true);
      try {
        if (action.type === 'pause' || action.type === 'resume') {
          await ciQueueService.setPaused(action.type === 'pause');
        } else if (action.type === 'cancel') {
          await ciQueueService.cancel(action.id);
        } else {
          await ciQueueService.resolve(action.id);
        }
      } finally {
        setBusy(false);
        // 실패해도 다른 사람이 먼저 바꿨을 수 있으니 최신 상태로 맞춘다.
        void reload();
      }
    },
    [reload],
  );

  return { ...resource, busy, perform };
}
