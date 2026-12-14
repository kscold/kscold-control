import { SelectField } from '@/shared/ui/FormControls';
import { useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { SearchField } from '@/shared/ui/SearchField';

interface NginxResourceListProps<Item> {
  label: '사이트' | '인증서';
  listLabel: string;
  resource: { data: Item[] | null; loading: boolean; failed: boolean };
  onReload: () => void;
  refreshing?: boolean;
  actions: ReactNode;
  summary?: ReactNode;
  placeholder: string;
  searchFields: (item: Item) => (string | undefined)[];
  states: Record<string, string>;
  stateOf: (item: Item) => string;
  children: (item: Item) => ReactNode;
}

export function NginxResourceList<Item>({
  label,
  listLabel,
  resource,
  onReload,
  refreshing = resource.loading,
  actions,
  summary,
  placeholder,
  searchFields,
  states,
  stateOf,
  children,
}: NginxResourceListProps<Item>) {
  const { data, failed, loading } = resource;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const input = useRef<HTMLInputElement>(null);
  const query = search.trim().toLowerCase();
  const matches = (data ?? []).filter(
    (item) =>
      (filter === 'all' || filter === stateOf(item)) &&
      searchFields(item).some((value) => value?.toLowerCase().includes(query)),
  );

  function reset() {
    setSearch('');
    setFilter('all');
    input.current?.focus();
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-base font-semibold text-white">
          {label}{' '}
          {data && !failed && (
            <span className="text-sm font-normal tabular-nums text-gray-400">
              {matches.length} / {data.length}
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={onReload}
          disabled={refreshing}
          aria-label={`${label} 새로고침`}
          title={`${label} 새로고침`}
          className="grid size-11 place-items-center rounded-lg border border-gray-700 text-gray-200 hover:bg-gray-800 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={refreshing ? 'motion-safe:animate-spin' : ''}
          />
        </button>
        {actions}
      </div>
      {summary}
      {failed && (
        <p role="alert" className="mb-3 text-sm text-amber-200">
          {label} 목록을 불러오지 못했습니다.
          {data && data.length > 0 && ' 이전 결과를 표시합니다.'}
        </p>
      )}
      {!data && loading && (
        <p role="status" className="py-8 text-center text-sm text-gray-400">
          {label} 조회 중
        </p>
      )}
      {data?.length === 0 && !failed && (
        <p className="py-8 text-center text-sm text-gray-400">
          등록된 {label}가 없습니다.
        </p>
      )}
      {data && data.length > 0 && (
        <>
          <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <SearchField
              label={`${label} 검색`}
              placeholder={placeholder}
              value={search}
              onChange={setSearch}
              inputRef={input}
            />
            <SelectField
              aria-label={`${label} 상태`}
              className="max-w-36"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">모든 상태</option>
              {Object.entries(states).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </SelectField>
          </div>
          {matches.length === 0 && (
            <div className="py-8 text-center text-sm">
              <p className="text-gray-400">조건에 맞는 {label}가 없습니다.</p>
              <button
                type="button"
                onClick={reset}
                className="min-h-11 px-3 text-sky-300 hover:underline"
              >
                필터 초기화
              </button>
            </div>
          )}
          <ul aria-label={listLabel} className="divide-y divide-gray-800">
            {matches.map(children)}
          </ul>
        </>
      )}
    </>
  );
}
