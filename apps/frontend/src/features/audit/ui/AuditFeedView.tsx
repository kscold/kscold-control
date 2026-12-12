import { useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Download,
  Loader2,
  RefreshCw,
  ScrollText,
} from 'lucide-react';
import { groupFeedByDay } from '../lib/audit-feed-format';
import { MAX_GROUPS, useAuditFeed } from '../model/useAuditFeed';
import type {
  AuditFeedItem,
  AuditFeedView as FeedView,
} from '../model/audit.types';
import { AuditEventSheet } from './AuditEventSheet';
import { AuditExportDialog } from './AuditExportDialog';
import { AuditFeedFilters } from './AuditFeedFilters';
import { AuditFeedRow } from './AuditFeedRow';

const EMPTY_MESSAGE: Record<FeedView, string> = {
  attention: '이 기간에 확인할 일이 없습니다.',
  human: '이 기간에 사람이 한 일이 없습니다.',
  system: '이 기간에 자동으로 처리된 일이 없습니다.',
  all: '이 기간에 남은 기록이 없습니다.',
};

const tool =
  'flex size-11 shrink-0 items-center justify-center rounded-lg border border-gray-700 bg-gray-900 text-gray-300 hover:text-white disabled:opacity-40';

export function AuditFeedView() {
  const panelId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const state = useAuditFeed();
  const { feed, view, loading, error } = state;
  const [selected, setSelected] = useState<AuditFeedItem | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const now = useMemo(() => new Date(), [feed]);
  const days = useMemo(
    () => groupFeedByDay(feed?.items ?? [], now),
    [feed, now],
  );
  const attentionCount = feed?.counts.attention ?? 0;
  return (
    <div ref={viewport} className="h-full overflow-y-auto bg-gray-950">
      <div className="mx-auto w-full max-w-5xl space-y-3 p-3 sm:space-y-4 sm:px-6 sm:py-6">
        <header className="flex items-center gap-2">
          <h1 className="mr-auto flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
            <ScrollText size={21} className="shrink-0 text-emerald-400" />
            운영 기록
          </h1>
          <button
            className={tool}
            aria-label="새로고침"
            title="새로고침"
            type="button"
            onClick={state.reload}
            disabled={loading || state.invalidDay}
          >
            <RefreshCw
              size={17}
              className={loading ? 'motion-safe:animate-spin' : ''}
            />
          </button>
          <button
            className={tool}
            aria-label="내보내기"
            title="내보내기"
            type="button"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setExportOpen(true);
            }}
            disabled={!state.canExport}
          >
            <Download size={17} />
          </button>
        </header>

        <AuditFeedFilters state={state} panelId={panelId} />

        {attentionCount > 0 && view !== 'attention' && !error && (
          <button
            type="button"
            className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-sm font-medium text-amber-200 hover:bg-amber-500/15"
            onClick={() => {
              state.setView('attention');
              document
                .getElementById(`${panelId}-attention`)
                ?.focus({ preventScroll: true });
            }}
          >
            <AlertTriangle size={16} />
            <span className="mr-auto">
              확인할 일 {attentionCount.toLocaleString()}건
            </span>
            <ChevronRight size={16} />
          </button>
        )}

        <div
          role="tabpanel"
          id={panelId}
          aria-labelledby={`${panelId}-${view}`}
          aria-busy={loading}
        >
          {state.invalidDay && (
            <p role="alert" className="text-sm text-amber-200">
              조회할 날짜를 선택해 주세요.
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
            >
              <p>
                {error}
                {feed && ' 이전에 받은 기록입니다.'}
              </p>
              <button
                type="button"
                className="min-h-11 shrink-0 px-2 font-medium underline underline-offset-4"
                onClick={state.retry}
              >
                다시 시도
              </button>
            </div>
          )}
          {!feed && loading && (
            <div
              className="flex justify-center py-12"
              role="status"
              aria-label="기록 조회 중"
            >
              <Loader2
                size={24}
                className="motion-safe:animate-spin text-gray-400"
              />
            </div>
          )}
          {feed && !days.length && !error && !loading && (
            <p className="py-12 text-center text-sm text-gray-400 [overflow-wrap:anywhere]">
              {state.search
                ? `“${state.search}”에 맞는 기록이 없습니다.`
                : EMPTY_MESSAGE[view]}
            </p>
          )}
          <div className="space-y-4">
            {days.map((day) => (
              <section key={day.heading}>
                <h2 className="mb-1.5 px-1 text-[13px] font-semibold text-gray-400">
                  {day.heading}
                </h2>
                <ul className="divide-y divide-gray-800 rounded-lg border border-gray-800 bg-gray-900">
                  {day.items.map((item) => (
                    <AuditFeedRow
                      key={item.event.id}
                      item={item}
                      now={now}
                      onOpen={setSelected}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {state.reachedLimit ? (
              <p role="status" className="text-center text-sm text-gray-400">
                최근 {MAX_GROUPS}묶음까지 표시했습니다. 날짜나 분류를 좁혀 이전
                기록을 확인하세요.
              </p>
            ) : (
              feed?.hasMore &&
              !error && (
                <button
                  type="button"
                  onClick={state.loadMore}
                  disabled={loading}
                  className="w-full rounded-lg border border-gray-700 bg-gray-900 py-3 text-sm text-gray-300 hover:text-white disabled:opacity-50"
                >
                  {loading ? '불러오는 중…' : '더 보기'}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      <AuditEventSheet
        item={selected}
        onClose={() => setSelected(null)}
        onSearch={(term) => {
          state.setSearchInput(term);
          if (viewport.current) viewport.current.scrollTop = 0;
        }}
      />
      {exportOpen && (
        <AuditExportDialog state={state} onClose={() => setExportOpen(false)} />
      )}
    </div>
  );
}
