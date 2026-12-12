import { act, renderHook, waitFor } from '@testing-library/react';
import { auditService } from '../api/audit.service';
import { useAuditFeed } from './useAuditFeed';

const feed = {
  items: [],
  counts: { human: 301, attention: 0, system: 0, all: 301 },
  hasMore: true,
};

describe('운영 기록 조회 조건', () => {
  afterEach(() => vi.restoreAllMocks());

  it('300묶음까지만 조회한 뒤 조건을 바꾸면 60묶음부터 다시 불러온다', async () => {
    const get = vi.spyOn(auditService, 'getFeed').mockResolvedValue(feed);
    const { result } = renderHook(() => useAuditFeed());
    await waitFor(() => expect(result.current.feed).toEqual(feed));
    for (const limit of [120, 180, 240, 300]) {
      act(() => result.current.loadMore());
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(get.mock.lastCall?.[0].limit).toBe(limit);
    }
    expect(result.current.reachedLimit).toBe(true);
    act(() => result.current.loadMore());
    act(() => result.current.setView('system'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(get.mock.calls.map(([params]) => params.limit)).toEqual([
      60, 120, 180, 240, 300, 60,
    ]);
    expect(result.current.reachedLimit).toBe(false);
  });

  it('같은 조건을 갱신하다가 실패할 때만 기존 결과를 유지한다', async () => {
    vi.spyOn(auditService, 'getFeed')
      .mockResolvedValueOnce(feed)
      .mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useAuditFeed());
    await waitFor(() => expect(result.current.feed).toEqual(feed));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.feed).toEqual(feed);
    act(() => result.current.setView('system'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.feed).toBeNull();
    expect(result.current.error).toBeTruthy();
  });

  it('직접 고른 날의 현지 자정부터 마지막 밀리초까지 조회하고 날짜를 비우면 요청하지 않는다', async () => {
    const get = vi.spyOn(auditService, 'getFeed').mockResolvedValue(feed);
    const { result } = renderHook(() => useAuditFeed());
    await waitFor(() => expect(result.current.feed).toEqual(feed));
    act(() => {
      result.current.setPeriod('date');
      result.current.setDay('2025-06-01');
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const range = {
      from: new Date(2025, 5, 1).toISOString(),
      to: new Date(2025, 5, 1, 23, 59, 59, 999).toISOString(),
    };
    expect(get.mock.lastCall?.[0]).toMatchObject(range);
    expect(result.current.exportFilters).toMatchObject(range);
    act(() => result.current.setDay(''));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.feed).toBeNull();
    expect(get).toHaveBeenCalledTimes(2);
  });
});
