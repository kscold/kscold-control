import {
  AlertTriangle,
  Edit2,
  Lock,
  Plus,
  Power,
  Shield,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import { NginxResourceList } from './NginxResourceList';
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

  return (
    <NginxResourceList
      label="사이트"
      listLabel="프록시 사이트"
      resource={sites}
      onReload={reload}
      placeholder="이름, 도메인, 연결 대상"
      searchFields={(site) => [site.name, site.domain, site.upstream]}
      states={{ enabled: '활성', disabled: '비활성' }}
      stateOf={(site) => (site.enabled ? 'enabled' : 'disabled')}
      actions={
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
      }
    >
      {(site) => (
        <SiteRow
          key={site.name}
          site={site}
          dns={proxyDnsStatus[site.domain]}
          locked={failed || loading}
          {...actions}
        />
      )}
    </NginxResourceList>
  );
}
