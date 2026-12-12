import type { ReactNode } from 'react';

interface MetricCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  footer: ReactNode;
  progress?: { value: number; colorClassName: string };
}

export function MetricCard({
  icon,
  label,
  value,
  footer,
  progress,
}: MetricCardProps) {
  return (
    <div className="min-w-0 rounded-lg border border-gray-800 bg-gray-900 px-2 py-3 min-[390px]:px-3 sm:p-4">
      <div className="mb-1 flex items-center gap-1.5 text-xs text-gray-300 sm:gap-2 sm:text-sm">
        <span className="hidden min-[390px]:inline">{icon}</span>
        {label}
      </div>
      <p className="text-lg font-semibold tabular-nums text-white min-[390px]:text-xl sm:text-2xl">
        {value}
      </p>
      <div
        className="my-2 h-1.5 overflow-hidden rounded-full bg-gray-700"
        aria-hidden="true"
      >
        {progress && (
          <div
            className={`h-full rounded-full motion-safe:transition-[width] ${progress.colorClassName}`}
            style={{ width: `${Math.max(0, Math.min(progress.value, 100))}%` }}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-x-1 text-xs text-gray-400">
        {footer}
      </div>
    </div>
  );
}
