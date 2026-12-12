import { usePollingResource } from '@/shared/model/usePollingResource';
import { storageService } from '../api/storage.service';

const loadAutomations = (signal: AbortSignal) =>
  storageService.getAutomations(signal);

export function useAutomations() {
  return usePollingResource(loadAutomations, 60_000);
}
