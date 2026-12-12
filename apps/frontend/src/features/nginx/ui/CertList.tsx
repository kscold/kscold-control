import { useRef, useState } from 'react';
import { CalendarClock, Lock, Plus, RefreshCw, Search, X } from 'lucide-react';
import { formatFullDateTime } from '@/shared/lib';
import {
  certificateStatus,
  CERTIFICATE_STATES,
} from '../lib/certificate-status';
import type { CertInfo } from '../model/nginx.types';
import type { useNginxCerts } from '../model/useNginxCerts';

type CertListProps = Pick<
  ReturnType<typeof useNginxCerts>,
  'certificates' | 'renewal' | 'issuing'
> & {
  canWrite: boolean;
  onReload: () => void;
  onRenewAll: () => void;
  onOpenCertModal: (domain?: string) => void;
};

const tone = {
  expired: 'text-rose-300',
  expiring: 'text-amber-300',
  missing: 'text-gray-300',
  unknown: 'text-gray-300',
  valid: 'text-emerald-300',
};

function RenewalStatus({ renewal }: Pick<CertListProps, 'renewal'>) {
  const { data, failed, loading } = renewal;
  return (
    <section className="mb-4 space-y-2 border-b border-gray-800 pb-4 text-sm">
      <h3 className="flex flex-wrap items-center gap-2 font-medium text-white">
        <CalendarClock size={17} className="text-sky-400" />
        SSL 자동 갱신
        <span className="text-xs font-normal text-gray-400">
          매일 04:10 (한국 시간)
        </span>
      </h3>
      {failed && (
        <p role="alert" className="text-amber-200">
          자동 갱신 상태를 불러오지 못했습니다.
          {data && ' 이전 결과를 표시합니다.'}
        </p>
      )}
      {data ? (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-gray-300">
            {data.success === null ? (
              <span>실행 이력 없음</span>
            ) : data.success ? (
              <span className="text-emerald-300">갱신 확인 완료</span>
            ) : (
              <span className="text-rose-300">갱신 실패</span>
            )}
            {data.lastRunAt && (
              <span className="text-xs">
                {data.trigger === 'schedule' ? '자동' : '수동'} ·{' '}
                {formatFullDateTime(data.lastRunAt)}
              </span>
            )}
          </div>
          {data.message && (
            <p className="text-xs leading-5 text-gray-400 [overflow-wrap:anywhere]">
              {data.message}
            </p>
          )}
        </>
      ) : (
        loading && <p className="text-gray-400">갱신 상태 조회 중</p>
      )}
    </section>
  );
}

function CertificateRow({
  cert,
  issuing,
  onOpenCertModal,
}: {
  cert: CertInfo;
  issuing: boolean;
  onOpenCertModal?: (domain: string) => void;
}) {
  const state = certificateStatus(cert);
  const action = cert.exists ? '재발급' : '발급';
  return (
    <li className="flex flex-wrap items-center gap-2 py-3 sm:flex-nowrap sm:gap-4">
      <Lock size={17} className={`hidden shrink-0 sm:block ${tone[state]}`} />
      <div className="w-full min-w-0 space-y-1 sm:flex-1">
        <p className="text-sm font-medium text-white [overflow-wrap:anywhere]">
          {cert.domain}
        </p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5 text-gray-400 [overflow-wrap:anywhere]">
          {cert.validTo && (
            <span>만료 {formatFullDateTime(cert.validTo, cert.validTo)}</span>
          )}
          {cert.issuer && <span>발급 {cert.issuer}</span>}
        </div>
      </div>
      <div
        className={`mr-auto flex flex-wrap items-center gap-2 text-sm sm:ml-auto sm:mr-0 ${tone[state]}`}
      >
        <span>{CERTIFICATE_STATES[state]}</span>
        {(state === 'expiring' || state === 'valid') && (
          <span className="tabular-nums">
            {cert.daysLeft === 0 ? '24시간 미만' : `${cert.daysLeft}일 남음`}
          </span>
        )}
      </div>
      {onOpenCertModal && (
        <button
          type="button"
          aria-label={`${cert.domain} ${action}`}
          disabled={issuing}
          onClick={() => onOpenCertModal(cert.domain)}
          className="min-h-11 shrink-0 rounded-lg border border-gray-700 px-3 text-sm text-sky-300 hover:bg-gray-800 disabled:opacity-50"
        >
          {action}
        </button>
      )}
    </li>
  );
}

export function CertList({
  certificates,
  renewal,
  onReload,
  canWrite,
  issuing,
  onRenewAll,
  onOpenCertModal,
}: CertListProps) {
  const { data, loading, failed } = certificates;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const input = useRef<HTMLInputElement>(null);
  const query = search.trim().toLowerCase();
  const matches = (data ?? []).filter(
    (cert) =>
      (filter === 'all' || certificateStatus(cert) === filter) &&
      [cert.domain, cert.issuer].some((value) =>
        value?.toLowerCase().includes(query),
      ),
  );
  const refreshing = loading || renewal.loading;
  function reset(clearFilter = false) {
    setSearch('');
    if (clearFilter) setFilter('all');
    input.current?.focus();
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-base font-semibold text-white">
          인증서{' '}
          {data && (
            <span className="text-sm font-normal tabular-nums text-gray-400">
              {matches.length} / {data.length}
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={onReload}
          disabled={refreshing}
          aria-label="인증서 새로고침"
          title="인증서 새로고침"
          className="grid size-11 place-items-center rounded-lg border border-gray-700 text-gray-200 hover:bg-gray-800 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={refreshing ? 'motion-safe:animate-spin' : ''}
          />
        </button>
        {canWrite && (
          <div className="flex w-full gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onRenewAll}
              disabled={issuing}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-700 px-3 text-sm text-gray-200 hover:bg-gray-800 disabled:opacity-50"
            >
              <RefreshCw size={15} />
              전체 갱신
            </button>
            <button
              type="button"
              onClick={() => onOpenCertModal()}
              disabled={issuing}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-green-700 px-3 text-sm text-white hover:bg-green-600 disabled:opacity-50"
            >
              <Plus size={15} />
              인증서 발급
            </button>
          </div>
        )}
      </div>
      <RenewalStatus renewal={renewal} />
      {failed && (
        <p role="alert" className="mb-3 text-sm text-amber-200">
          인증서 목록을 불러오지 못했습니다.{data && ' 이전 결과를 표시합니다.'}
        </p>
      )}
      {!data && loading && (
        <p role="status" className="py-8 text-center text-sm text-gray-400">
          인증서 조회 중
        </p>
      )}
      {data && data.length === 0 && !failed && (
        <p className="py-8 text-center text-sm text-gray-400">
          등록된 인증서가 없습니다.
        </p>
      )}
      {data && data.length > 0 && (
        <>
          <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <div className="relative flex items-center">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 text-gray-400"
              />
              <input
                type="search"
                ref={input}
                aria-label="인증서 검색"
                placeholder="도메인 또는 발급자"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && !e.nativeEvent.isComposing) reset();
                }}
                className="h-11 w-full min-w-0 rounded-lg border border-gray-700 bg-gray-900 pl-9 pr-11 text-base text-white sm:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button
                  type="button"
                  title="검색어 지우기"
                  aria-label="검색어 지우기"
                  className="absolute right-0 grid size-11 place-items-center text-gray-400 hover:text-white"
                  onClick={() => reset()}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <select
              aria-label="인증서 상태"
              className="h-11 rounded-lg border border-gray-700 bg-gray-900 px-3 text-sm text-white"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">모든 상태</option>
              {Object.entries(CERTIFICATE_STATES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {matches.length === 0 && (
            <div className="py-8 text-center text-sm">
              <p className="text-gray-400">조건에 맞는 인증서가 없습니다.</p>
              <button
                type="button"
                onClick={() => reset(true)}
                className="min-h-11 px-3 text-sky-300 hover:underline"
              >
                필터 초기화
              </button>
            </div>
          )}
          <ul aria-label="인증서 목록" className="divide-y divide-gray-800">
            {matches.map((cert) => (
              <CertificateRow
                key={cert.domain}
                cert={cert}
                issuing={issuing}
                onOpenCertModal={canWrite ? onOpenCertModal : undefined}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
