import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Edit2,
  Lock,
  Plus,
  Power,
  RefreshCw,
  Shield,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import { SearchField } from '@/shared/ui/SearchField';
import type { DnsCheckResult, NginxSite } from '../model/nginx.types';
import type { useNginxSites } from '../model/useNginxSites';

interface SiteActions {
  canWrite: boolean;
  onOpenEdit: (site: NginxSite) => void;
  onDelete: (site: NginxSite) => void;
  onToggle: (site: NginxSite) => void;
  onOpenCertModal: (domain: string) => void;
  onNavigateDns: (domain: string) => void;
}

interface SiteListProps extends SiteActions {
  sites: ReturnType<typeof useNginxSites>['sites'];
  proxyDnsStatus: Record<string, DnsCheckResult>;
  proxyDnsLoading: boolean;
  onOpenCreate: () => void;
  onLoadProxyDnsStatus: () => void;
}

const actionStyle =
  'grid size-11 place-items-center rounded-lg hover:bg-gray-800 disabled:opacity-50';

function SiteRow({
  site,
  dns,
  locked,
  canWrite,
  onOpenEdit,
  onDelete,
  onToggle,
  onOpenCertModal,
  onNavigateDns,
}: SiteActions & { site: NginxSite; dns?: DnsCheckResult; locked: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 sm:flex-nowrap">
      <div className="w-full min-w-0 space-y-1 sm:flex-1">
        <p className="text-sm font-medium text-white [overflow-wrap:anywhere]">
          {site.domain}
        </p>
        <p className="text-xs leading-5 text-gray-400 [overflow-wrap:anywhere]">
          {site.name}
          {site.upstream && (
            <>
              {' '}
              · <span>{site.upstream}</span>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className={site.enabled ? 'text-emerald-300' : 'text-gray-400'}>
            {site.enabled ? '활성' : '비활성'}
          </span>
          {site.ssl && (
            <span className="flex items-center gap-1 text-gray-300">
              <Shield size={13} />
              SSL
            </span>
          )}
          {site.websocket && (
            <span className="flex items-center gap-1 text-sky-300">
              <Zap size={13} />
              WS
            </span>
          )}
          {dns &&
            (dns.allOk ? (
              <span
                className="flex items-center gap-1 text-emerald-300"
                title="DNS 전파 완료"
              >
                <Wifi size={13} />
                DNS
              </span>
            ) : (
              <button
                type="button"
                className="flex min-h-11 items-center gap-1 text-amber-300 hover:underline"
                title="DNS 상세 확인"
                onClick={() => onNavigateDns(site.domain)}
              >
                <AlertTriangle size={14} />
                DNS 미전파
              </button>
            ))}
        </div>
      </div>
      {canWrite && (
        <div
          role="group"
          aria-label={`${site.domain} 관리`}
          className="ml-auto flex shrink-0 gap-1"
        >
          {dns?.allOk && site.ssl && (
            <button
              type="button"
              disabled={locked}
              onClick={() => onOpenCertModal(site.domain)}
              className={`${actionStyle} text-green-400`}
              title="SSL 인증서 발급"
            >
              <Lock size={17} />
            </button>
          )}
          <button
            type="button"
            disabled={locked}
            onClick={() => onToggle(site)}
            className={`${actionStyle} ${site.enabled ? 'text-emerald-300' : 'text-gray-400'}`}
            title={site.enabled ? '비활성화' : '활성화'}
          >
            <Power size={17} />
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => onOpenEdit(site)}
            className={`${actionStyle} text-sky-300`}
            title="수정"
          >
            <Edit2 size={17} />
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => onDelete(site)}
            className={`${actionStyle} text-rose-300`}
            title="삭제"
          >
            <Trash2 size={17} />
          </button>
        </div>
      )}
    </li>
  );
}

export function SiteList({
  sites,
  proxyDnsStatus,
  proxyDnsLoading,
  onOpenCreate,
  onLoadProxyDnsStatus,
  ...actions
}: SiteListProps) {
  const { data, failed, loading, reload } = sites;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const input = useRef<HTMLInputElement>(null);
  const query = search.trim().toLowerCase();
  const matches = (data ?? []).filter(
    (site) =>
      (filter === 'all' ||
        filter === (site.enabled ? 'enabled' : 'disabled')) &&
      [site.name, site.domain, site.upstream].some((value) =>
        value.toLowerCase().includes(query),
      ),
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
          사이트{' '}
          {data && !failed && (
            <span className="text-sm font-normal tabular-nums text-gray-400">
              {matches.length} / {data.length}
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-label="사이트 새로고침"
          title="사이트 새로고침"
          className="grid size-11 place-items-center rounded-lg border border-gray-700 text-gray-200 hover:bg-gray-800 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading ? 'motion-safe:animate-spin' : ''}
          />
        </button>
        <div
          className={`flex gap-2 sm:w-auto ${actions.canWrite ? 'w-full' : ''}`}
        >
          <button
            type="button"
            onClick={onLoadProxyDnsStatus}
            disabled={proxyDnsLoading || !data?.length || failed || loading}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-700 px-3 text-sm text-gray-200 hover:bg-gray-800 disabled:opacity-50"
          >
            <Wifi
              size={15}
              className={proxyDnsLoading ? 'motion-safe:animate-pulse' : ''}
            />
            {proxyDnsLoading ? 'DNS 확인 중' : 'DNS 상태 확인'}
          </button>
          {actions.canWrite && (
            <button
              type="button"
              onClick={onOpenCreate}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-green-700 px-3 text-sm text-white hover:bg-green-600"
            >
              <Plus size={15} />
              사이트 추가
            </button>
          )}
        </div>
      </div>
      {failed && (
        <p role="alert" className="mb-3 text-sm text-amber-200">
          사이트 목록을 불러오지 못했습니다.
          {data && data.length > 0 && ' 이전 결과를 표시합니다.'}
        </p>
      )}
      {!data && loading && (
        <p role="status" className="py-8 text-center text-sm text-gray-400">
          사이트 조회 중
        </p>
      )}
      {data?.length === 0 && !failed && (
        <p className="py-8 text-center text-sm text-gray-400">
          등록된 사이트가 없습니다.
        </p>
      )}
      {data && data.length > 0 && (
        <>
          <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <SearchField
              label="사이트 검색"
              placeholder="이름, 도메인, 연결 대상"
              value={search}
              onChange={setSearch}
              inputRef={input}
            />
            <select
              aria-label="사이트 상태"
              className="h-11 rounded-lg border border-gray-700 bg-gray-900 px-3 text-sm text-white"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">모든 상태</option>
              <option value="enabled">활성</option>
              <option value="disabled">비활성</option>
            </select>
          </div>
          {matches.length === 0 && (
            <div className="py-8 text-center text-sm">
              <p className="text-gray-400">조건에 맞는 사이트가 없습니다.</p>
              <button
                type="button"
                onClick={reset}
                className="min-h-11 px-3 text-sky-300 hover:underline"
              >
                필터 초기화
              </button>
            </div>
          )}
          <ul aria-label="프록시 사이트" className="divide-y divide-gray-800">
            {matches.map((site) => (
              <SiteRow
                key={site.name}
                site={site}
                dns={proxyDnsStatus[site.domain]}
                locked={failed || loading}
                {...actions}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
