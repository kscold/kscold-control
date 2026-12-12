import { dockerService } from '@/entities/container';
import { usePollingResource } from '@/shared/model/usePollingResource';

const loadSnapshot = (signal: AbortSignal) =>
  dockerService.getTopologySnapshot(signal);

export function useTopologySnapshot() {
  return usePollingResource(loadSnapshot, null);
}
