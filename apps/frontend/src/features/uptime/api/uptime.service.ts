import { api } from '@/shared/api/client';
import type { CreateMonitorInput, ServiceMonitor } from '../model/uptime.types';

export const uptimeService = {
  async list(signal?: AbortSignal): Promise<ServiceMonitor[]> {
    const { data } = await api.get<ServiceMonitor[]>('/uptime/monitors', {
      signal,
      timeout: 15_000,
    });
    return data;
  },
  async create(input: CreateMonitorInput): Promise<void> {
    await api.post('/uptime/monitors', input);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/uptime/monitors/${encodeURIComponent(id)}`);
  },
};
