import type { Ref } from 'react';
import { ArrowUp, History, Loader2, RefreshCw } from 'lucide-react';
import { formatBytes } from '@/shared/lib';
import {
  describeRunOrigin,
  formatRunDuration,
  getRunStatusPresentation,
} from '../lib/backup-format';
import { ALL_TARGETS, HISTORY_LIMITS } from '../model/useBackupManagement';
import type { BackupRun, BackupTargetStatus } from '../model/backup.types';

interface BackupRunHistoryProps {
  sectionRef: Ref<HTMLElement>;
  runs: BackupRun[] | null;
  targets: BackupTargetStatus[];
  filter: string;
  onFilterChange: (targetId: string) => void;
  status: string;
  onStatusChange: (status: string) => void;
  limit: number;
  onLimitChange: (limit: number) => void;
  formatDate: (value: string) => string;
  error: string | null;
  loading: boolean;
  retry: () => void;
  onBack: () => void;
}

const selectClass =
  'h-11 min-w-0 w-full rounded-lg border border-gray-700 bg-gray-900 px-2 text-sm text-gray-100 focus-visible:ring-2 focus-visible:ring-emerald-400';

export function BackupRunHistory({
  sectionRef,
  runs,
  targets,
  filter,
  onFilterChange,
  status,
  onStatusChange,
  limit,
  onLimitChange,
  formatDate,
  error,
  loading,
  retry,
  onBack,
}: BackupRunHistoryProps) {
  const uncertain = new Set(
    targets
      .filter(
        (target) => !target.running && target.lastRun?.status === 'running',
      )
      .map((target) => target.lastRun?.id),
  );
  const displayStatus = (run: BackupRun) =>
    run.status === 'running' && uncertain.has(run.id) ? 'unknown' : run.status;
  const visible =
    status === 'all'
      ? runs
      : runs?.filter((run) => displayStatus(run) === status);

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label="실행 이력"
      className={`@container/history min-w-0 scroll-mt-3 space-y-3 outline-none ${targets.length ? 'min-h-[100cqh]' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex min-w-0 flex-wrap items-center gap-2 text-base font-semibold text-white">
          <History size={17} className="text-emerald-400" />
          실행 이력
          {runs && (
            <span
              className="text-xs font-normal tabular-nums text-gray-400"
              aria-live="polite"
            >
              {status === 'all'
                ? `최근 ${runs.length}건`
                : `최근 ${runs.length}건 중 ${visible?.length}건`}
            </span>
          )}
          {loading && (
            <Loader2
              aria-label="이력 조회 중"
              size={15}
              className="animate-spin text-gray-400"
            />
          )}
        </h2>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-xs text-emerald-300 hover:text-white"
        >
          <ArrowUp size={15} />
          대상 목록
        </button>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
        <label className="col-span-2 flex min-w-0 flex-col gap-1 text-xs text-gray-400 sm:col-span-1">
          대상
          <select
            value={filter}
            onChange={(event) => onFilterChange(event.target.value)}
            className={selectClass}
          >
            <option value={ALL_TARGETS}>전체 대상</option>
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-400">
          결과
          <select
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
            className={selectClass}
          >
            <option value="all">전체 결과</option>
            <option value="failed">실패</option>
            <option value="running">실행 중</option>
            <option value="success">성공</option>
            <option value="unknown">결과 미확인</option>
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-400">
          조회 범위
          <select
            value={limit}
            onChange={(event) => onLimitChange(Number(event.target.value))}
            className={selectClass}
          >
            {HISTORY_LIMITS.map((count) => (
              <option key={count} value={count}>
                최근 {count}건
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-amber-400 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
        >
          <p className="[overflow-wrap:anywhere]">
            {error}
            {runs && ' · 이전 조회 결과입니다.'}
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={retry}
            className="inline-flex min-h-11 items-center gap-1.5 text-xs hover:text-white"
          >
            <RefreshCw size={14} />
            이력 다시 시도
          </button>
        </div>
      )}
      {visible?.length ? (
        <ol
          aria-label="최근 실행 기록"
          className="divide-y divide-gray-800 border-y border-gray-800"
        >
          {visible.map((run) => {
            const state = displayStatus(run);
            const result = getRunStatusPresentation(state);
            const duration = formatRunDuration(run.startedAt, run.finishedAt);
            return (
              <li
                key={run.id}
                className="grid min-w-0 gap-2 py-3 text-xs leading-5 text-gray-400 [overflow-wrap:anywhere] @min-[42rem]/history:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.25fr)] @min-[42rem]/history:gap-5"
              >
                <div className="min-w-0">
                  <div className="flex items-start gap-2">
                    <span
                      className={`shrink-0 rounded border px-1.5 text-[11px] font-medium ${result.className}`}
                    >
                      {result.label}
                    </span>
                    <span className="min-w-0 font-mono text-sm text-gray-100">
                      {run.targetName ?? '이름 미확인'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-2 tabular-nums">
                    <time dateTime={run.startedAt}>
                      {formatDate(run.startedAt)}
                    </time>
                    {duration && <span>{duration}</span>}
                  </div>
                </div>
                <div className="min-w-0 text-gray-300">
                  <span>{describeRunOrigin(run)}</span>
                  {run.archiveSizeBytes !== null && (
                    <span className="ml-2 whitespace-nowrap text-gray-400">
                      {formatBytes(run.archiveSizeBytes)}
                    </span>
                  )}
                </div>
                <p
                  className={
                    run.status === 'failed' ? 'text-rose-300' : 'text-gray-400'
                  }
                >
                  {state === 'unknown'
                    ? '실행 결과가 아직 기록되지 않았습니다.'
                    : run.message || '-'}
                </p>
              </li>
            );
          })}
        </ol>
      ) : runs && !error && !loading ? (
        <p className="py-10 text-center text-sm text-gray-400">
          {runs.length
            ? '현재 조회 범위에 해당 결과가 없습니다.'
            : '아직 실행 기록이 없습니다.'}
        </p>
      ) : null}
    </section>
  );
}
