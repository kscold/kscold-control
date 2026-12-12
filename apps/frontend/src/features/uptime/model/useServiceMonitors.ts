import { usePollingResource } from '@/shared/model/usePollingResource';
import { uptimeService } from '../api/uptime.service';

export function useServiceMonitors(refreshVersion = 0) {
  return usePollingResource(uptimeService.list, 30_000, refreshVersion);
}
