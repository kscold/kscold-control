import { Trash2 } from 'lucide-react';
import { statusLabel, type DisplayStatus } from '../lib/monitor-status';
import type { ServiceMonitor } from '../model/uptime.types';
import { LatencyBars } from './LatencyBars';

const STATUS_COLOR = {
  up: 'text-emerald-300',
  down: 'text-red-300',
  unknown: 'text-amber-300',
  retrying: 'text-amber-300',
  paused: 'text-gray-400',
};

function since(iso: string | null): string {
  if (!iso) return '-';
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours}시간 전` : `${Math.floor(hours / 24)}일 전`;
}

interface MonitorCardProps {
  monitor: ServiceMonitor;
  status: DisplayStatus;
  onRemove?: (monitor: ServiceMonitor) => void;
}

export function MonitorCard({ monitor, status, onRemove }: MonitorCardProps) {
  const {
    name,
    url,
    lastCheckedAt,
    stateChangedAt,
    recent,
    lastError,
    uptime24hPercent,
    averageLatencyMs,
  } = monitor;
  const failed = status === 'down' || status === 'retrying';
  return (
    <article
      aria-label={name}
      className={`min-w-0 rounded-lg border bg-gray-900 p-4 ${status === 'down' ? 'border-red-400/50' : 'border-gray-800'}`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h3 className="min-w-0 font-semibold text-white">{name}</h3>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${STATUS_COLOR[status]}`}
            >
              <span
                className="size-2 rounded-full bg-current"
                aria-hidden="true"
              />
              {statusLabel[status]}
            </span>
          </div>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            title={url}
            className="block truncate py-1 text-xs text-gray-400 hover:text-white hover:underline focus-visible:whitespace-normal"
          >
            {url}
          </a>
        </div>
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(monitor)}
            aria-label={`${name} 감시 지우기`}
            title="감시 지우기"
              className="-mt-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-800 hover:text-red-300"
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>
      {failed && (lastError || (status === 'down' && stateChangedAt)) && (
        <div
          className={`mt-2 flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs ${STATUS_COLOR[status]}`}
        >
          {lastError && <p>마지막 실패: {lastError}</p>}
          {status === 'down' && stateChangedAt && (
            <p>{since(stateChangedAt)}부터 끊김</p>
          )}
        </div>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-1 border-t border-gray-800 pt-3 text-xs text-gray-400">
        <div>
          <dt>24시간 가동률</dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums text-gray-100">
            {uptime24hPercent === null ? '-' : `${uptime24hPercent}%`}
          </dd>
        </div>
        <div>
          <dt>평균 응답</dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums text-gray-100">
            {averageLatencyMs === null ? '-' : `${averageLatencyMs}ms`}
          </dd>
        </div>
        <div>
          <dt>마지막 확인</dt>
          <dd className="mt-1 text-sm font-semibold text-gray-100">
            {since(lastCheckedAt)}
          </dd>
        </div>
      </dl>
      {recent.length > 0 ? (
        <LatencyBars recent={recent} />
      ) : (
        <p className="mt-3 flex min-h-11 items-center text-xs text-gray-400">
          최근 24시간 검사 기록 없음
        </p>
      )}
    </article>
  );
}
