import { useRef, useState } from 'react';
import { formatShortDateTime } from '@/shared/lib';
import { formatSize } from '../lib/format';
import { selectDecisions, summarizePreview } from '../lib/worktree-preview';
import {
  KEEP_REASON_LABELS,
  type WorktreeCleanupPreview,
  type WorktreeDecision,
} from '../model/maintenance.types';
import { MaintenanceFilters, MaintenanceSelect } from './MaintenanceFilters';

const decisions = {
  '': '전체 판단',
  remove: '정리 대상',
  keep: '보존 대상',
  failed: '확인 실패',
};
const orderOptions = {
  recent: '최근 작업순',
  size: '큰 폴더순',
  name: '이름순',
};

function DecisionRow({ item }: { item: WorktreeDecision }) {
  const failed = item.reasons.includes('inspection-failed');
  const remove = item.action === 'remove';
  return (
    <li
      aria-label={item.name}
      className="grid min-w-0 items-start gap-2 py-3 text-xs [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,1fr)_10rem_6rem] lg:items-center lg:gap-x-4"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={`shrink-0 font-medium ${remove ? 'text-amber-200' : 'text-emerald-300'}`}
          >
            {remove ? '정리' : '보존'}
          </span>
          <span className="min-w-0 font-mono text-sm text-gray-100">
            {item.name}
          </span>
        </div>
        {item.reasons.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {item.reasons.map((reason) => (
              <span
                className={
                  reason === 'inspection-failed'
                    ? 'text-red-300'
                    : 'text-gray-300'
                }
                key={reason}
              >
                {KEEP_REASON_LABELS[reason]}
              </span>
            ))}
          </p>
        )}
        {item.detail && <p className="mt-1 text-amber-200">{item.detail}</p>}
        <p className="mt-1 font-mono text-gray-400">
          {failed ? '브랜치 미확인' : (item.branch ?? '(분리된 HEAD)')}
        </p>
        <p className="mt-0.5 font-mono text-gray-400">{item.path}</p>
      </div>
      <span className="text-gray-400">
        마지막 작업 {formatShortDateTime(item.lastActivityAt, '미확인')}
      </span>
      <span className="font-medium tabular-nums text-gray-200 lg:text-right">
        {failed ? '미측정' : formatSize(item.sizeBytes)}
      </span>
    </li>
  );
}

export function WorktreePreviewTable({
  preview,
}: {
  preview: WorktreeCleanupPreview;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [order, setOrder] = useState('recent');
  const searchRef = useRef<HTMLInputElement>(null);
  const summary = summarizePreview(preview);
  const items = selectDecisions(preview.items, query, filter, order);
  const filtered = !!(query.trim() || filter);

  return (
    <section
      aria-label="폴더 판단 결과"
      className="space-y-3 border-t border-gray-800 pt-3 [overflow-wrap:anywhere]"
    >
      <p className="text-sm text-gray-200">
        지울 폴더{' '}
        <span className="font-semibold text-amber-200">{summary.remove}개</span>
        {summary.remove > 0 && (
          <>
            {' '}
            · 폴더 크기 합{' '}
            <span className="font-semibold text-amber-200">
              {formatSize(summary.bytes)}
            </span>
          </>
        )}{' '}
        · 남길 폴더 {summary.keep}개
        {summary.failures > 0 && (
          <span className="text-red-300">
            {' '}
            · 확인 실패 {summary.failures}개
          </span>
        )}
      </p>
      {summary.remove > 0 && (
        <p className="text-xs leading-5 text-gray-400">
          여러 폴더가 파일을 공유하면 실제로 늘어나는 여유 공간은 폴더 크기
          합보다 작을 수 있습니다.
        </p>
      )}
      {preview.staleRepositories.length > 0 && (
        <p className="border-l-2 border-amber-400 bg-amber-950/20 px-3 py-2 text-xs leading-5 text-amber-200">
          원격 상태를 갱신하지 못해 이전 정보로 판단했습니다:{' '}
          {preview.staleRepositories.join(', ')}
        </p>
      )}
      {preview.items.length > 0 && (
        <MaintenanceFilters
          searchRef={searchRef}
          label="폴더 검색"
          placeholder="폴더, 브랜치, 보존 사유"
          query={query}
          onQueryChange={setQuery}
        >
          <MaintenanceSelect
            label="폴더 판단"
            value={filter}
            onChange={setFilter}
            options={decisions}
          />
          <MaintenanceSelect
            label="폴더 정렬"
            value={order}
            onChange={setOrder}
            options={orderOptions}
          />
        </MaintenanceFilters>
      )}
      {filtered && (
        <p className="text-xs text-gray-400" aria-live="polite">
          전체 {preview.items.length}개 중 {items.length}개 표시 · 실제 정리
          범위는 그대로입니다.
        </p>
      )}
      {items.length > 0 ? (
        <ul className="divide-y divide-gray-800">
          {items.map((item) => (
            <DecisionRow key={item.path} item={item} />
          ))}
        </ul>
      ) : (
        <div className="py-4 text-center text-sm text-gray-400">
          <p>
            {filtered
              ? '조건에 맞는 폴더가 없습니다.'
              : '조회된 작업 폴더가 없습니다.'}
          </p>
          {filtered && (
            <button
              type="button"
              className="min-h-11 px-3 text-sky-300"
              onClick={() => {
                setQuery('');
                setFilter('');
                setOrder('recent');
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
