import { useMemo, useRef, useState } from 'react';
import { Box, Boxes, Database, Folder } from 'lucide-react';
import { formatSize } from '../lib/format';
import {
  selectStorageUsage,
  storageUsage,
  usageLabels,
  type StorageUsage,
} from '../lib/storage-usage';
import type { StorageOverview } from '../model/maintenance.types';
import { MaintenanceFilters, MaintenanceSelect } from './MaintenanceFilters';

const kindIcons = {
  folder: Folder,
  container: Box,
  image: Boxes,
  volume: Database,
};

function UsageRow({ item, largest }: { item: StorageUsage; largest: number }) {
  const Icon = kindIcons[item.kind];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 py-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_7rem] sm:items-center">
      <span className="flex items-center gap-1.5 text-xs text-gray-400">
        <Icon size={15} aria-hidden="true" />
        {usageLabels[item.kind]}
      </span>
      <div className="col-span-2 min-w-0 [overflow-wrap:anywhere] sm:col-span-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-medium text-gray-100">{item.name}</span>
          {item.description && (
            <span className="text-xs text-gray-400">{item.description}</span>
          )}
        </div>
        {item.path && (
          <p className="mt-0.5 font-mono text-xs text-gray-400">{item.path}</p>
        )}
      </div>
      <div className="col-start-2 row-start-1 min-w-20 text-right tabular-nums sm:col-start-3">
        <span
          className={
            item.oversized ? 'font-medium text-amber-200' : 'text-gray-200'
          }
        >
          {item.bytes === null ? '미측정' : formatSize(item.bytes)}
        </span>
        {item.bytes !== null && item.bytes > 0 && (
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-gray-800">
            <div
              className={`h-full min-w-px rounded-full ${item.oversized ? 'bg-amber-400' : 'bg-sky-400'}`}
              style={{ width: `${(item.bytes / largest) * 100}%` }}
            />
          </div>
        )}
      </div>
    </li>
  );
}

const usageOptions = { '': '전체 종류', ...usageLabels };
const orderOptions = { large: '큰 순', small: '작은 순', name: '이름순' };

export function StorageUsageList({ overview }: { overview: StorageOverview }) {
  const [kind, setKind] = useState('');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState('large');
  const searchRef = useRef<HTMLInputElement>(null);
  const items = useMemo(() => storageUsage(overview), [overview]);
  const visible = selectStorageUsage(items, kind, query, order);
  const largest = visible.reduce(
    (max, item) => Math.max(max, item.bytes ?? 0),
    1,
  );
  const filtered = !!(kind || query.trim());

  return (
    <section aria-labelledby="storage-list-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="storage-list-title"
          className="text-base font-semibold text-white"
        >
          항목별 사용량
        </h2>
        <span role="status" className="text-xs tabular-nums text-gray-400">
          {filtered
            ? `전체 ${items.length}개 중 ${visible.length}개`
            : `전체 ${items.length}개`}
        </span>
      </div>
      <MaintenanceFilters
        searchRef={searchRef}
        label="사용량 검색"
        placeholder="이름, 경로, 프로젝트 검색"
        query={query}
        onQueryChange={setQuery}
      >
        <MaintenanceSelect
          label="사용량 종류"
          value={kind}
          onChange={setKind}
          options={usageOptions}
        />
        <MaintenanceSelect
          label="사용량 정렬"
          value={order}
          onChange={setOrder}
          options={orderOptions}
        />
      </MaintenanceFilters>
      {visible.length > 0 ? (
        <ul className="divide-y divide-gray-800 border-b border-gray-800">
          {visible.map((item) => (
            <UsageRow
              key={`${item.kind}:${item.key}`}
              item={item}
              largest={largest}
            />
          ))}
        </ul>
      ) : (
        <div className="py-8 text-center text-sm text-gray-400">
          <p>
            {!overview.docker && kind && kind !== 'folder'
              ? '도커 측정값이 없습니다.'
              : filtered
                ? '조건에 맞는 항목이 없습니다.'
                : '조회된 항목이 없습니다.'}
          </p>
          {filtered && (
            <button
              type="button"
              className="min-h-11 px-3 text-sky-300 hover:underline"
              onClick={() => {
                setKind('');
                setOrder('large');
                setQuery('');
                searchRef.current?.focus();
              }}
            >
              조건 초기화
            </button>
          )}
        </div>
      )}
    </section>
  );
}
