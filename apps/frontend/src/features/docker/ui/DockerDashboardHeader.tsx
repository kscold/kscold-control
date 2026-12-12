import { Plus, RefreshCw } from 'lucide-react';

interface DockerDashboardHeaderProps {
  isCreating: boolean;
  onCreate?: () => void;
  onReload: () => void;
  loading: boolean;
  updatedAt: number | null;
}

export function DockerDashboardHeader({
  isCreating,
  onCreate,
  onReload,
  loading,
  updatedAt,
}: DockerDashboardHeaderProps) {
  return (
    <header className="mb-3 flex shrink-0 items-center gap-2">
      <div className="mr-auto min-w-0">
        <h1 className="text-lg font-bold text-white sm:text-2xl">
          Docker 컨테이너
        </h1>
        {updatedAt !== null && (
          <div className="mt-0.5 text-xs tabular-nums text-gray-400">
            {new Date(updatedAt).toLocaleTimeString('ko-KR', { hour12: false })}{' '}
            기준
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label="컨테이너 새로고침"
        title="컨테이너 새로고침"
        disabled={loading}
        className="grid size-11 shrink-0 place-items-center rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 disabled:opacity-50"
        onClick={onReload}
      >
        <RefreshCw
          size={17}
          className={loading ? 'motion-safe:animate-spin' : ''}
        />
      </button>
      {onCreate && (
        <button
          type="button"
          aria-label="인스턴스 생성"
          title="인스턴스 생성"
          onClick={onCreate}
          disabled={isCreating}
          className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:px-4"
        >
          <Plus size={19} />
          <span className="hidden sm:inline">인스턴스 생성</span>
        </button>
      )}
    </header>
  );
}
