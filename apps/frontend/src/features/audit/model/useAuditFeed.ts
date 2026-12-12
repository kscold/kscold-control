import { useCallback, useEffect, useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { auditService } from '../api/audit.service';
import { periodStart } from '../lib/audit-feed-format';
import type {
  AuditDomain,
  AuditFeedPeriod,
  AuditFeedView,
} from './audit.types';

const PAGE_SIZE = 60;
// 서버의 GetAuditFeedUseCase는 반복 기록을 묶은 뒤 최대 300묶음까지만 반환한다.
export const MAX_GROUPS = 300;

interface Filters {
  view: AuditFeedView;
  period: AuditFeedPeriod | 'date';
  day: string;
  domain: AuditDomain;
  search: string;
}

function initialFilters(): Filters {
  const now = new Date();
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  return { view: 'human', period: 'week', day, domain: 'all', search: '' };
}

function timeRange({ period, day }: Filters, anchor: Date) {
  if (period !== 'date')
    return { from: periodStart(period, anchor), to: anchor.toISOString() };
  const start = new Date(day + 'T00:00:00');
  if (Number.isNaN(start.getTime())) return null;
  // 일광 절약 시간 전환일에는 현지 하루가 24시간이 아닐 수 있다.
  const end = new Date(start);
  end.setHours(23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function useAuditFeed() {
  const [filters, setFilters] = useState(initialFilters);
  const [searchInput, setSearchInput] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [anchor, setAnchor] = useState(() => new Date());
  const pendingSearch = searchInput.trim() !== filters.search;

  const change = useCallback((next: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setLimit(PAGE_SIZE);
    setAnchor(new Date());
  }, []);

  useEffect(() => {
    if (!pendingSearch) return;
    const timer = window.setTimeout(
      () => change({ search: searchInput.trim() }),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchInput, pendingSearch, change]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const range = timeRange(filters, anchor);
      if (!range) return null;
      const query = {
        ...range,
        domain: filters.domain === 'all' ? undefined : filters.domain,
        search: filters.search,
      };
      const feed = await auditService.getFeed({
        ...query,
        view: filters.view,
        limit,
        signal,
      });
      return { filters, feed, query, limit };
    },
    [anchor, filters, limit],
  );
  const request = usePollingResource(load, null);

  // 같은 조건의 새로고침이 실패했을 때만 이전 결과를 유지한다.
  const current = request.data?.filters === filters ? request.data : null;
  const feed = current?.feed ?? null;
  const invalidDay = filters.period === 'date' && !timeRange(filters, anchor);
  const loading = request.loading || pendingSearch;
  const error =
    !loading && !invalidDay && request.failed
      ? '기록을 불러오지 못했습니다.'
      : null;
  const reachedLimit = Boolean(feed?.hasMore && current?.limit === MAX_GROUPS);

  return {
    ...filters,
    setView: (view: Filters['view']) => change({ view }),
    setPeriod: (period: Filters['period']) => change({ period }),
    setDay: (day: string) => change({ day }),
    setDomain: (domain: Filters['domain']) => change({ domain }),
    setSearchInput,
    searchInput,
    reset: () => {
      setSearchInput('');
      change(initialFilters());
    },
    hasFilters:
      filters.domain !== 'all' ||
      filters.period !== 'week' ||
      filters.view !== 'human' ||
      Boolean(searchInput || filters.search),
    feed,
    loading,
    error,
    invalidDay,
    reachedLimit,
    reload: () => setAnchor(new Date()),
    retry: request.reload,
    loadMore: () => {
      if (!loading && current?.feed.hasMore && !reachedLimit)
        setLimit(current.limit + PAGE_SIZE);
    },
    exportFilters: current?.query,
    canExport: !loading && !error && Boolean(feed?.counts.all),
  };
}
