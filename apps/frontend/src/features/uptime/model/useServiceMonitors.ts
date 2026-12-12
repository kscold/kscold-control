import { usePollingResource } from '@/shared/model/usePollingResource';
import { uptimeService } from '../api/uptime.service';

export function useServiceMonitors() {
  return usePollingResource(uptimeService.list, 30_000);
}
