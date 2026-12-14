import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, Loader2 } from 'lucide-react';
import { splitHighlights, type LogLineSummary } from '../lib/log-lines';
import type { LogLevel } from '../model/logs.types';

const ROW_TONE: Record<LogLevel, string> = {
  error: 'border-red-500 bg-red-500/10 text-red-100',
  warn: 'border-amber-400 bg-amber-400/[0.06] text-amber-100',
  info: 'border-transparent text-gray-200',
};
const PIN_THRESHOLD_PX = 24;

interface LogViewportProps {
  view: LogLineSummary;
  totalLines: number;
  searchTerm: string;
  wrap: boolean;
  /** 실시간일 때 맨 아래를 보고 있으면 새 줄을 따라 내려간다 */
  follow: boolean;
  isLoading: boolean;
  /** 받은 줄이 하나도 없을 때 보일 말 */
  emptyMessage: string;
  /** 읽기 실패 이유. 받은 줄이 없을 때만 본문 자리에 크게 보인다 */
  error?: string | null;
}

export function LogViewport({
  view,
  totalLines,
  searchTerm,
  wrap,
  follow,
  isLoading,
  emptyMessage,
  error,
}: LogViewportProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const lines = view.lines;

  const scrollToBottom = () => {
    const element = viewport.current;
    if (element) element.scrollTop = element.scrollHeight;
    pinned.current = true;
    setAtBottom(true);
  };

  // 새 줄을 받으면, 맨 아래를 보고 있던 경우에만 최신 줄까지 따라 내려간다
  useLayoutEffect(() => {
    if (!lines.length) {
      pinned.current = true;
      setAtBottom(true);
      return;
    }
    if (pinned.current) scrollToBottom();
  }, [lines]);

  // 실시간을 켜면 바로 최신 줄로 내려간다
  useEffect(() => {
    if (follow) scrollToBottom();
  }, [follow]);

  let placeholder: JSX.Element | null = null;
  if (!lines.length) {
    if (isLoading) {
      placeholder = (
        <p className="flex items-center gap-2 text-gray-400">
          <Loader2 size={16} className="motion-safe:animate-spin" />
          로그를 불러오는 중…
        </p>
      );
    } else if (error) {
      placeholder = (
        <div
          role="alert"
          className="flex max-w-md items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 font-sans text-sm text-amber-100"
        >
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <span>{error}</span>
        </div>
      );
    } else {
      placeholder = (
        <p className="font-sans text-sm text-gray-400">
          {totalLines ? '조건에 맞는 줄이 없습니다.' : emptyMessage}
        </p>
      );
    }
  }

  return (
    <div className="relative flex min-h-72 min-w-0 flex-1 flex-col">
      <div
        role="region"
        aria-label="로그 본문"
        aria-busy={isLoading}
        tabIndex={0}
        ref={viewport}
        onScroll={(event) => {
          const element = event.currentTarget;
          const bottom =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            PIN_THRESHOLD_PX;
          pinned.current = bottom;
          if (bottom !== atBottom) setAtBottom(bottom);
        }}
        className="min-h-0 flex-1 overflow-auto rounded-xl border border-gray-800 bg-black/60 font-mono text-xs leading-5 focus-visible:outline-amber-400 sm:text-[13px] sm:leading-6"
      >
        {placeholder ? (
          <div className="flex h-full min-h-40 items-center justify-center p-6 text-center">
            {placeholder}
          </div>
        ) : (
          <div className={`py-2 ${wrap ? '' : 'w-max min-w-full'}`}>
            {lines.map((line) => (
              <div
                key={line.number}
                className={`flex border-l-2 pr-3 hover:bg-white/[0.04] ${ROW_TONE[line.level]}`}
              >
                <span
                  aria-hidden="true"
                  className="w-12 shrink-0 select-none pr-3 text-right tabular-nums text-gray-600 sm:w-14"
                >
                  {line.number}
                </span>
                <span
                  className={
                    wrap
                      ? 'min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]'
                      : 'whitespace-pre'
                  }
                >
                  {splitHighlights(line.text, searchTerm).map((part, index) =>
                    part.match ? (
                      <mark
                        key={index}
                        className="rounded-sm bg-amber-300 px-0.5 text-gray-950"
                      >
                        {part.text}
                      </mark>
                    ) : (
                      part.text
                    ),
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      {!atBottom && lines.length > 0 && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-4 left-1/2 flex min-h-10 -translate-x-1/2 items-center gap-1.5 rounded-full px-4 text-sm font-medium shadow-lg shadow-black/40 control-highlight"
        >
          <ArrowDown size={16} aria-hidden="true" />
          최신 로그로
        </button>
      )}
    </div>
  );
}
