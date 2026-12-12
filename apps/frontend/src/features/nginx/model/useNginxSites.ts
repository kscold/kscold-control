import { useState } from 'react';
import { useModalStore } from '@/shared/model';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { nginxService } from '../api/nginx.service';
import type {
  NginxSite,
  CreateNginxSiteDto,
  UpstreamOption,
  DnsCheckResult,
} from '../model/nginx.types';
import { emptyForm } from '../model/nginx.types';

type ProxyDns =
  | { state: 'idle' | 'loading' | 'failed' }
  | {
      state: 'ready';
      sites: NginxSite[];
      results: Record<string, DnsCheckResult>;
    };

const fetchSites = (signal: AbortSignal) => nginxService.listSites(signal);

export function useNginxSites() {
  const sites = usePollingResource(fetchSites, null);
  const [showModal, setShowModal] = useState(false);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [form, setForm] = useState<CreateNginxSiteDto>(emptyForm);
  const [upstreamOptions, setUpstreamOptions] = useState<UpstreamOption[]>([]);
  const [proxyDns, setProxyDns] = useState<ProxyDns>({ state: 'idle' });

  const { showAlert, showConfirm } = useModalStore();

  const loadUpstreams = async () => {
    try {
      const data = await nginxService.getUpstreams();
      setUpstreamOptions(data);
    } catch (e) {
      console.error(e);
    }
  };

  const openCreate = () => {
    setEditingName(null);
    setForm(emptyForm);
    loadUpstreams();
    setShowModal(true);
  };

  const openEdit = (site: NginxSite) => {
    setEditingName(site.name);
    setForm({
      name: site.name,
      domain: site.domain,
      upstream: site.upstream,
      ssl: site.ssl,
      sslCert: site.sslCert,
      sslKey: site.sslKey,
      websocket: site.websocket,
    });
    loadUpstreams();
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name || !form.domain || !form.upstream) {
      showAlert('이름, 도메인, Upstream을 모두 입력하세요.');
      return;
    }
    try {
      if (editingName) {
        const data = await nginxService.updateSite(editingName, form);
        if (data.testResult?.success) {
          showAlert('저장 및 Nginx 리로드 완료');
        } else if (data.testResult) {
          showAlert(`저장됨 (리로드 실패: ${data.testResult.output})`);
        }
      } else {
        const data = await nginxService.createSite(form);
        if (data.testResult?.success) {
          showAlert('사이트 추가 및 Nginx 리로드 완료');
        } else if (data.testResult) {
          showAlert(`추가됨 (리로드 실패: ${data.testResult.output})`);
        }
      }
      setShowModal(false);
      await sites.reload();
    } catch (e) {
      showAlert(
        e instanceof Error ? e.message : '저장 중 오류가 발생했습니다.',
      );
    }
  };

  const handleDelete = (site: NginxSite) => {
    showConfirm(
      `"${site.domain}" 사이트를 삭제하시겠습니까?`,
      async () => {
        await nginxService.deleteSite(site.name);
        await sites.reload();
      },
      '삭제',
    );
  };

  const handleToggle = async (site: NginxSite) => {
    await nginxService.toggleSite(site.name);
    await sites.reload();
  };

  const loadProxyDnsStatus = async () => {
    if (!sites.data) return;
    setProxyDns({ state: 'loading' });
    try {
      const data = await nginxService.verifyAllDns();
      setProxyDns({
        state: 'ready',
        sites: sites.data,
        results: Object.fromEntries(
          data.map((result) => [result.domain, result]),
        ),
      });
    } catch {
      setProxyDns({ state: 'failed' });
    }
  };

  const allUpstreams = upstreamOptions.flatMap((c) =>
    c.upstreams.map((u) => ({ ...u, containerName: c.name })),
  );

  return {
    sites,
    showModal,
    setShowModal,
    editingName,
    setEditingName,
    form,
    setForm,
    upstreamOptions,
    allUpstreams,
    // 같은 도메인의 연결 대상이 바뀌면 이전 DNS 결과로 발급을 안내하지 않는다.
    proxyDnsStatus:
      proxyDns.state === 'ready' &&
      proxyDns.sites === sites.data &&
      !sites.failed
        ? proxyDns.results
        : {},
    proxyDnsLoading: proxyDns.state === 'loading',
    proxyDnsFailed: proxyDns.state === 'failed',
    loadUpstreams,
    openCreate,
    openEdit,
    handleSubmit,
    handleDelete,
    handleToggle,
    loadProxyDnsStatus,
  };
}
