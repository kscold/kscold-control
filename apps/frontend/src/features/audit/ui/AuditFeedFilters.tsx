import { useRef, type KeyboardEvent } from 'react';
import { RotateCcw, Search, X } from 'lucide-react';
import {
  AUDIT_DOMAIN_LABEL,
  AUDIT_PERIOD_LABEL,
} from '../lib/audit-feed-format';
import type { AuditDomain, AuditFeedView } from '../model/audit.types';
import type { useAuditFeed } from '../model/useAuditFeed';

type State = ReturnType<typeof useAuditFeed>;

const views: { value: AuditFeedView; label: string; short?: string }[] = [
  { value: 'human', label: '사람이 한 일', short: '사람' },
  { value: 'attention', label: '확인할 일' },
  { value: 'system', label: '자동' },
  { value: 'all', label: '전체' },
];
const periods: Record<State['period'], string> = {
  ...AUDIT_PERIOD_LABEL,
  date: '날짜 선택',
};
const domains: Record<AuditDomain, string> = {
  all: '모든 분류',
  ...AUDIT_DOMAIN_LABEL,
};
const input =
  'h-11 w-full min-w-0 rounded-lg border border-gray-700 bg-gray-900 px-2 text-base text-gray-100 focus-visible:outline-emerald-400 sm:text-sm';
const iconButton =
  'flex size-11 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white disabled:opacity-40';

export function AuditFeedFilters({
  state,
  panelId,
}: {
  state: State;
  panelId: string;
}) {
  const search = useRef<HTMLInputElement>(null);
  const changeTab = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % views.length;
        break;
      case 'ArrowLeft':
        next = (index + views.length - 1) % views.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = views.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const view = views[next].value;
    document.getElementById(`${panelId}-${view}`)?.focus();
    if (view !== state.view) state.setView(view);
  };

  return (
    <>
      <div
        role="tablist"
        aria-label="기록 보기"
        className="grid grid-cols-4 gap-1 rounded-lg bg-gray-900 p-1"
      >
        {views.map(({ value, label, short }, i) => {
          const active = state.view === value;
          const count = state.feed?.counts[value]?.toLocaleString();
          return (
            <button
              key={value}
              type="button"
              role="tab"
              id={`${panelId}-${value}`}
              aria-selected={active}
              aria-label={count ? `${label} ${count}` : label}
              aria-controls={panelId}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                if (!active) state.setView(value);
              }}
              onKeyDown={(event) => changeTab(event, i)}
              className="flex min-h-12 min-w-0 flex-col items-center justify-center rounded-md py-1 text-[13px] text-gray-300 hover:text-white aria-selected:bg-gray-700 aria-selected:font-semibold aria-selected:text-white sm:flex-row sm:gap-2 sm:text-sm"
            >
              {short ? (
                <>
                  <span className="sm:hidden">{short}</span>
                  <span className="hidden sm:block">{label}</span>
                </>
              ) : (
                label
              )}
              <span className="max-w-full truncate text-xs tabular-nums text-gray-300">
                {count ?? '…'}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_8.5rem_auto]">
        <div className="relative col-span-full min-w-0 sm:col-span-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-3.5 text-gray-400"
          />
          <input
            ref={search}
            type="search"
            value={state.searchInput}
            aria-label="기록 검색"
            placeholder="이름, 대상, 내용 검색"
            onChange={(event) => state.setSearchInput(event.target.value)}
            className={`${input} pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden`}
          />
          {state.searchInput && (
            <button
              type="button"
              className={`absolute top-0 right-0 ${iconButton}`}
              aria-label="검색어 지우기"
              title="검색어 지우기"
              onClick={() => {
                state.setSearchInput('');
                search.current?.focus();
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <select
          aria-label="조회 기간"
          className={input}
          value={state.period}
          onChange={(event) => {
            const value = event.target.value;
            if (isOption(periods, value)) state.setPeriod(value);
          }}
        >
          {Object.entries(periods).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="기록 분류"
          className={input}
          value={state.domain}
          onChange={(event) => {
            const value = event.target.value;
            if (isOption(domains, value)) state.setDomain(value);
          }}
        >
          {Object.entries(domains).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="조회 조건 초기화"
          aria-label="조회 조건 초기화"
          className={iconButton}
          disabled={!state.hasFilters}
          onClick={state.reset}
        >
          <RotateCcw size={17} />
        </button>
        {state.period === 'date' && (
          <label className="col-span-full flex min-w-0 items-center gap-3 text-sm text-gray-300">
            <span className="shrink-0">조회 날짜</span>
            <input
              type="date"
              className={`${input} sm:max-w-52`}
              value={state.day}
              aria-invalid={state.invalidDay}
              onChange={(event) => state.setDay(event.target.value)}
            />
          </label>
        )}
      </div>
    </>
  );
}

function isOption<T extends string>(
  options: Record<T, string>,
  value: string,
): value is T {
  return Object.prototype.hasOwnProperty.call(options, value);
}
