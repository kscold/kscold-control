import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Globe,
  CheckCircle,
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
import { useNginxDns } from '../model/useNginxDns';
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
  const certsHook = useNginxCerts();
  const { certificates, renewal, loadCerts } = certsHook;
  const dnsHook = useNginxDns();

  useEffect(() => {
    sitesHook.loadSites();
  }, []);

  useEffect(() => {
    if (tab === 'ssl') loadCerts();
    if (tab === 'dns') dnsHook.loadDnsAll();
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
      sitesHook.loadUpstreams();
      sitesHook.setShowModal(true);
      setSearchParams({});
    }
  }, [searchParams, canWrite]);

  const handleNavigateDns = (domain: string) => {
    setTab('dns');
    dnsHook.setSingleDnsCheck(domain);
    dnsHook.loadDnsAll();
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
            onClick={configHook.handleTest}
            className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 text-sm bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg transition"
          >
            <CheckCircle size={15} />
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
          const count =
            id === 'proxy'
              ? sitesHook.loading || sitesHook.loadError
                ? null
                : sitesHook.sites.length
              : id === 'ssl'
                ? certificates.data?.length
                : null;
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

      {configHook.testOutput && (
        <div
          className={`mb-4 p-3 rounded-lg border text-sm font-mono whitespace-pre-wrap break-words ${
            configHook.testOutput.success
              ? 'bg-green-950 border-green-700 text-green-300'
              : 'bg-red-950 border-red-700 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2 mb-1">
            {configHook.testOutput.success ? (
              <CheckCircle size={14} className="text-green-400" />
            ) : (
              <XCircle size={14} className="text-red-400" />
            )}
            <span className="font-bold">
              {configHook.testOutput.success
                ? 'nginx -t 성공'
                : 'nginx -t 실패'}
            </span>
            <button
              onClick={() => configHook.setTestOutput(null)}
              aria-label="테스트 결과 닫기"
              title="닫기"
              className="ml-auto grid size-11 place-items-center text-gray-400 hover:text-gray-300"
            >
              <X size={16} />
            </button>
          </div>
          {configHook.testOutput.output}
        </div>
      )}

      {tab === 'proxy' && (
        <>
          {sitesHook.loadError && (
            <p
              role="alert"
              className="mb-3 rounded-lg border border-red-800 bg-red-950/30 px-3 py-2 text-sm text-red-200"
            >
              사이트 목록을 불러오지 못했습니다: {sitesHook.loadError}
            </p>
          )}
          <SiteList
            canWrite={canWrite}
            sites={sitesHook.sites}
            loading={sitesHook.loading}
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
        <DnsChecker
          dnsResults={dnsHook.dnsResults}
          dnsLoading={dnsHook.dnsLoading}
          publicIp={dnsHook.publicIp}
          singleDnsCheck={dnsHook.singleDnsCheck}
          setSingleDnsCheck={dnsHook.setSingleDnsCheck}
          singleDnsResult={dnsHook.singleDnsResult}
          singleDnsLoading={dnsHook.singleDnsLoading}
          onLoadDnsAll={dnsHook.loadDnsAll}
          onSingleDnsCheck={dnsHook.handleSingleDnsCheck}
          copyToClipboard={dnsHook.copyToClipboard}
        />
      )}

      {canWrite && sitesHook.showModal && (
        <SiteFormModal
          editingName={sitesHook.editingName}
          form={sitesHook.form}
          setForm={sitesHook.setForm}
          allUpstreams={sitesHook.allUpstreams}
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
