import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Globe,
  CheckCircle,
  Loader2,
  XCircle,
  RefreshCw,
  Lock,
  Wifi,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import type { TabType } from '../model/nginx.types';
import { emptyForm } from '../model/nginx.types';
import { useNginxSites } from '../model/useNginxSites';
import { useNginxConfig } from '../model/useNginxConfig';
import { useNginxCerts } from '../model/useNginxCerts';
import { SiteList } from './SiteList';
import { SiteFormModal } from './SiteFormModal';
import { CertList } from './CertList';
import { DnsChecker } from './DnsChecker';
import { SslIssueModal } from './SslIssueModal';

const tabs = [
  { id: 'proxy', label: '프록시', icon: Globe },
  { id: 'ssl', label: 'SSL 인증서', icon: Lock },
  { id: 'dns', label: 'DNS 관리', icon: Wifi },
] satisfies { id: TabType; label: string; icon: typeof Globe }[];

export function NginxDashboard() {
  const { hasPermission } = usePermissions();
  const canWrite = hasPermission(PERMISSIONS.SYSTEM_WRITE);
  const [tab, setTab] = useState<TabType>('proxy');
  const [searchParams, setSearchParams] = useSearchParams();

  const sitesHook = useNginxSites();
  const configHook = useNginxConfig();
  const { test } = configHook;
  const testing = test.status === 'testing';
  const testOutput = test.status === 'complete' ? test.result : null;
  const certsHook = useNginxCerts();
  const { certificates, renewal, loadCerts } = certsHook;
  const counts = {
    proxy: sitesHook.sites.failed ? null : sitesHook.sites.data?.length,
    ssl: certificates.failed ? null : certificates.data?.length,
    dns: null,
  };
  const [dnsDomain, setDnsDomain] = useState('');

  useEffect(() => {
    if (tab === 'ssl') loadCerts();
  }, [tab, loadCerts]);

  // 컨테이너 카드에서 넘어온 경우 생성 모달을 자동으로 연다
  useEffect(() => {
    const upstream = searchParams.get('upstream');
    const name = searchParams.get('name');
    if (canWrite && upstream && name) {
      setTab('proxy');
      sitesHook.setEditingName(null);
      sitesHook.setForm({
        ...emptyForm,
        name,
        upstream,
        domain: `${name.replace('ubuntu-', '')}.example.com`,
      });
      sitesHook.setShowModal(true);
      setSearchParams({});
    }
  }, [searchParams, canWrite]);

  const handleNavigateDns = (domain: string) => {
    setTab('dns');
    setDnsDomain(domain);
  };

  return (
    <div className="h-full overflow-auto p-4 sm:p-6 bg-gray-950">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-2xl">
          <Globe
            size={22}
            className="hidden text-green-400 min-[370px]:block"
          />
          Nginx 관리
        </h2>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={configHook.handleTest}
            disabled={testing}
            aria-busy={testing}
            className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 text-sm bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg transition disabled:opacity-60"
          >
            {testing ? (
              <Loader2 size={15} className="motion-safe:animate-spin" />
            ) : (
              <CheckCircle size={15} />
            )}
            테스트
          </button>
          {canWrite && (
            <button
              onClick={configHook.handleReload}
              disabled={configHook.reloading}
              className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={configHook.reloading ? 'animate-spin' : ''}
              />
              리로드
            </button>
          )}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-gray-900 p-1 sm:inline-grid">
        {tabs.map(({ id, label, icon: Icon }) => {
          const count = counts[id];
          return (
            <button
              type="button"
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-1 rounded-md px-1 text-xs font-medium sm:px-3 sm:text-sm ${tab === id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}
            >
              <Icon size={15} className="hidden sm:block" />
              {label}
              {count != null && (
                <span className="hidden tabular-nums sm:inline">({count})</span>
              )}
            </button>
          );
        })}
      </div>

      {(testOutput || test.status === 'unavailable') && (
        <div
          role={testOutput?.success ? 'status' : 'alert'}
          className={`mb-4 p-3 rounded-lg border text-sm [overflow-wrap:anywhere] ${
            testOutput?.success
              ? 'bg-green-950 border-green-700 text-green-300'
              : 'bg-red-950 border-red-700 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {testOutput?.success ? (
              <CheckCircle size={16} className="shrink-0 text-green-400" />
            ) : (
              <XCircle size={16} className="shrink-0 text-red-400" />
            )}
            <span className="font-bold">
              {!testOutput
                ? '설정 테스트 결과를 확인하지 못했습니다.'
                : testOutput.success
                  ? 'nginx -t 성공'
                  : 'nginx -t 실패'}
            </span>
            <button
              type="button"
              onClick={configHook.clearTest}
              aria-label="테스트 결과 닫기"
              title="닫기"
              className="ml-auto grid size-11 shrink-0 place-items-center text-gray-300 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
          {testOutput?.output && (
            <p className="whitespace-pre-wrap font-mono">{testOutput.output}</p>
          )}
        </div>
      )}

      {tab === 'proxy' && (
        <>
          {sitesHook.proxyDnsFailed && (
            <p role="alert" className="mb-3 text-sm text-amber-200">
              사이트 DNS 상태를 불러오지 못했습니다.
            </p>
          )}
          <SiteList
            canWrite={canWrite}
            sites={sitesHook.sites}
            proxyDnsStatus={sitesHook.proxyDnsStatus}
            proxyDnsLoading={sitesHook.proxyDnsLoading}
            onOpenCreate={sitesHook.openCreate}
            onOpenEdit={sitesHook.openEdit}
            onDelete={sitesHook.handleDelete}
            onToggle={sitesHook.handleToggle}
            onLoadProxyDnsStatus={sitesHook.loadProxyDnsStatus}
            onOpenCertModal={certsHook.openCertModal}
            onNavigateDns={handleNavigateDns}
          />
        </>
      )}

      {tab === 'ssl' && (
        <CertList
          certificates={certificates}
          renewal={renewal}
          onReload={loadCerts}
          canWrite={canWrite}
          issuing={certsHook.issuing}
          onRenewAll={certsHook.handleRenewAll}
          onOpenCertModal={certsHook.openCertModal}
        />
      )}

      {tab === 'dns' && (
        <DnsChecker domain={dnsDomain} setDomain={setDnsDomain} />
      )}

      {canWrite && sitesHook.showModal && (
        <SiteFormModal
          editingName={sitesHook.editingName}
          form={sitesHook.form}
          setForm={sitesHook.setForm}
          onSubmit={sitesHook.handleSubmit}
          onClose={() => sitesHook.setShowModal(false)}
        />
      )}

      {canWrite && certsHook.showCertModal && (
        <SslIssueModal
          certForm={certsHook.certForm}
          setCertForm={certsHook.setCertForm}
          issuing={certsHook.issuing}
          onClose={() => certsHook.setShowCertModal(false)}
          onSubmit={certsHook.handleIssueCert}
        />
      )}
    </div>
  );
}
