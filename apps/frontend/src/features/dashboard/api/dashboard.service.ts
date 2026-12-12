import { api } from '@/shared/api/client';
import type {
  DashboardContainerSummary,
  LiveStats,
  MetricPoint,
  RemoteAccessPath,
  SystemInfo,
} from '../model/dashboard.types';

export const dashboardService = {
  async getLiveStats(signal?: AbortSignal): Promise<LiveStats> {
    const { data } = await api.get<LiveStats>('/system/dashboard/stats', {
      signal,
      timeout: 15_000,
    });
    return data;
  },

  async getSystemInfo(signal?: AbortSignal): Promise<SystemInfo> {
    const { data } = await api.get<SystemInfo>('/system/dashboard/info', {
      signal,
      timeout: 60_000,
    });
    return data;
  },

  async getHistory(
    hours: number,
    signal?: AbortSignal,
  ): Promise<MetricPoint[]> {
    const { data } = await api.get<{ points: MetricPoint[] }>(
      '/system/dashboard/history',
      { params: { hours }, signal, timeout: 15_000 },
    );
    return data.points;
  },

  async getRemoteAccess(signal?: AbortSignal): Promise<RemoteAccessPath[]> {
    const { data } = await api.get<RemoteAccessPath[]>(
      '/system/dashboard/remote-access',
      { signal, timeout: 15_000 },
    );
    return data;
  },

  async getContainerSummary(
    signal?: AbortSignal,
  ): Promise<DashboardContainerSummary> {
    const { data } = await api.get<DashboardContainerSummary>(
      '/docker/dashboard/container-summary',
      { signal, timeout: 15_000 },
    );
    if (
      !Number.isSafeInteger(data?.total) ||
      !Number.isSafeInteger(data?.running) ||
      data.running < 0 ||
      data.running > data.total
    ) {
      throw new Error('컨테이너 집계가 올바르지 않습니다.');
    }
    return data;
  },
};
