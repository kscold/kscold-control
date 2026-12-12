import { api } from '@/shared/api/client';

export const containerOpsService = {
  /** 컨테이너 로그 마지막 lines 줄 (서버가 최대 2000 으로 자름) */
  async getLogs(
    dockerId: string,
    lines: number,
    signal?: AbortSignal,
  ): Promise<string> {
    const { data } = await api.get<{ text: string }>(
      `/docker/containers/${encodeURIComponent(dockerId)}/logs`,
      { params: { tail: lines }, signal, timeout: 30_000 },
    );
    if (typeof data.text !== 'string')
      throw new Error('로그 응답 형식이 올바르지 않습니다.');
    return data.text;
  },

  async restart(dockerId: string): Promise<void> {
    await api.post(
      `/docker/containers/${encodeURIComponent(dockerId)}/restart`,
    );
  },

  async restartStack(project: string): Promise<string[]> {
    const { data } = await api.post<{ restarted: string[] }>(
      `/docker/stacks/${encodeURIComponent(project)}/restart`,
    );
    return data.restarted;
  },
};
