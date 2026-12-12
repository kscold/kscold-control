import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Search, WrapText } from 'lucide-react';
import type { useLogs } from '../model/useLogs';
import { LogToolButton } from './LogToolButton';
import { logInput } from './logs.styles';

function tone(line: string) {
  if (/error/i.test(line)) return 'text-red-300';
  if (/warn/i.test(line)) return 'text-amber-300';
  if (line.startsWith('===')) return 'font-semibold text-cyan-300';
  return 'text-gray-200';
}

function highlight(line: string, term: string) {
  if (!term) return line;
  const index = line.toLowerCase().indexOf(term);
  if (index < 0) return line;
  return (
    <>
      {line.slice(0, index)}
      <mark className="bg-amber-200 text-gray-950">
        {line.slice(index, index + term.length)}
      </mark>
      {line.slice(index + term.length)}
    </>
  );
}

export function LogOutput({
  model,
  empty,
}: {
  model: ReturnType<typeof useLogs>;
  empty: string;
}) {
  const {
    logs,
    filteredLogs,
    searchTerm,
    setSearchTerm,
    autoRefresh,
    isLoading,
    logError,
  } = model;
  const [wrap, setWrap] = useState(true);
  const viewport = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  const toBottom = () => {
    const el = viewport.current;
    if (el) el.scrollTop = el.scrollHeight;
    pinned.current = true;
  };
  useEffect(() => {
    if (!logs.length) pinned.current = true;
    if (autoRefresh && pinned.current) toBottom();
  }, [logs, autoRefresh]);

  const needle = searchTerm.toLowerCase();
  const message = isLoading
    ? '불러오는 중…'
    : logError
      ? ''
      : logs.length && searchTerm
        ? '검색 결과가 없습니다.'
        : empty;
  return (
    <>
      <div className="flex min-w-0 shrink-0 gap-2">
        <label className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3 top-3.5 text-gray-400" />
          <input
            type="search"
            value={searchTerm}
            aria-label="로그 검색"
            placeholder="로그 검색"
            className={`${logInput} pl-9`}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </label>
        <LogToolButton
          icon={WrapText}
          label="자동 줄바꿈"
          active={wrap}
          onClick={() => setWrap(!wrap)}
        />
        <LogToolButton
          icon={ArrowDownToLine}
          label="맨 아래로"
          onClick={toBottom}
          disabled={!filteredLogs.length}
        />
      </div>
      {logError && (
        <p
          role="alert"
          className="shrink-0 rounded-lg bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
        >
          {logError}
          {logs.length > 0 && ' 이전에 받은 로그가 포함되어 있습니다.'}
        </p>
      )}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-gray-400">
        <span className="tabular-nums">
          {searchTerm
            ? `검색 ${filteredLogs.length} / ${logs.length}줄`
            : `${logs.length}줄`}
        </span>
        {isLoading ? (
          <span>조회 중</span>
        ) : model.isArchiveMode ? (
          <span>보관 기록</span>
        ) : (
          autoRefresh && (
            <span>
              {model.logType === 'docker'
                ? {
                    idle: '대기 중',
                    connecting: '연결 중',
                    live: '실시간',
                    reconnecting: `재연결 중 · ${model.streamReconnectAttempt}회`,
                    error: '연결 실패',
                  }[model.streamStatus]
                : '자동 갱신 중'}
            </span>
          )
        )}
      </div>
      {model.streamError && (
        <p role="alert" className="shrink-0 text-sm text-amber-300">
          {model.streamError}
        </p>
      )}
      <div
        role="region"
        aria-label="로그 본문"
        tabIndex={0}
        ref={viewport}
        onScroll={(event) => {
          const el = event.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
        }}
        className="min-h-40 min-w-0 flex-1 overflow-auto rounded-lg border border-gray-800 bg-black/50 p-3 font-mono text-xs leading-5 focus-visible:outline-blue-400 sm:text-sm sm:leading-6"
      >
        {filteredLogs.length ? (
          <div
            className={
              wrap
                ? 'whitespace-pre-wrap [overflow-wrap:anywhere]'
                : 'w-max whitespace-pre'
            }
          >
            {filteredLogs.map((line, i) => (
              <div key={i} className={`min-h-5 ${tone(line)}`}>
                {highlight(line, needle)}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-400">{message}</p>
        )}
      </div>
    </>
  );
}
