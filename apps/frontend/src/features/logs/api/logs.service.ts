import { api } from '@/shared/api/client';
import { API_URL } from '@/shared/config';
import { LIVE_SOURCE_ID } from '../lib/logs.constants';
import type {
  DockerContainer,
  DockerLogArchiveSource,
  LogLineCount,
  LogType,
} from '../model/logs.types';

interface Pm2LogsResponse {
  out: string[];
  error: string[];
}

function linesFrom(data: { logs?: unknown }): string[] {
  if (
    !Array.isArray(data.logs) ||
    data.logs.some((line) => typeof line !== 'string')
  ) {
    throw new Error('로그 응답 형식이 올바르지 않습니다.');
  }
  return data.logs;
}

export const logsService = {
  async listDockerContainers(signal?: AbortSignal): Promise<DockerContainer[]> {
    const { data } = await api.get<DockerContainer[]>(
      '/logs/docker/containers',
      { signal, timeout: 15_000 },
    );
    return data;
  },

  async listArchiveSources(
    containerId: string,
    signal?: AbortSignal,
  ): Promise<DockerLogArchiveSource[]> {
    const { data } = await api.get<{ items?: DockerLogArchiveSource[] }>(
      '/logs/docker/archive/sources',
      { params: { containerId }, signal, timeout: 15_000 },
    );
    if (!Array.isArray(data.items))
      throw new Error('보관 목록 형식이 올바르지 않습니다.');
    return data.items;
  },

  async getPm2Logs(
    lines: LogLineCount,
    signal?: AbortSignal,
  ): Promise<Pm2LogsResponse> {
    const { data } = await api.get<Pm2LogsResponse>('/logs/pm2', {
      params: { lines },
      signal,
      timeout: 30_000,
    });
    return data;
  },

  async getLogs(
    type: Exclude<LogType, 'docker'>,
    lines: LogLineCount,
    signal?: AbortSignal,
  ) {
    const { data } = await api.get<{ logs?: unknown }>('/logs', {
      params: { type, lines },
      signal,
      timeout: 30_000,
    });
    return linesFrom(data);
  },

  async getDockerLogs(
    params: URLSearchParams,
    sourceId: string,
    signal?: AbortSignal,
  ): Promise<string[]> {
    const live = sourceId === LIVE_SOURCE_ID;
    const query = new URLSearchParams(params);
    if (live) query.set('type', 'docker');
    else query.set('sourceId', sourceId);
    const { data } = await api.get<{ logs?: unknown }>(
      live ? '/logs' : '/logs/docker/archive',
      { params: query, signal, timeout: 60_000 },
    );
    return linesFrom(data);
  },

  createDockerStreamUrl(params: URLSearchParams): string {
    return `${API_URL}/api/logs/docker/stream?${params.toString()}`;
  },
};
