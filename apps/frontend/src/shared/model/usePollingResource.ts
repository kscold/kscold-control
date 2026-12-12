import { useCallback, useEffect, useRef, useState } from 'react';

export function usePollingResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  intervalMs: number | null,
  refreshVersion = 0,
) {
  const active = useRef<AbortController | null>(null);
  const [data, setData] = useState<T | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    setLoading(true);
    try {
      const next = await load(request.signal);
      if (request.signal.aborted) return;
      setData(next);
      setUpdatedAt(Date.now());
      setFailed(false);
    } catch {
      if (!request.signal.aborted) setFailed(true);
    } finally {
      if (!request.signal.aborted) {
        active.current = null;
        setLoading(false);
      }
    }
  }, [load]);

  useEffect(() => {
    // 느린 회선에서 자동 갱신이 진행 중인 조회를 계속 취소하지 않게 한다.
    const poll = () => {
      if (document.visibilityState === 'visible' && !active.current)
        void reload();
    };
    void reload();
    const timer =
      intervalMs === null ? undefined : window.setInterval(poll, intervalMs);
    if (intervalMs !== null)
      document.addEventListener('visibilitychange', poll);
    return () => {
      active.current?.abort();
      active.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [intervalMs, reload, refreshVersion]);

  return { data, loading, failed, updatedAt, reload };
}
