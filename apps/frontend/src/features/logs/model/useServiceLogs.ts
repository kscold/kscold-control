import { useCallback, useEffect, useRef, useState } from 'react';
import { describeServiceLogError, logsService } from '../api/logs.service';

export const SERVICE_LOG_LINE_COUNTS = [100, 200, 500, 1000, 2000, 5000];
const DEFAULT_LINE_COUNT = 200;
const AUTO_REFRESH_MS = 3000;

/** 고른 서비스 로그 하나를 읽고, 실시간을 켜면 화면이 보일 때만 3초마다 다시 읽는다 */
export function useServiceLogs(sourceId: string | null) {
  const [lineCount, setLineCount] = useState(DEFAULT_LINE_COUNT);
  const [logs, setLogs] = useState<string[]>([]);
  const [readError, setReadError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [readAt, setReadAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const active = useRef<AbortController | null>(null);

  const loadLogs = useCallback(
    async (quiet = false) => {
      if (!sourceId) return;
      active.current?.abort();
      const request = new AbortController();
      active.current = request;
      if (!quiet) setIsLoading(true);
      try {
        const result = await logsService.readServiceLog(
          sourceId,
          lineCount,
          request.signal,
        );
        if (request.signal.aborted) return;
        setLogs(result.logs);
        setReadError(result.error);
        setReadAt(result.readAt);
        setRequestError(null);
      } catch (error) {
        if (!request.signal.aborted)
          setRequestError(describeServiceLogError(error));
      } finally {
        if (!request.signal.aborted) {
          active.current = null;
          setIsLoading(false);
        }
      }
    },
    [sourceId, lineCount],
  );

  useEffect(() => {
    setLogs([]);
    setReadError(null);
    setRequestError(null);
    setReadAt(null);
    void loadLogs();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [loadLogs]);

  useEffect(() => {
    if (!autoRefresh || !sourceId) return;
    const poll = () => {
      if (document.visibilityState === 'visible' && !active.current)
        void loadLogs(true);
    };
    const interval = window.setInterval(poll, AUTO_REFRESH_MS);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [autoRefresh, sourceId, loadLogs]);

  return {
    logs,
    lineCount,
    setLineCount,
    readError,
    requestError,
    readAt,
    isLoading,
    autoRefresh,
    setAutoRefresh,
    loadLogs,
  };
}
