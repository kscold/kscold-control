import { RotateCcw, Search } from 'lucide-react';
import {
  states,
  type Ownership,
  type StateFilter,
} from '../lib/container-list';

interface Props {
  ownership: Ownership;
  status: StateFilter;
  query: string;
  counts: Record<Ownership, number>;
  onOwnership: (value: Ownership) => void;
  onStatus: (value: StateFilter) => void;
  onSearch: (value: string) => void;
  onReset: () => void;
}
const groups: [Ownership, string][] = [
  ['all', '전체'],
  ['managed', '관리 중'],
  ['external', '외부'],
];
const field =
  'h-11 min-w-0 w-full rounded-lg border border-gray-700 bg-gray-900 text-base text-gray-100 focus-visible:outline-blue-400 sm:text-sm';

export function DockerContainerFilters({
  ownership,
  status,
  query,
  counts,
  onOwnership,
  onStatus,
  onSearch,
  onReset,
}: Props) {
  return (
    <div className="mb-4 flex shrink-0 flex-col gap-2 lg:flex-row">
      <div
        role="group"
        aria-label="관리 구분"
        className="grid grid-cols-3 gap-0.5 rounded-lg bg-gray-900 p-1 lg:w-[19rem]"
      >
        {groups.map(([key, name]) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === ownership}
            onClick={() => onOwnership(key)}
            className="flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-md text-sm text-gray-300 hover:text-white aria-pressed:bg-blue-600 aria-pressed:text-white"
          >
            <span className="shrink-0">{name}</span>
            <span className="truncate text-xs tabular-nums">
              {counts[key].toLocaleString()}
            </span>
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-3.5 text-gray-400"
          />
          <input
            type="search"
            value={query}
            aria-label="컨테이너 검색"
            placeholder="검색"
            title="이름, 이미지, 스택, 포트 검색"
            className={`${field} pl-9 pr-2`}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
        <select
          aria-label="실행 상태"
          value={status}
          className={`${field} max-w-[7.5rem] px-2 sm:max-w-32`}
          onChange={(event) => {
            const next = states.find(([key]) => key === event.target.value);
            if (next) onStatus(next[0]);
          }}
        >
          {states.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="조회 조건 초기화"
          aria-label="조회 조건 초기화"
          disabled={ownership === 'all' && status === 'all' && !query}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-gray-300 hover:bg-gray-800 disabled:opacity-40"
          onClick={onReset}
        >
          <RotateCcw size={17} />
        </button>
      </div>
    </div>
  );
}
