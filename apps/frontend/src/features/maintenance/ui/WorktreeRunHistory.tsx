import { RefreshCw } from 'lucide-react';
import { formatShortDateTime } from '@/shared/lib';
import { formatSize } from '../lib/format';
import {
  KEEP_REASON_LABELS,
  type WorktreeCleanupRun,
  type WorktreeCleanupTargetStatus,
} from '../model/maintenance.types';
import { MaintenanceSelect } from './MaintenanceFilters';

function HistoryEntry({ run }: { run: WorktreeCleanupRun }) {
  const failed = run.status === 'failed';
  const running = run.status === 'running';
  const unverified = run.kept.some((item) =>
    item.reasons.includes('inspection-failed'),
  );
  return (
    <li className="space-y-2 py-3 text-xs text-gray-400 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="min-w-0 font-mono text-sm font-medium text-white">
          {run.targetName ?? '대상명 미확인'}
        </span>
        <span>{formatShortDateTime(run.startedAt)}</span>
        <span className="min-w-0">
          {run.trigger === 'schedule'
            ? '예약'
            : `수동${run.actorEmail ? ' · ' + run.actorEmail : ''}`}
        </span>
        <span
          className={
            failed
              ? 'text-red-300'
              : running
                ? 'text-sky-300'
                : unverified
                  ? 'text-amber-200'
                  : 'text-emerald-300'
          }
        >
          {failed
            ? '실패'
            : running
              ? '정리 중'
              : `${run.removed.length}개 정리 · ${run.kept.length}개 보존${unverified ? ' · 확인 실패 포함' : ''}`}
        </span>
      </div>
      {run.message && <p className="leading-5 text-gray-300">{run.message}</p>}
      {run.status === 'success' && (
        <p>
          폴더 크기 합 {formatSize(run.freedBytes)} ·{' '}
          {run.diskReclaimedBytes === null
            ? '실제 여유 공간 미측정'
            : `실제 여유 공간 +${formatSize(run.diskReclaimedBytes)}`}
        </p>
      )}
      {run.removed.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-gray-200">
            지운 폴더와 백업 위치
          </summary>
          <ul className="space-y-2">
            {run.removed.map((item) => (
              <li key={item.name}>
                <p className="font-mono text-gray-200">
                  {item.name} · {item.branch ?? item.headSha.slice(0, 8)} ·{' '}
                  {formatSize(item.sizeBytes)}
                </p>
                <p className="mt-1 font-mono">{item.backupPath}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {run.kept.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-gray-200">
            남긴 폴더 {run.kept.length}개
          </summary>
          <ul className="space-y-2">
            {run.kept.map((item) => (
              <li key={item.name} className="flex flex-wrap gap-x-3 gap-y-1">
                <span className="min-w-0 font-mono text-gray-200">
                  {item.name}
                </span>
                {item.reasons.map((reason) => (
                  <span
                    key={reason}
                    className={
                      reason === 'inspection-failed' ? 'text-amber-200' : ''
                    }
                  >
                    {KEEP_REASON_LABELS[reason]}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

interface Props {
  targets: WorktreeCleanupTargetStatus[];
  targetId: string;
  onTargetChange: (targetId: string) => void;
  runs: WorktreeCleanupRun[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function WorktreeRunHistory({
  targets,
  targetId,
  onTargetChange,
  runs,
  loading,
  error,
  onRetry,
}: Props) {
  const options = {
    '': '전체 대상',
    ...Object.fromEntries(targets.map((target) => [target.id, target.name])),
  };
  return (
    <section aria-labelledby="worktree-history-title" className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 pb-3">
        <h2
          className="text-base font-semibold text-white"
          id="worktree-history-title"
        >
          실행 이력
        </h2>
        <div className="w-full min-w-0 sm:w-64">
          <MaintenanceSelect
            label="이력 대상"
            options={options}
            value={targetId}
            onChange={onTargetChange}
          />
        </div>
      </div>
      {error !== null && (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-red-400 bg-red-950/30 px-3 py-1 text-sm text-red-200"
        >
          <span className="min-w-0">
            {runs ? '이전 이력입니다. ' : ''}
            {error}
          </span>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 px-2 text-gray-100"
            disabled={loading}
            onClick={onRetry}
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={loading ? 'animate-spin' : ''}
            />{' '}
            이력 다시 시도
          </button>
        </div>
      )}
      {loading && !runs && (
        <p className="py-4 text-sm text-gray-400">이력 조회 중</p>
      )}
      {runs?.length === 0 && !error && (
        <p className="py-6 text-center text-sm text-gray-400">
          조회된 실행 기록이 없습니다.
        </p>
      )}
      {runs && runs.length > 0 && (
        <ul className="divide-y divide-gray-800">
          {runs.map((run) => (
            <HistoryEntry key={run.id} run={run} />
          ))}
        </ul>
      )}
    </section>
  );
}
