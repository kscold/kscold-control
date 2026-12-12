import { LayoutGrid, RefreshCw, Server } from 'lucide-react';

interface TopologyLegendProps {
  loading: boolean;
  onRefresh: () => void;
  generatedAt: number | null;
  /** 넘기지 않으면 자동 정렬 버튼을 숨김 (배치 변경 권한이 없을 때) */
  onResetLayout?: () => void;
  resettingLayout?: boolean;
}

const LEGEND_ITEMS = [
  { color: 'bg-indigo-500', label: 'Internet' },
  { color: 'bg-blue-500', label: 'Host' },
  { color: 'bg-amber-500', label: 'Nginx' },
  { color: 'bg-emerald-500', label: 'App' },
  { color: 'bg-sky-500', label: 'DB' },
];

export function TopologyLegend({
  loading,
  onRefresh,
  generatedAt,
  onResetLayout,
  resettingLayout = false,
}: TopologyLegendProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-gray-800 bg-gray-950 px-3 py-1.5">
      <div className="mr-auto flex min-w-0 items-center gap-2 sm:mr-1">
        <Server size={16} className="shrink-0 text-sky-400" />
        <span className="truncate text-sm font-bold text-white">
          <span className="hidden sm:inline">Infrastructure Topology</span>
          <span className="sm:hidden">Topology</span>
        </span>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={loading || resettingLayout}
        aria-label="토폴로지 새로고침"
        title="토폴로지 새로고침"
        className="grid size-11 shrink-0 place-items-center rounded-lg text-gray-300 hover:bg-gray-800 transition hover:text-white disabled:opacity-50"
      >
        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
      </button>

      {onResetLayout && (
        <button
          type="button"
          onClick={onResetLayout}
          disabled={loading || resettingLayout}
          title="옮겨 둔 노드 배치를 지우고 기본 배치로 다시 그립니다"
          className="flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs text-gray-300 hover:bg-gray-800 transition hover:text-white disabled:opacity-50"
        >
          <LayoutGrid size={14} />
          <span>자동 정렬</span>
        </button>
      )}

      {/* 색 범례는 휴대폰에서 노드를 가려 넓은 화면에서만 보인다 */}
      <div className="ml-auto hidden max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 py-2 text-xs lg:flex">
        {LEGEND_ITEMS.map((item) => (
          <span key={item.label} className="flex items-center gap-1">
            <span
              className={`inline-block h-2 w-2 rounded-full ${item.color}`}
            />
            <span className="text-gray-400">{item.label}</span>
          </span>
        ))}
        {generatedAt ? (
          <span className="border-l border-gray-700 pl-2.5 text-gray-400">
            {new Date(generatedAt).toLocaleTimeString('ko-KR')}
          </span>
        ) : null}
      </div>
    </div>
  );
}
