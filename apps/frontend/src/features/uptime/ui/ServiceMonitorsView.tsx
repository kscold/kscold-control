import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Search } from 'lucide-react';
import { useAuthStore, useModalStore } from '@/shared/model';
import { PERMISSIONS } from '@/shared/config/permissions';
import { SkeletonBlock } from '@/shared/ui/SkeletonBlock';
import { uptimeService } from '../api/uptime.service';
import { summarizeMonitors } from '../lib/monitor-status';
import { useServiceMonitors } from '../model/useServiceMonitors';
import type { ServiceMonitor } from '../model/uptime.types';
import { AddMonitorDialog } from './AddMonitorDialog';
import { MonitorCard } from './MonitorCard';

export function ServiceMonitorsView() {
  const { data: monitors, failed, loading, reload } = useServiceMonitors();
  const canWrite = useAuthStore(
    ({ user, impersonation }) =>
      !impersonation && user?.permissions.includes(PERMISSIONS.SYSTEM_WRITE),
  );
  const { showConfirm, showAlert } = useModalStore();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [params, setParams] = useSearchParams();
  const { rows, counts, attention, summary } = summarizeMonitors(
    monitors ?? [],
  );
  const options = [
    ['all', `전체 ${rows.length}`],
    ['attention', `확인 필요 ${attention}`],
    ['down', `끊김 ${counts.down}`],
    ['retrying', `재확인 중 ${counts.retrying}`],
    ['unknown', `확인 중 ${counts.unknown}`],
    ['up', `정상 ${counts.up}`],
    ['paused', `감시 중지 ${counts.paused}`],
  ];
  const filter =
    options.find(([id]) => id === params.get('status'))?.[0] ?? 'all';
  const term = query.trim().toLowerCase();
  const matches = rows.filter(({ monitor, status }) => {
    const selected =
      filter === 'all' ||
      filter === status ||
      (filter === 'attention' && status !== 'up' && status !== 'paused');
    return (
      selected &&
      (monitor.name.toLowerCase().includes(term) ||
        monitor.url.toLowerCase().includes(term))
    );
  });

  const setFilter = (value: string) => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete('status');
    else next.set('status', value);
    setParams(next, { replace: true });
  };

  const remove = (monitor: ServiceMonitor) =>
    showConfirm(
      `${monitor.name} 감시를 지울까요? 검사 기록도 함께 지워집니다.`,
      async () => {
        try {
          await uptimeService.remove(monitor.id);
          await reload();
        } catch {
          showAlert('감시 대상을 지우지 못했습니다. 목록을 새로고침해 주세요.');
        }
      },
      '감시 지우기',
    );

  return (
    <div className="h-full overflow-auto bg-gray-950 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2 lg:gap-3">
        <div className="mr-auto min-w-0 flex-1">
          <h2 className="text-xl font-bold text-white sm:text-2xl">
            서비스 감시
          </h2>
          {!failed && (
            <p role="status" className="text-sm text-gray-400">
              {monitors ? summary : '불러오는 중…'}
            </p>
          )}
        </div>
        {rows.length > 0 && (
          <div className="order-last flex w-full items-center gap-2 lg:order-none lg:w-1/2 lg:max-w-lg">
            <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 text-gray-400 focus-within:border-blue-400">
              <Search size={16} className="shrink-0" />
              <input
                type="search"
                aria-label="서비스 이름 또는 주소"
                placeholder="이름 또는 주소"
                className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-gray-400 md:text-sm"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="상태"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-11 max-w-1/2 rounded-lg border border-gray-700 bg-gray-900 px-2 text-base text-white md:text-sm"
            >
              {options.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="button"
          disabled={loading}
          onClick={() => void reload()}
          aria-label="서비스 감시 새로고침"
          title="서비스 감시 새로고침"
          className="flex size-11 items-center justify-center rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-60"
        >
          <RefreshCw
            size={17}
            className={loading ? 'motion-safe:animate-spin' : ''}
          />
        </button>
        {canWrite && (
          <button
            type="button"
            onClick={(event) => {
              // Safari는 누른 버튼에 초점을 주지 않아 대화상자가 돌아갈 위치를 잃는다.
              event.currentTarget.focus({ preventScroll: true });
              setAdding(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-400 px-3 text-sm font-semibold text-gray-950 hover:bg-emerald-300"
          >
            <Plus size={17} /> 추가
          </button>
        )}
      </div>
      {failed && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
        >
          서비스 상태를 불러오지 못했습니다.
          {monitors && ' 이전 결과를 표시합니다.'}
        </p>
      )}
      {!monitors && loading && <SkeletonBlock className="h-44 rounded-lg" />}
      {rows.length > 0 && (
        <>
          {matches.length ? (
            <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
              {matches.map(({ monitor, status }) => (
                <MonitorCard
                  key={monitor.id}
                  monitor={monitor}
                  status={status}
                  onRemove={canWrite && !failed ? remove : undefined}
                />
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-gray-400">
              <p role="status">조건에 맞는 서비스가 없습니다.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className="mt-2 min-h-11 px-3 text-blue-300 hover:underline"
              >
                조건 초기화
              </button>
            </div>
          )}
        </>
      )}
      {adding && canWrite && (
        <AddMonitorDialog
          open
          onClose={() => setAdding(false)}
          onAdded={() => {
            setQuery('');
            setFilter('all');
            void reload();
          }}
        />
      )}
    </div>
  );
}
