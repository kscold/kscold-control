import { useState } from 'react';
import { ChevronsRight } from 'lucide-react';
import type { MetricPoint } from '../model/dashboard.types';

const SERIES = [
  { key: 'cpu', label: 'CPU', color: '#a78bfa' },
  { key: 'memory', label: '메모리', color: '#38bdf8' },
  { key: 'disk', label: '디스크', color: '#34d399' },
] as const;

function path(points: MetricPoint[], key: (typeof SERIES)[number]['key']) {
  let d = '';
  points.forEach((point, index) => {
    const value = point[key];
    if (value === null) return;
    const x = (index / (points.length - 1)) * 100;
    const y = 100 - Math.min(100, Math.max(0, value));
    // 수집하지 않은 구간을 직선으로 이으면 그 시간에도 정상처럼 보인다.
    d += `${index && points[index - 1][key] !== null ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)} `;
  });
  return d;
}

function time(at: string) {
  return new Date(at).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function MetricHistoryPlot({ points }: { points: MetricPoint[] }) {
  const [at, setAt] = useState<string | null>(null);
  const last = points.length - 1;
  const selected = points.findIndex((point) => point.at === at);
  const index = selected < 0 ? last : selected;
  const point = points[index];
  const values = SERIES.map((series) => {
    const value = point[series.key];
    return {
      ...series,
      value: value === null ? '미수집' : `${Math.round(value * 10) / 10}%`,
    };
  });
  const reading = values
    .map((item) => `${item.label} ${item.value}`)
    .join(', ');

  return (
    <>
      <dl className="grid grid-cols-3 gap-1">
        {values.map(({ key, label, color, value }) => (
          <div key={key}>
            <dt className="flex items-center gap-1.5 text-xs text-gray-300">
              <span className="h-0.5 w-3" style={{ backgroundColor: color }} />
              {label}
            </dt>
            <dd className="mt-1 font-semibold tabular-nums text-white">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {last > 0 && (
        <>
          <div className="relative mb-1 mt-4 h-32 rounded-sm px-2 focus-within:ring-2 focus-within:ring-sky-400">
            <svg
              className="h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {[0, 25, 50, 75, 100].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2="100"
                  y1={y}
                  y2={y}
                  stroke="#374151"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {SERIES.map((series) => (
                <path
                  key={series.key}
                  d={path(points, series.key)}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <line
                x1={(index / last) * 100}
                x2={(index / last) * 100}
                y1="0"
                y2="100"
                stroke="#e5e7eb"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <input
              type="range"
              min={0}
              max={last}
              step={1}
              value={index}
              aria-label="기록 시각"
              aria-valuetext={`${time(point.at)}, ${reading}`}
              className="absolute inset-0 m-0 h-full w-full cursor-crosshair appearance-none bg-transparent outline-none [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-gray-900 [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-gray-900"
              onChange={(event) => {
                const next = event.currentTarget.valueAsNumber;
                setAt(next === last ? null : points[next].at);
              }}
            />
          </div>
          <div className="flex justify-between gap-1 text-xs tabular-nums text-gray-400">
            <span>{time(points[0].at)}</span>
            <span>{time(points[last].at)}</span>
          </div>
        </>
      )}
      <div className="mt-1 flex min-h-11 items-center justify-between gap-2 text-xs text-gray-300">
        <time dateTime={point.at}>
          {index === last ? '최신' : '선택'} {time(point.at)}
        </time>
        {index !== last && (
          <button
            type="button"
            onClick={() => setAt(null)}
            title="최신 기록"
            aria-label="최신 기록"
            className="flex size-11 items-center justify-center rounded-lg text-sky-300 hover:bg-gray-800"
          >
            <ChevronsRight size={18} />
          </button>
        )}
      </div>
    </>
  );
}
