import { useRef, useState } from 'react';
import { CalendarClock, Loader2, RefreshCw } from 'lucide-react';
import { formatShortDateTime } from '@/shared/lib';
import type {
  AutomationHealth,
  AutomationJob,
  AutomationKind,
  StorageTrimRun,
} from '../model/maintenance.types';
import { useAutomations } from '../model/useAutomations';
import { MaintenanceFilters, MaintenanceSelect } from './MaintenanceFilters';

const GROUPS: Array<{ kind: AutomationKind; title: string; label: string }> = [
  { kind: 'control', title: 'kscold-control 예약 작업', label: '예약 작업' },
  { kind: 'launchd', title: '맥 자동 실행 작업', label: '맥 자동 실행' },
  { kind: 'container', title: '컨테이너 안 자동 정리', label: '컨테이너' },
];

const HEALTH: Record<AutomationHealth, { label: string; className: string }> = {
  ok: {
    label: '정상',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  },
  failed: {
    label: '실패',
    className: 'border-red-500/40 bg-red-500/10 text-red-200',
  },
  stopped: {
    label: '멈춤',
    className: 'border-gray-600 bg-gray-800 text-gray-300',
  },
  running: {
    label: '실행 중',
    className: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
  },
  unknown: {
    label: '상태 미확인',
    className: 'border-gray-700 bg-gray-900 text-gray-400',
  },
};

const healthOptions = {
  '': '모든 상태',
  ...Object.fromEntries(
    Object.entries(HEALTH).map(([key, status]) => [key, status.label]),
  ),
};
const groupOptions = {
  '': '모든 위치',
  ...Object.fromEntries(GROUPS.map((group) => [group.kind, group.label])),
};

function JobRow({ job }: { job: AutomationJob }) {
  const health = HEALTH[job.health];
  return (
    <li
      aria-label={job.name}
      className={`px-2 py-3 ${job.health === 'failed' ? 'bg-red-950/20' : ''}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 text-sm font-medium text-gray-100">
              {job.name}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs ${health.className}`}
            >
              {health.label}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-gray-400">{job.description}</p>
        </div>
        <span className="min-w-0 text-xs text-gray-300">{job.schedule}</span>
      </div>
      <p className="mt-1.5 text-xs text-gray-400">
        {job.lastRunAt
          ? `${job.kind === 'launchd' ? '마지막 출력' : '마지막 실행'} ${formatShortDateTime(job.lastRunAt)}`
          : job.kind === 'launchd'
            ? '출력 기록이 없습니다'
            : '아직 실행 기록이 없습니다'}
        {job.lastMessage && (
          <span className="text-gray-400"> · {job.lastMessage}</span>
        )}
      </p>
    </li>
  );
}

function TrimHistory({ runs }: { runs: StorageTrimRun[] }) {
  return (
    <section aria-labelledby="trim-history-title">
      <h2
        id="trim-history-title"
        className="border-b border-gray-800 pb-2 text-base font-semibold text-white"
      >
        공간 반환 기록
      </h2>
      {runs.length === 0 ? (
        <p className="py-5 text-center text-sm text-gray-400">
          조회된 반환 기록이 없습니다.
        </p>
      ) : (
        <ul className="divide-y divide-gray-800">
          {runs.map((run) => (
            <li
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-xs"
            >
              <span className="min-w-0 text-gray-300">
                {formatShortDateTime(run.startedAt)} ·{' '}
                {run.trigger === 'schedule'
                  ? '예약'
                  : `수동${run.actorEmail ? ' (' + run.actorEmail + ')' : ''}`}
              </span>
              <span
                className={
                  run.status === 'failed'
                    ? 'min-w-0 text-red-300'
                    : 'min-w-0 text-gray-400'
                }
              >
                {run.status === 'running'
                  ? '진행 중'
                  : run.message || (run.status === 'failed' ? '실패' : '완료')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AutomationsView() {
  const { data: overview, loading, failed, error, reload } = useAutomations();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [health, setHealth] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const jobs = overview?.jobs ?? [];
  const counts: Record<AutomationHealth, number> = {
    ok: 0,
    failed: 0,
    stopped: 0,
    running: 0,
    unknown: 0,
  };
  for (const job of jobs) counts[job.health] += 1;
  const search = query.trim().toLowerCase();
  const filtered = !!(search || kind || health);
  const visible = jobs.filter(
    (job) =>
      (!kind || kind === job.kind) &&
      (!health || health === job.health) &&
      (!search ||
        [job.name, job.description, job.schedule, job.lastMessage].some(
          (value) => value?.toLowerCase().includes(search),
        )),
  );

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-white sm:text-2xl">
          <CalendarClock
            size={22}
            aria-hidden="true"
            className="text-sky-400"
          />
          자동 작업
        </h1>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 text-sm text-gray-200 hover:text-white disabled:opacity-60 sm:order-3"
        >
          <RefreshCw
            size={15}
            aria-hidden="true"
            className={loading ? 'animate-spin' : ''}
          />
          새로고침
        </button>
        {overview && (
          <time
            dateTime={overview.generatedAt}
            className="w-full text-xs text-gray-400 sm:ml-auto sm:mr-2 sm:w-auto"
          >
            마지막 조회 {formatShortDateTime(overview.generatedAt)}
          </time>
        )}
      </div>

      {failed && (
        <div
          role="alert"
          className="border-l-2 border-red-400 bg-red-950/30 px-3 py-2 text-sm text-red-200"
        >
          {overview
            ? '갱신 실패. 이전 조회 결과입니다.'
            : '자동 작업을 불러오지 못했습니다.'}{' '}
          {error instanceof Error && error.message}
        </div>
      )}
      {loading && !overview && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-16 text-sm text-gray-400"
        >
          <Loader2 size={22} className="animate-spin" aria-hidden="true" /> 자동
          작업 조회 중
        </div>
      )}
      {overview && (
        <>
          {overview.warnings.length > 0 && (
            <section className="border-l-2 border-amber-400 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
              <h2 className="font-semibold">일부 작업을 읽지 못했습니다</h2>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {overview.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </section>
          )}
          <section aria-label="작업 목록">
            <p className="mb-3 flex flex-wrap gap-x-1.5 gap-y-1 text-sm tabular-nums text-gray-300">
              <span>
                전체 {jobs.length}개 · 정상 {counts.ok}개
              </span>
              {counts.failed > 0 && (
                <span className="text-red-300">· 실패 {counts.failed}개</span>
              )}
              {counts.stopped > 0 && <span>· 멈춤 {counts.stopped}개</span>}
              {counts.running > 0 && (
                <span className="text-sky-300">
                  · 실행 중 {counts.running}개
                </span>
              )}
              {counts.unknown > 0 && (
                <span className="text-amber-200">
                  · 미확인 {counts.unknown}개
                </span>
              )}
            </p>
            <MaintenanceFilters
              label="자동 작업 검색"
              placeholder="이름, 일정, 메시지 검색"
              searchRef={searchRef}
              query={query}
              onQueryChange={setQuery}
            >
              <MaintenanceSelect
                label="작업 상태"
                value={health}
                onChange={setHealth}
                options={healthOptions}
              />
              <MaintenanceSelect
                label="실행 위치"
                value={kind}
                onChange={setKind}
                options={groupOptions}
              />
            </MaintenanceFilters>
            {filtered && (
              <p role="status" className="mt-3 text-xs text-gray-400">
                검색 결과 {visible.length}개
              </p>
            )}
            {visible.length === 0 && (
              <div className="py-6 text-center text-sm text-gray-400">
                <p>
                  {jobs.length === 0
                    ? '조회된 자동 작업이 없습니다.'
                    : '조건에 맞는 작업이 없습니다.'}
                </p>
                {filtered && (
                  <button
                    type="button"
                    className="min-h-11 px-3 text-sky-300 hover:underline"
                    onClick={() => {
                      setHealth('');
                      setKind('');
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                  >
                    조건 초기화
                  </button>
                )}
              </div>
            )}
            {GROUPS.map((group) => {
              const items = visible.filter((job) => job.kind === group.kind);
              if (!items.length) return null;
              return (
                <section key={group.kind} className="mt-6">
                  <div className="flex items-baseline justify-between gap-2 border-b border-gray-800 pb-2">
                    <h2 className="text-base font-semibold text-white">
                      {group.title}
                    </h2>
                    <span className="shrink-0 text-xs tabular-nums text-gray-400">
                      {items.length}개
                    </span>
                  </div>
                  <ul className="divide-y divide-gray-800">
                    {items.map((job) => (
                      <JobRow key={job.key} job={job} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </section>
          <TrimHistory runs={overview.trimRuns} />
        </>
      )}
    </div>
  );
}
