import { act, renderHook, waitFor } from '@testing-library/react';
import { usePollingResource } from './usePollingResource';

describe('usePollingResource', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('뒤늦게 도착한 이전 요청이 새로고침 결과를 덮지 않는다', async () => {
    let finish = (_value: number) => {};
    const initial = new Promise<number>((resolve) => {
      finish = resolve;
    });
    const load = vi.fn().mockReturnValueOnce(initial).mockResolvedValue(2);
    const { result } = renderHook(() => usePollingResource(load, 30_000));
    await act(async () => {
      await result.current.reload();
    });
    await act(async () => {
      finish(1);
      await initial;
    });
    expect(result.current.data).toBe(2);
    expect(result.current.loading).toBe(false);
  });

  it('백그라운드에서는 멈추고 다시 보이면 한 번 갱신한다', async () => {
    vi.useFakeTimers();
    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('visible');
    const load = vi.fn().mockResolvedValue(1);
    const { unmount } = renderHook(() => usePollingResource(load, 5_000));
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(load).toHaveBeenCalledTimes(2);
    visibility.mockReturnValue('hidden');
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(load).toHaveBeenCalledTimes(2);
    visibility.mockReturnValue('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(load).toHaveBeenCalledTimes(3);
    unmount();
    await vi.advanceTimersByTimeAsync(5_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('갱신 실패 시 이전 데이터와 마지막 성공 시각을 유지한다', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce(0)
      .mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => usePollingResource(load, 30_000));
    await waitFor(() => expect(result.current.data).toBe(0));
    const lastSuccess = result.current.updatedAt;
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current).toMatchObject({
      data: 0,
      updatedAt: lastSuccess,
      failed: true,
      error: new Error('offline'),
      loading: false,
    });
  });

  it('조회 주기를 바꿔도 실행 중인 요청을 취소하거나 곧바로 중복 조회하지 않는다', async () => {
    vi.useFakeTimers();
    const load = vi.fn(async (signal: AbortSignal) => signal);
    const { result, rerender } = renderHook(
      (period: number) => usePollingResource(load, period),
      { initialProps: 30_000 },
    );
    rerender(3_000);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.data?.aborted).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(load).toHaveBeenCalledTimes(2);
  });
});
