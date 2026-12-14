import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuthStore } from '@/shared/model';
import { logsService } from '../api/logs.service';
import type {
  DockerLogFilter,
  DockerLogSince,
  LogLineCount,
  LogType,
} from '../model/logs.types';
import { useLogSources } from './useLogSources';
import { LIVE_SOURCE_ID } from '../lib/logs.constants';
import { stripAnsi } from '../lib/log-lines';

interface UseLogsOptions {
  selectedContainer: string;
  selectedContainerName: string;
  loadDockerContainers: () => Promise<void>;
  /** 처음 열 로그 종류. Docker 화면은 docker 로 열어 다른 로그를 먼저 읽지 않는다 */
  initialType?: LogType;
}

type StreamStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'error';

const DEFAULT_LINE_COUNT = 200;
const STREAM_CATCHUP_LINE_COUNT = 500;
const DOCKER_TAIL_STEPS: LogLineCount[] = [200, 500, 1000, 5000, 10000, 'all'];
const STREAM_RECONNECT_MAX_ATTEMPTS = 10;

function capStreamLines(lines: string[], lineCount: LogLineCount) {
  const maxLines =
    typeof lineCount === 'number' ? Math.max(lineCount, 1) : lines.length;
  return lines.slice(-maxLines);
}

function formatDateTimeLocal(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function toIsoOrNull(value: string) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function parseLogTimestamp(line: string) {
  const token = line.trim().split(/\s+/, 1)[0];
  const parsed = Date.parse(token);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function joinLogWindows(
  current: string[],
  incoming: string[],
  lineCount: LogLineCount,
) {
  if (!incoming.length) return current;
  // 같은 오류도 여러 번 발생할 수 있어 앞 구간의 끝과 다음 구간의 시작이 겹칠 때만 합친다.
  let overlap = Math.min(current.length, incoming.length);
  while (overlap > 0) {
    const start = current.length - overlap;
    let i = 0;
    while (i < overlap && current[start + i] === incoming[i]) i++;
    if (i === overlap) break;
    overlap--;
  }
  return capStreamLines(current.concat(incoming.slice(overlap)), lineCount);
}

export function useLogs({
  selectedContainer,
  selectedContainerName,
  loadDockerContainers,
  initialType = 'backend',
}: UseLogsOptions) {
  const [logType, setLogType] = useState<LogType>(initialType);
  const [logs, setLogs] = useState<string[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [lineCount, setLineCount] = useState<LogLineCount>(DEFAULT_LINE_COUNT);
  const [dockerTimestamps, setDockerTimestamps] = useState(true);
  const [dockerSince, selectSince] = useState<DockerLogSince>('none');
  const [dockerStartAt, setDockerStartAt] = useState('');
  const [dockerEndAt, setDockerEndAt] = useState('');
  const [dockerFilter, setDockerFilter] = useState<DockerLogFilter>('all');
  const {
    archiveSources,
    selectedSourceId,
    setSelectedSourceId,
    selectedArchiveSource,
    isArchiveLoading,
    archiveError,
    loadArchiveSources,
  } = useLogSources(logType === 'docker' ? selectedContainer : '');
  const [logError, setLogError] = useState<string | null>(null);
  const activeRead = useRef<AbortController | null>(null);
  const incomingDuringRead = useRef<string[]>([]);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('idle');
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamReconnectAttempt, setStreamReconnectAttempt] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  // 설치마다 이름이 달라 이름에 nginx 가 든 컨테이너를 nginx 로 본다
  const isNginxContainer = /nginx/i.test(selectedContainerName ?? '');
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSeenAtRef = useRef<string | null>(null);
  const isArchiveMode =
    logType === 'docker' && selectedSourceId !== LIVE_SOURCE_ID;

  const effectiveLineCount =
    logType !== 'docker' && (lineCount === 'all' || lineCount > 1000)
      ? DEFAULT_LINE_COUNT
      : lineCount;

  const dockerWindow = useMemo(() => {
    if (dockerSince === 'custom') {
      return {
        since: toIsoOrNull(dockerStartAt),
        until: toIsoOrNull(dockerEndAt),
      };
    }

    return {
      since: dockerSince === 'none' ? null : dockerSince,
      until: null,
    };
  }, [dockerEndAt, dockerSince, dockerStartAt]);

  const canUseLiveStream =
    logType === 'docker' &&
    lineCount !== 'all' &&
    Boolean(selectedContainer) &&
    selectedSourceId === LIVE_SOURCE_ID &&
    dockerSince !== 'custom' &&
    !dockerWindow.until;

  const rangeError =
    logType !== 'docker' || dockerSince !== 'custom'
      ? null
      : !dockerWindow.since || !dockerWindow.until
        ? '시작 시각과 끝 시각을 입력해 주세요.'
        : dockerWindow.since >= dockerWindow.until
          ? '끝 시각은 시작 시각보다 늦어야 합니다.'
          : null;

  const dockerQuery = useMemo(() => {
    if (logType !== 'docker' || !selectedContainer || rangeError) return null;
    const params = new URLSearchParams({
      containerId: selectedContainer,
      containerName: selectedContainerName,
      lines: String(effectiveLineCount),
      timestamps: String(dockerTimestamps),
    });
    if (dockerWindow.since) params.set('since', dockerWindow.since);
    if (dockerWindow.until) params.set('until', dockerWindow.until);
    if (dockerFilter !== 'all') params.set('filter', dockerFilter);
    return params.toString();
  }, [
    logType,
    selectedContainer,
    selectedContainerName,
    effectiveLineCount,
    dockerTimestamps,
    dockerWindow,
    dockerFilter,
    rangeError,
  ]);

  const loadLogs = useCallback(async () => {
    if (logType === 'docker' && !dockerQuery) return;
    activeRead.current?.abort();
    const request = new AbortController();
    activeRead.current = request;
    incomingDuringRead.current = [];
    setIsLoading(true);
    try {
      let lines: string[];
      if (logType === 'pm2') {
        const data = await logsService.getPm2Logs(
          effectiveLineCount,
          request.signal,
        );
        lines = [
          ...(data.out.length ? ['=== STDOUT ===', ...data.out] : []),
          ...(data.error.length ? ['=== STDERR ===', ...data.error] : []),
        ];
      } else if (logType === 'docker') {
        lines = await logsService.getDockerLogs(
          new URLSearchParams(dockerQuery ?? ''),
          selectedSourceId,
          request.signal,
        );
      } else {
        lines = await logsService.getLogs(
          logType,
          effectiveLineCount,
          request.signal,
        );
      }
      if (request.signal.aborted) return;
      setLogs(
        joinLogWindows(lines, incomingDuringRead.current, effectiveLineCount),
      );
      setLogError(null);
    } catch {
      if (!request.signal.aborted) setLogError('로그를 불러오지 못했습니다.');
    } finally {
      if (!request.signal.aborted) {
        activeRead.current = null;
        incomingDuringRead.current = [];
        setIsLoading(false);
      }
    }
  }, [logType, effectiveLineCount, dockerQuery, selectedSourceId]);

  useEffect(() => {
    if (logType === 'docker') void loadDockerContainers();
  }, [logType, loadDockerContainers]);

  useEffect(() => {
    setLogs([]);
    setLogError(null);
    setIsLoading(false);
    lastSeenAtRef.current = null;
    void loadLogs();
    return () => {
      activeRead.current?.abort();
      activeRead.current = null;
    };
  }, [loadLogs]);

  useEffect(() => {
    if (!autoRefresh || canUseLiveStream || logType === 'docker') return;
    const poll = () => {
      if (document.visibilityState === 'visible' && !activeRead.current)
        void loadLogs();
    };
    const interval = window.setInterval(poll, 3000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [autoRefresh, canUseLiveStream, logType, loadLogs]);

  useEffect(() => {
    if (!autoRefresh || !canUseLiveStream) {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      setStreamStatus('idle');
      setStreamError(null);
      setStreamReconnectAttempt(0);
      return;
    }

    const token = useAuthStore.getState().token;
    if (!token) {
      setStreamStatus('error');
      setStreamError('로그인 토큰이 없어 실시간 스트림을 열 수 없습니다.');
      return;
    }

    let source: EventSource | null = null;
    let disposed = false;
    const streamRequest = new AbortController();
    let reconnectAttempts = 0;

    const cleanupSource = () => {
      if (source) {
        source.close();
        source = null;
      }
    };

    const openStream = async (cursorSince?: string | null) => {
      if (disposed) {
        return;
      }

      if (cursorSince && dockerQuery) {
        const catchup = new URLSearchParams(dockerQuery);
        catchup.set('lines', String(STREAM_CATCHUP_LINE_COUNT));
        catchup.set('since', cursorSince);
        try {
          const incoming = await logsService.getDockerLogs(
            catchup,
            LIVE_SOURCE_ID,
            streamRequest.signal,
          );
          if (disposed) return;
          setLogs((current) => joinLogWindows(current, incoming, lineCount));
          if (activeRead.current) incomingDuringRead.current.push(...incoming);
        } catch {
          if (disposed) return;
          setLogError('재연결 중 일부 로그를 불러오지 못했습니다.');
        }
      }

      const params = new URLSearchParams({
        containerId: selectedContainer,
        containerName: selectedContainerName,
        timestamps: String(dockerTimestamps),
        token,
      });

      if (dockerWindow.since) {
        params.set('since', dockerWindow.since);
      }

      if (dockerFilter !== 'all') {
        params.set('filter', dockerFilter);
      }

      setStreamStatus(reconnectAttempts > 0 ? 'reconnecting' : 'connecting');
      setStreamError(null);
      source = new EventSource(logsService.createDockerStreamUrl(params));

      const handleReady = (event: Event) => {
        if (disposed || event.target !== source) return;
        reconnectAttempts = 0;
        setStreamReconnectAttempt(0);
        setStreamStatus('live');
        lastSeenAtRef.current = new Date().toISOString();
      };

      const handleLine = (event: Event) => {
        if (disposed || event.target !== source) return;
        if (
          !(event instanceof MessageEvent) ||
          typeof event.data !== 'string'
        ) {
          setLogError('실시간 로그 형식이 올바르지 않습니다.');
          return;
        }
        try {
          const payload: unknown = JSON.parse(event.data);
          if (
            !payload ||
            typeof payload !== 'object' ||
            !('line' in payload) ||
            typeof payload.line !== 'string'
          ) {
            setLogError('실시간 로그 형식이 올바르지 않습니다.');
            return;
          }
          const line = payload.line;
          if (!line) return;
          lastSeenAtRef.current =
            parseLogTimestamp(line) ?? new Date().toISOString();
          if (activeRead.current) incomingDuringRead.current.push(line);
          setLogs((current) => capStreamLines([...current, line], lineCount));
        } catch {
          setLogError('실시간 로그 형식이 올바르지 않습니다.');
        }
      };

      const scheduleReconnect = (event: Event) => {
        if (disposed || event.target !== source) {
          return;
        }

        if (reconnectTimerRef.current) {
          return;
        }

        cleanupSource();

        if (reconnectAttempts >= STREAM_RECONNECT_MAX_ATTEMPTS) {
          setStreamStatus('error');
          setStreamError('실시간 로그 스트림 재연결 한도를 넘었습니다.');
          return;
        }

        reconnectAttempts += 1;
        setStreamReconnectAttempt(reconnectAttempts);
        setStreamStatus('reconnecting');

        const delay = Math.min(2000 * reconnectAttempts, 10000);
        setStreamError(
          `${Math.ceil(delay / 1000)}초 후 실시간 스트림을 자동으로 다시 연결합니다.`,
        );

        const cursorSince =
          lastSeenAtRef.current ?? new Date(Date.now() - 30_000).toISOString();

        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          void openStream(cursorSince);
        }, delay);
      };

      source.addEventListener('ready', handleReady);
      source.addEventListener('line', handleLine);
      source.addEventListener('end', scheduleReconnect);
      source.addEventListener('error', scheduleReconnect);
    };

    void openStream(null);

    return () => {
      disposed = true;
      streamRequest.abort();
      cleanupSource();
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      setStreamStatus('idle');
    };
  }, [
    autoRefresh,
    canUseLiveStream,
    selectedContainer,
    selectedContainerName,
    lineCount,
    dockerTimestamps,
    dockerFilter,
    dockerWindow.since,
    dockerQuery,
  ]);

  useEffect(() => {
    if (lineCount !== effectiveLineCount) setLineCount(effectiveLineCount);
  }, [effectiveLineCount, lineCount]);

  useEffect(() => {
    if (
      logType === 'docker' &&
      (isArchiveMode || dockerSince === 'custom' || lineCount === 'all')
    ) {
      setAutoRefresh(false);
    }
  }, [isArchiveMode, dockerSince, logType, lineCount]);

  useEffect(() => {
    if (
      !isNginxContainer &&
      dockerFilter !== 'all' &&
      dockerFilter !== 'errors'
    ) {
      setDockerFilter('all');
    }
  }, [dockerFilter, isNginxContainer]);

  const setDockerSince = (range: DockerLogSince) => {
    selectSince(range);
    if (range === 'custom') {
      if (!dockerStartAt)
        setDockerStartAt(
          formatDateTimeLocal(new Date(Date.now() - 60 * 60 * 1000)),
        );
      if (!dockerEndAt) setDockerEndAt(formatDateTimeLocal(new Date()));
    }
  };

  // 터미널 색 코드(ESC[32m 등)는 화면에서 깨진 글자로 보이고 검색도 방해해 먼저 지운다
  const plainLogs = useMemo(() => logs.map(stripAnsi), [logs]);
  const filteredLogs = useMemo(() => {
    const needle = searchTerm.toLowerCase();
    return needle
      ? plainLogs.filter((line) => line.toLowerCase().includes(needle))
      : plainLogs;
  }, [plainLogs, searchTerm]);

  /** visible 을 주면 화면에서 거른 줄을 그대로 받는다 (검색·수준 고르기) */
  const downloadLogs = (visible?: { lines: string[]; filtered: boolean }) => {
    const lines = visible?.lines ?? (searchTerm ? filteredLogs : logs);
    const filtered = visible?.filtered ?? Boolean(searchTerm);
    if (!lines.length || logError || rangeError || isLoading) return;
    const metadata = [
      `# exportedAt: ${new Date().toISOString()}`,
      `# type: ${logType}`,
      logType === 'docker' ? `# containerId: ${selectedContainer}` : null,
      logType === 'docker' ? `# containerName: ${selectedContainerName}` : null,
      logType === 'docker'
        ? `# source: ${selectedSourceId === LIVE_SOURCE_ID ? 'live' : 'archive'}`
        : null,
      logType === 'docker' && selectedArchiveSource
        ? `# sourcePath: ${selectedArchiveSource.path}`
        : null,
      logType === 'docker' ? `# lineCount: ${effectiveLineCount}` : null,
      logType === 'docker' ? `# timestamps: ${dockerTimestamps}` : null,
      logType === 'docker' ? `# since: ${dockerWindow.since ?? 'none'}` : null,
      logType === 'docker' ? `# until: ${dockerWindow.until ?? 'none'}` : null,
      logType === 'docker' ? `# filter: ${dockerFilter}` : null,
      logType === 'docker' ? `# streamStatus: ${streamStatus}` : null,
      filtered ? '# filtered: true' : null,
      `# totalLines: ${lines.length}`,
    ]
      .filter(Boolean)
      .join('\n');

    const content = `${metadata}\n\n${lines.join('\n')}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const scope =
      logType === 'docker'
        ? selectedSourceId === LIVE_SOURCE_ID
          ? 'live'
          : selectedSourceId.replace(/[^a-zA-Z0-9_.-]/g, '_')
        : 'logs';
    a.download = `${logType}-${scope}-${new Date().toISOString()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadOlderLogs = () => {
    setLineCount((current) => {
      const currentIndex = DOCKER_TAIL_STEPS.findIndex(
        (step) => step === current,
      );
      if (currentIndex === -1) {
        return DOCKER_TAIL_STEPS[0];
      }

      return DOCKER_TAIL_STEPS[
        Math.min(currentIndex + 1, DOCKER_TAIL_STEPS.length - 1)
      ];
    });
  };

  const resetLogWindow = () => {
    setLineCount(DEFAULT_LINE_COUNT);
  };

  const canLoadOlderLogs = logType === 'docker' && lineCount !== 'all';

  return {
    logType,
    setLogType,
    logs,
    autoRefresh,
    setAutoRefresh,
    searchTerm,
    setSearchTerm,
    lineCount,
    setLineCount,
    dockerTimestamps,
    setDockerTimestamps,
    dockerSince,
    setDockerSince,
    dockerStartAt,
    setDockerStartAt,
    dockerEndAt,
    setDockerEndAt,
    dockerFilter,
    setDockerFilter,
    archiveSources,
    selectedSourceId,
    setSelectedSourceId,
    selectedArchiveSource,
    isArchiveMode,
    streamStatus,
    streamError,
    streamReconnectAttempt,
    isNginxContainer,
    isLoading,
    isArchiveLoading,
    logError,
    rangeError,
    archiveError,
    loadLogs,
    loadArchiveSources,
    downloadLogs,
    loadOlderLogs,
    resetLogWindow,
    effectiveLineCount,
    canLoadOlderLogs,
    filteredLogs,
    dockerWindow,
    canUseLiveStream,
  };
}

export { stripAnsi };
