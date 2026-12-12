import { useCallback, useEffect, useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { logsService } from '../api/logs.service';
import { LIVE_SOURCE_ID } from '../lib/logs.constants';

export function useLogSources(containerId: string) {
  const [selection, setSelection] = useState(LIVE_SOURCE_ID);
  const load = useCallback(
    async (signal: AbortSignal) => ({
      containerId,
      items: containerId
        ? await logsService.listArchiveSources(containerId, signal)
        : [],
    }),
    [containerId],
  );
  const { data, failed, loading, reload } = usePollingResource(load, null);

  // 보관 파일 이름은 다른 컨테이너와 겹칠 수 있어 목록과 선택을 컨테이너별로 한정한다.
  const archiveSources = data?.containerId === containerId ? data.items : [];
  const selectedArchiveSource =
    archiveSources.find((source) => source.id === selection) ?? null;
  useEffect(() => setSelection(LIVE_SOURCE_ID), [containerId]);

  return {
    archiveSources,
    selectedArchiveSource,
    selectedSourceId: selectedArchiveSource?.id ?? LIVE_SOURCE_ID,
    setSelectedSourceId: setSelection,
    archiveError:
      failed && containerId ? '보관 로그 목록을 불러오지 못했습니다.' : null,
    isArchiveLoading: loading,
    loadArchiveSources: reload,
  };
}
