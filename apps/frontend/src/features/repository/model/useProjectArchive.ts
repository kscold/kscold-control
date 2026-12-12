import { useState } from 'react';
import { repositoryService } from '@/entities/project';

export function useProjectArchive(projectId: string) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      await repositoryService.downloadArchive(projectId);
    } catch {
      setError('프로젝트를 다운로드하지 못했습니다.');
    } finally {
      setDownloading(false);
    }
  }

  return { downloading, error, download };
}
