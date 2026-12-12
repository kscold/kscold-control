import { dockerService } from '@/entities/container';
import { usePollingResource } from '@/shared/model/usePollingResource';

const load = (signal: AbortSignal) => dockerService.listContainers(signal);

export function useContainers() {
  const { data, loading, failed, reload, updatedAt } = usePollingResource(
    load,
    5000,
  );
  return {
    containers: data ?? [],
    initial: !data && !failed,
    loading,
    failed,
    reload,
    updatedAt,
  };
}
