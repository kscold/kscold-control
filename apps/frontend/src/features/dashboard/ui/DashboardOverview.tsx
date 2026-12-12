import { useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { formatUptime } from '@/shared/lib';
import { dashboardService } from '../api/dashboard.service';
import { SystemStatsCard } from './SystemStatsCard';
import { DiskUsageCard } from './DiskUsageCard';
import { DockerStorageDetailsCard } from './DockerStorageDetailsCard';
import { QuickActions } from './QuickActions';
import { RemoteAccessCard } from './RemoteAccessCard';
import { MetricHistoryCard } from './MetricHistoryCard';

interface DashboardOverviewProps {
  summary?: (refreshVersion: number) => ReactNode;
}

export function DashboardOverview({ summary }: DashboardOverviewProps) {
  const [version, setVersion] = useState(0);
  const system = usePollingResource(
    dashboardService.getSystemInfo,
    null,
    version,
  );
  const live = usePollingResource(
    dashboardService.getLiveStats,
    5_000,
    version,
  );
  const containers = usePollingResource(
    dashboardService.getContainerSummary,
    5_000,
    version,
  );
  const missed = [
    live.failed && 'CPU·메모리',
    containers.failed && '컨테이너',
  ].filter(Boolean);
  const diskUnavailable = system.data !== null && !(system.data.disk.total > 0);

  return (
    <div className="h-full overflow-auto bg-gray-950 p-4 sm:p-6">
      <header className="mb-4 flex items-center gap-3 sm:mb-5">
        <div className="mr-auto flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-xl font-bold text-white sm:text-2xl">
            Dashboard
          </h2>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-400">
            {system.updatedAt && (
              <span>
                시스템 수집{' '}
                {new Date(system.updatedAt).toLocaleTimeString('ko-KR')}
              </span>
            )}
            {live.data && <span>가동 {formatUptime(live.data.uptime)}</span>}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVersion((value) => value + 1)}
          disabled={system.loading}
          aria-label="대시보드 새로고침"
          title="대시보드 새로고침"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-60"
        >
          <RefreshCw
            size={17}
            className={system.loading ? 'motion-safe:animate-spin' : ''}
          />
        </button>
      </header>

      {summary?.(version)}
      <RemoteAccessCard refreshVersion={version} />

      {missed.length > 0 && (
        <p
          role="alert"
          className="mb-3 rounded-lg bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
        >
          {missed.join(', ')} 조회 실패. 표시된 수치는 마지막으로 받은 값입니다.
        </p>
      )}
      <SystemStatsCard
        containerCount={containers.data?.total ?? null}
        runningCount={containers.data?.running ?? null}
        liveStats={live.data}
        liveFailed={live.failed}
        containersFailed={containers.failed}
      />

      <div className="mb-4 grid grid-cols-1 gap-4 sm:mb-5 xl:grid-cols-2">
        <MetricHistoryCard refreshVersion={version} />
        <div className="min-w-0">
          {system.failed && (
            <p
              role="alert"
              className="mb-3 rounded-lg bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
            >
              시스템 정보를 불러오지 못했습니다.
              {system.data && ' 이전 수집값을 표시합니다.'}
            </p>
          )}
          {diskUnavailable ? (
            <p role="alert" className="py-3 text-sm text-amber-200">
              디스크 용량을 확인하지 못했습니다.
            </p>
          ) : (
            (!system.failed || system.data) && (
              <DiskUsageCard systemInfo={system.data} />
            )
          )}
        </div>
      </div>
      {!diskUnavailable && (
        <DockerStorageDetailsCard systemInfo={system.data} />
      )}
      <QuickActions />
    </div>
  );
}
