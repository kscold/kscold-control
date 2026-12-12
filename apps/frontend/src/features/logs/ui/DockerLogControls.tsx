import { useEffect, useState } from 'react';
import { History, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { formatBytes, formatShortDateTime } from '@/shared/lib';
import { Dialog } from '@/shared/ui/Dialog';
import { LIVE_SOURCE_ID } from '../lib/logs.constants';
import type { useLogs } from '../model/useLogs';
import { LogToolButton } from './LogToolButton';
import { logAction, logInput } from './logs.styles';

const ranges = [
  ['none', '전체 기간'],
  ['15m', '최근 15분'],
  ['1h', '최근 1시간'],
  ['6h', '최근 6시간'],
  ['24h', '최근 24시간'],
  ['168h', '최근 7일'],
  ['custom', '직접 범위'],
] as const;
const filters = [
  ['all', '전체'],
  ['errors', '에러만'],
  ['nginx-access', 'Access'],
  ['nginx-error', 'Nginx Error'],
] as const;
type LogControls = ReturnType<typeof useLogs>;

function Controls({ model: m }: { model: LogControls }) {
  const archive = m.selectedArchiveSource;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 items-center gap-2 lg:grid-cols-[minmax(0,1fr)_10rem_auto]">
        <div className="flex min-w-0 gap-2">
          <select
            aria-label="로그 원본"
            className={logInput}
            value={m.selectedSourceId}
            onChange={(e) => m.setSelectedSourceId(e.target.value)}
          >
            <option value={LIVE_SOURCE_ID}>Live</option>
            {m.archiveSources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.type === 'current' ? '현재 json.log' : source.label}
                {source.compressed ? ' (.gz)' : ''}
              </option>
            ))}
          </select>
          <LogToolButton
            icon={RefreshCw}
            label="보관 목록 새로고침"
            busy={m.isArchiveLoading}
            disabled={m.isArchiveLoading}
            onClick={m.loadArchiveSources}
          />
        </div>
        <select
          className={logInput}
          aria-label="조회 기간"
          value={m.dockerSince}
          onChange={(event) => {
            const choice = ranges.find(
              ([value]) => value === event.target.value,
            );
            if (choice) m.setDockerSince(choice[0]);
          }}
        >
          {ranges.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 text-sm text-gray-200 lg:px-2">
          <input
            type="checkbox"
            checked={m.dockerTimestamps}
            onChange={(e) => m.setDockerTimestamps(e.target.checked)}
            className="size-4 accent-blue-500"
          />
          시각 표시
        </label>
      </div>
      {m.archiveError && (
        <p role="alert" className="text-sm text-amber-300">
          {m.archiveError}
        </p>
      )}
      {archive && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 break-all text-xs text-gray-400">
          <span>{archive.path}</span>
          <span>{formatBytes(archive.size)}</span>
          <span>{formatShortDateTime(archive.modifiedAt)}</span>
        </div>
      )}
      {m.dockerSince === 'custom' && (
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <label className="min-w-0 text-xs text-gray-400">
            시작 시각
            <input
              type="datetime-local"
              className={logInput}
              value={m.dockerStartAt}
              onChange={(e) => m.setDockerStartAt(e.target.value)}
            />
          </label>
          <label className="min-w-0 text-xs text-gray-400">
            끝 시각
            <input
              type="datetime-local"
              className={logInput}
              value={m.dockerEndAt}
              onChange={(e) => m.setDockerEndAt(e.target.value)}
            />
          </label>
          {m.rangeError && (
            <p role="alert" className="text-sm text-amber-300 lg:col-span-2">
              {m.rangeError}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="로그 분류"
          className="mr-auto flex flex-wrap gap-1"
        >
          {filters.map(([key, label]) => {
            if (key.startsWith('nginx-') && !m.isNginxContainer) return null;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={m.dockerFilter === key}
                className={`${logAction} aria-pressed:bg-blue-950 aria-pressed:text-blue-200`}
                onClick={() => m.setDockerFilter(key)}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className={logAction}
            disabled={!m.canLoadOlderLogs}
            onClick={m.loadOlderLogs}
          >
            <History size={16} /> 더 이전
          </button>
          <button
            type="button"
            className={logAction}
            disabled={m.effectiveLineCount === 200}
            onClick={m.resetLogWindow}
          >
            최근 200줄
          </button>
        </div>
      </div>
    </div>
  );
}

export function DockerLogControls({ model }: { model: LogControls }) {
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(
    () => window.matchMedia?.('(min-width: 64rem)').matches ?? false,
  );

  useEffect(() => {
    const query = window.matchMedia?.('(min-width: 64rem)');
    if (!query) return;
    const update = () => {
      setWide(query.matches);
      setOpen(false);
    };
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  if (wide) return <Controls model={model} />;
  const range = ranges.find(([key]) => key === model.dockerSince)?.[1];
  const filter = filters.find(([key]) => key === model.dockerFilter)?.[1];
  return (
    <div>
      <button
        type="button"
        aria-label="로그 조회 조건"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg bg-gray-900 px-3 text-left text-sm text-gray-200"
      >
        <SlidersHorizontal size={16} className="shrink-0 text-blue-300" />
        <span className="min-w-0 flex-1 truncate">
          {model.selectedArchiveSource?.label ?? 'Live'} · {range} · {filter}
        </span>
        <span className="shrink-0 text-xs text-blue-300">조회 조건</span>
      </button>
      {!open && (model.rangeError || model.archiveError) && (
        <p role="alert" className="mt-1 text-sm text-amber-300">
          {model.rangeError || model.archiveError}
        </p>
      )}
      <Dialog
        title="로그 조회 조건"
        open={open}
        onClose={() => setOpen(false)}
        closeOnBackdrop
      >
        <Controls model={model} />
      </Dialog>
    </div>
  );
}
