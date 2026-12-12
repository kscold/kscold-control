import { useState } from 'react';
import { History, Trash2, Loader2, PackageOpen, RotateCcw } from 'lucide-react';
import { repositoryService, type ProjectVersion } from '@/entities/project';
import { formatBytes, formatFullDateTime } from '@/shared/lib';
import { useProjectVersions } from '../model/useProjectTree';
import { RepositoryError } from './RepositoryError';

interface VersionListProps {
  projectId: string;
  canWrite: boolean;
  canDelete: boolean;
  onRestored: () => void;
}

export function VersionList({
  projectId,
  canWrite,
  canDelete,
  onRestored,
}: VersionListProps) {
  const { data, loading, failed, reload } = useProjectVersions(projectId);
  const versions = data ?? [];
  const [cleaning, setCleaning] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const busy = cleaning || restoringId !== null || loading;

  const handleRestore = async (version: ProjectVersion) => {
    const ok = window.confirm(
      `이 프로젝트를 ${formatFullDateTime(version.createdAt)} 버전으로 되돌립니다.\n` +
        '현재 상태는 복원 직전 자동으로 스냅샷에 백업됩니다. 계속하시겠습니까?',
    );
    if (!ok) return;
    setRestoringId(version.id);
    try {
      await repositoryService.restoreVersion(projectId, version.id);
      onRestored();
      alert('이전 버전으로 복원되었습니다.');
    } catch {
      alert('버전 복원에 실패했습니다.');
    } finally {
      setRestoringId(null);
    }
  };

  const handleCleanup = async () => {
    if (versions.length <= 1) return;
    const ok = window.confirm(
      `최신 버전 1개를 남기고 나머지 ${versions.length - 1}개를 삭제합니다. 계속하시겠습니까?`,
    );
    if (!ok) return;
    setCleaning(true);
    try {
      const { deleted } = await repositoryService.cleanupVersions(projectId);
      alert(`${deleted}개의 이전 버전이 삭제되었습니다.`);
      await reload();
    } catch {
      alert('버전 삭제에 실패했습니다.');
    } finally {
      setCleaning(false);
    }
  };

  if (loading)
    return (
      <Loader2
        size={20}
        aria-label="버전 조회 중"
        className="mx-auto my-12 animate-spin text-gray-400"
      />
    );
  if (failed)
    return (
      <RepositoryError
        message="버전 목록을 불러오지 못했습니다."
        onRetry={reload}
      />
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium text-gray-200">
          <History size={16} />
          저장된 버전 {versions.length}개
        </h3>
        {canDelete && versions.length > 1 && (
          <button
            type="button"
            onClick={handleCleanup}
            disabled={busy}
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
          >
            {cleaning ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Trash2 size={15} />
            )}
            이전 버전 모두 삭제
          </button>
        )}
      </div>
      {versions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-gray-400">
          <PackageOpen size={30} />
          <p className="text-sm">저장된 버전이 없습니다</p>
        </div>
      ) : (
        <ol className="divide-y divide-gray-800">
          {versions.map((version, index) => (
            <li
              key={version.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <div className="min-w-0 flex-[1_1_16rem]">
                <div className="flex flex-wrap items-center gap-2 text-sm text-gray-200">
                  {index === 0 && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs font-medium text-emerald-300">
                      최신
                    </span>
                  )}
                  <time dateTime={version.createdAt}>
                    {formatFullDateTime(version.createdAt)}
                  </time>
                  <span className="text-xs text-gray-400">
                    {formatBytes(version.compressedSize)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-400 [overflow-wrap:anywhere]">
                  {version.filename}
                </p>
              </div>
              {canWrite && index !== 0 && (
                <button
                  type="button"
                  onClick={() => handleRestore(version)}
                  disabled={busy}
                  className="flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 text-xs font-medium text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
                >
                  {restoringId === version.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RotateCcw size={14} />
                  )}
                  이 버전으로 되돌리기
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
