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
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);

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
      setFailure(null);
    } catch (error) {
      if (!request.signal.aborted) setFailure({ error });
    } finally {
      if (!request.signal.aborted) {
        active.current = null;
        setLoading(false);
      }
    }
  }, [load]);

  useEffect(() => {
    void reload();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [reload, refreshVersion]);

  useEffect(() => {
    if (intervalMs === null) return;
    // 느린 회선에서 자동 갱신이 진행 중인 조회를 계속 취소하지 않게 한다.
    const poll = () => {
      if (document.visibilityState === 'visible' && !active.current)
        void reload();
    };
    const timer = window.setInterval(poll, intervalMs);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [intervalMs, reload]);

  return {
    data,
    loading,
    failed: failure !== null,
    error: failure?.error,
    updatedAt,
    reload,
  };
}
