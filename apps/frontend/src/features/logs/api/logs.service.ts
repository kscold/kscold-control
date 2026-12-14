import axios from 'axios';
import { api } from '@/shared/api/client';
import { API_URL } from '@/shared/config';
import { LIVE_SOURCE_ID } from '../lib/logs.constants';
import type {
  DockerContainer,
  DockerLogArchiveSource,
  LogLineCount,
  LogServiceList,
  LogType,
  ServiceLogRead,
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

function isServiceList(data: unknown): data is LogServiceList {
  if (!data || typeof data !== 'object') return false;
  const { services, problems } = data as Partial<LogServiceList>;
  return (
    Array.isArray(services) &&
    Array.isArray(problems) &&
    services.every(
      (service) =>
        typeof service?.id === 'string' &&
        typeof service.name === 'string' &&
        Array.isArray(service.sources) &&
        service.sources.every(
          (source) =>
            typeof source?.id === 'string' &&
            typeof source.label === 'string' &&
            typeof source.kind === 'string',
        ),
    )
  );
}

/** 서비스 로그 요청이 실패했을 때 화면에 보일 말 */
export function describeServiceLogError(error: unknown): string {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status === 403) return '이 로그를 볼 권한이 없습니다.';
  if (status === 404)
    return '설정에서 빠진 로그입니다. 목록을 새로고침해 주세요.';
  return '로그를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
}

export const logsService = {
  async listServices(signal?: AbortSignal): Promise<LogServiceList> {
    const { data } = await api.get<unknown>('/logs/services', {
      signal,
      timeout: 15_000,
    });
    if (!isServiceList(data))
      throw new Error('로그 목록 형식이 올바르지 않습니다.');
    return data;
  },

  async readServiceLog(
    sourceId: string,
    lines: number,
    signal?: AbortSignal,
  ): Promise<ServiceLogRead> {
    const { data } = await api.get<Partial<ServiceLogRead>>(
      '/logs/services/read',
      { params: { sourceId, lines }, signal, timeout: 30_000 },
    );
    return {
      sourceId,
      lines,
      logs: linesFrom(data),
      error: typeof data.error === 'string' ? data.error : null,
      readAt:
        typeof data.readAt === 'string'
          ? data.readAt
          : new Date().toISOString(),
    };
  },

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
