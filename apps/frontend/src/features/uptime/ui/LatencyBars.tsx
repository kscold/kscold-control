import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ServiceMonitor } from '../model/uptime.types';

function result(point: ServiceMonitor['recent'][number]) {
  if (!point.ok) return '실패';
  return point.latencyMs === null ? '성공' : `${point.latencyMs}ms`;
}

export function LatencyBars({ recent }: { recent: ServiceMonitor['recent'] }) {
  const [expanded, setExpanded] = useState(false);
  const max = Math.max(1, ...recent.map((point) => point.latencyMs ?? 0));
  const failures = recent.filter((point) => !point.ok).length;
  return (
    <details
      className="group mt-3"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="block cursor-pointer list-none rounded focus-visible:outline-blue-400 [&::-webkit-details-marker]:hidden">
        <span className="flex h-6 items-end gap-0.5" aria-hidden="true">
          {recent.map((point) => (
            <span
              key={point.at}
              title={`${new Date(point.at).toLocaleTimeString('ko-KR')} ${result(point)}`}
              className={`flex-1 rounded-sm ${point.ok ? 'bg-emerald-500/70' : 'bg-red-400'}`}
              style={{
                height: point.ok
                  ? `${Math.max(12, ((point.latencyMs ?? 0) / max) * 100)}%`
                  : '100%',
              }}
            />
          ))}
        </span>
        <span className="mt-1.5 flex items-center gap-1 text-xs text-gray-400 group-open:text-gray-200">
          최근 검사 {recent.length}회 · 실패 {failures}회
          <ChevronDown size={16} className="ml-auto group-open:rotate-180" />
        </span>
      </summary>
      {expanded && (
        <ol
          aria-label="검사 기록"
          tabIndex={0}
          className="mt-2 max-h-48 divide-y divide-gray-800 overflow-y-auto text-xs tabular-nums text-gray-300"
        >
          {[...recent].reverse().map((point) => (
            <li key={point.at} className="flex justify-between gap-2 py-2">
              <time dateTime={point.at}>
                {new Date(point.at).toLocaleString('ko-KR', {
                  month: 'numeric',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </time>
              <span className={point.ok ? 'text-emerald-300' : 'text-red-300'}>
                {result(point)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
