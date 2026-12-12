import { useCallback, useState } from 'react';
import { LineChart, RefreshCw } from 'lucide-react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { SkeletonBlock } from '@/shared/ui/SkeletonBlock';
import { dashboardService } from '../api/dashboard.service';
import { MetricHistoryPlot } from './MetricHistoryPlot';

const RANGES = [6, 24, 72];

function History({
  hours,
  refreshVersion,
}: {
  hours: number;
  refreshVersion: number;
}) {
  const load = useCallback(
    (signal: AbortSignal) => dashboardService.getHistory(hours, signal),
    [hours],
  );
  const { data, failed, loading, reload } = usePollingResource(
    load,
    60_000,
    refreshVersion,
  );
  return (
    <>
      {failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 text-sm text-amber-200"
        >
          <p>
            사용률 기록을 불러오지 못했습니다.
            {!!data?.length && ' 이전 기록입니다.'}
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => void reload()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 px-3 text-xs text-gray-200 hover:bg-gray-800"
          >
            <RefreshCw
              size={14}
              className={loading ? 'motion-safe:animate-spin' : ''}
            />{' '}
            다시 시도
          </button>
        </div>
      )}
      {!data && !failed && <SkeletonBlock className="h-44 rounded-lg" />}
      {!failed && data?.length === 0 && (
        <p className="py-8 text-center text-sm text-gray-400">
          이 기간에 수집된 기록이 없습니다.
        </p>
      )}
      {!!data?.length && <MetricHistoryPlot points={data} />}
    </>
  );
}

export function MetricHistoryCard({
  refreshVersion = 0,
}: {
  refreshVersion?: number;
}) {
  const [hours, setHours] = useState(24);
  return (
    <section className="min-w-0 rounded-lg border border-gray-800 bg-gray-900 p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <LineChart size={17} className="text-sky-300" />
          사용률 추이
        </h3>
        <div
          role="group"
          aria-label="조회 기간"
          className="flex rounded-lg bg-gray-950 p-0.5"
        >
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={hours === range}
              onClick={() => setHours(range)}
              className={`min-h-10 min-w-12 rounded-md px-1 text-xs sm:min-w-14 ${
                hours === range
                  ? 'bg-gray-700 font-semibold text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {range}시간
            </button>
          ))}
        </div>
      </div>
      <History key={hours} hours={hours} refreshVersion={refreshVersion} />
    </section>
  );
}
