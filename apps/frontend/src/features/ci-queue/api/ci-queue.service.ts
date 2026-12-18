import { api } from '@/shared/api/client';
import { BaseApiService } from '@/shared/api/base.service';
import type { CiQueueSnapshot } from '../model/ci-queue.types';

/** CI/CD 대기열 API */
export class CiQueueService extends BaseApiService {
  private readonly basePath = '/ci-queue';

  async getStatus(signal?: AbortSignal): Promise<CiQueueSnapshot> {
    try {
      const { data } = await api.get<CiQueueSnapshot>(this.basePath, {
        signal,
      });
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('CiQueueService', 'getStatus', error);
      this.handleError(error, 'CI/CD 대기열 조회 실패');
    }
  }

  private async change(path: string, fallback: string) {
    try {
      const { data } = await api.post<CiQueueSnapshot>(
        `${this.basePath}/${path}`,
      );
      return data;
    } catch (error) {
      this.logError('CiQueueService', path, error);
      this.handleError(error, fallback);
    }
  }

  setPaused(paused: boolean) {
    return this.change(
      paused ? 'pause' : 'resume',
      paused ? '일시 정지 실패' : '다시 시작 실패',
    );
  }

  cancel(id: string) {
    return this.change(`jobs/${id}/cancel`, '대기 취소 실패');
  }

  resolve(id: string) {
    return this.change(`jobs/${id}/resolve`, '작업 정리 실패');
  }
}

export const ciQueueService = new CiQueueService();
