import { WrapText } from 'lucide-react';
import { SearchField } from '@/shared/ui/SearchField';
import type { LogLevelFilter } from '../model/logs.types';
import { LogToolButton } from './LogToolButton';

interface LogFilterBarProps {
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  level: LogLevelFilter;
  onLevelChange: (level: LogLevelFilter) => void;
  errors: number;
  warnings: number;
  wrap: boolean;
  onWrapChange: (wrap: boolean) => void;
}

/** 보는 방법만 바꾸는 조작: 검색 · 수준(전체/경고 이상/오류) · 줄바꿈 */
export function LogFilterBar({
  searchTerm,
  onSearchTermChange,
  level,
  onLevelChange,
  errors,
  warnings,
  wrap,
  onWrapChange,
}: LogFilterBarProps) {
  const levels: [LogLevelFilter, string, number | null][] = [
    ['all', '전체', null],
    ['warn', '경고 이상', errors + warnings],
    ['error', '오류', errors],
  ];
  return (
    <div className="grid shrink-0 grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_auto]">
      <SearchField
        label="로그 검색"
        placeholder="로그에서 찾기"
        value={searchTerm}
        onChange={onSearchTermChange}
      />
      <div className="flex min-w-0 items-center gap-2">
        <div
          role="group"
          aria-label="로그 수준"
          className="flex min-w-0 flex-1 gap-1 rounded-lg bg-gray-900 p-1 lg:flex-none"
        >
          {levels.map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              aria-pressed={level === value}
              onClick={() => onLevelChange(value)}
              className="flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm text-gray-300 hover:text-white aria-pressed:font-semibold aria-pressed:control-highlight lg:flex-none"
            >
              {label}
              {count !== null && (
                <span
                  className={`rounded px-1 text-xs tabular-nums ${
                    count
                      ? value === 'error'
                        ? 'bg-red-500/20 text-red-200'
                        : 'bg-amber-400/20 text-amber-100'
                      : 'text-gray-500'
                  }`}
                >
                  {count.toLocaleString()}
                </span>
              )}
            </button>
          ))}
        </div>
        <LogToolButton
          icon={WrapText}
          label="자동 줄바꿈"
          active={wrap}
          onClick={() => onWrapChange(!wrap)}
        />
      </div>
    </div>
  );
}
