import { api } from '@/shared/api/client';
import { BaseApiService } from '@/shared/api/base.service';
import type {
  NginxSite,
  CreateNginxSiteDto,
  CertInfo,
  CertRenewalStatus,
  DnsCheckResult,
  UpstreamOption,
  NginxCommandResult,
  NginxSiteMutationResult,
  NginxSiteDeleteResult,
  NginxSiteToggleResult,
} from '../model/nginx.types';

export class NginxApiService extends BaseApiService {
  private readonly basePath = '/nginx';

  async listSites(signal?: AbortSignal): Promise<NginxSite[]> {
    try {
      const { data } = await api.get<NginxSite[]>(`${this.basePath}/sites`, {
        signal,
      });
      if (
        !Array.isArray(data) ||
        data.some(
          (site) =>
            !site ||
            typeof site.name !== 'string' ||
            !site.name.trim() ||
            typeof site.domain !== 'string' ||
            !site.domain.trim() ||
            typeof site.upstream !== 'string' ||
            typeof site.ssl !== 'boolean' ||
            typeof site.websocket !== 'boolean' ||
            typeof site.enabled !== 'boolean',
        )
      )
        throw new Error('사이트 목록 형식이 올바르지 않습니다.');
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'listSites', error);
      this.handleError(error, '사이트 목록을 불러오는데 실패했습니다.');
    }
  }

  async createSite(dto: CreateNginxSiteDto): Promise<NginxSiteMutationResult> {
    try {
      const { data } = await api.post<NginxSiteMutationResult>(
        `${this.basePath}/sites`,
        dto,
      );
      return data;
    } catch (error) {
      this.logError('NginxApiService', 'createSite', error);
      this.handleError(error, '사이트 생성에 실패했습니다.');
    }
  }

  async updateSite(
    name: string,
    dto: CreateNginxSiteDto,
  ): Promise<NginxSiteMutationResult> {
    try {
      const { data } = await api.put<NginxSiteMutationResult>(
        `${this.basePath}/sites/${name}`,
        dto,
      );
      return data;
    } catch (error) {
      this.logError('NginxApiService', 'updateSite', error);
      this.handleError(error, '사이트 수정에 실패했습니다.');
    }
  }

  async deleteSite(name: string): Promise<NginxSiteDeleteResult> {
    try {
      const { data } = await api.delete<NginxSiteDeleteResult>(
        `${this.basePath}/sites/${name}`,
      );
      return data;
    } catch (error) {
      this.logError('NginxApiService', 'deleteSite', error);
      this.handleError(error, '사이트 삭제에 실패했습니다.');
    }
  }

  async toggleSite(name: string): Promise<NginxSiteToggleResult> {
    try {
      const { data } = await api.post<NginxSiteToggleResult>(
        `${this.basePath}/sites/${name}/toggle`,
      );
      return data;
    } catch (error) {
      this.logError('NginxApiService', 'toggleSite', error);
      this.handleError(error, '사이트 토글에 실패했습니다.');
    }
  }

  async testConfig(): Promise<NginxCommandResult> {
    try {
      const { data } = await api.post<NginxCommandResult>(
        `${this.basePath}/test`,
      );
      return commandResult(data);
    } catch (error) {
      this.logError('NginxApiService', 'testConfig', error);
      this.handleError(error, 'Nginx 설정 테스트에 실패했습니다.');
    }
  }

  async reloadNginx(): Promise<NginxCommandResult> {
    try {
      const { data } = await api.post<NginxCommandResult>(
        `${this.basePath}/reload`,
      );
      return commandResult(data);
    } catch (error) {
      this.logError('NginxApiService', 'reloadNginx', error);
      this.handleError(error, 'Nginx 리로드에 실패했습니다.');
    }
  }

  async getUpstreams(signal?: AbortSignal): Promise<UpstreamOption[]> {
    try {
      const { data } = await api.get<UpstreamOption[]>(
        `${this.basePath}/upstreams`,
        { signal },
      );
      if (
        !Array.isArray(data) ||
        data.some(
          (group) =>
            !Array.isArray(group?.upstreams) ||
            group.upstreams.some(
              (option) =>
                typeof option?.label !== 'string' ||
                !option.label.trim() ||
                typeof option.value !== 'string' ||
                !option.value.trim(),
            ),
        )
      )
        throw new Error('연결 대상 목록 형식이 올바르지 않습니다.');
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'getUpstreams', error);
      this.handleError(error, 'Upstream 목록을 불러오는데 실패했습니다.');
    }
  }

  async listCerts(signal?: AbortSignal): Promise<CertInfo[]> {
    try {
      const { data } = await api.get<CertInfo[]>(`${this.basePath}/certs`, {
        signal,
      });
      if (
        !Array.isArray(data) ||
        data.some(
          (cert) =>
            !cert ||
            typeof cert.domain !== 'string' ||
            !cert.domain.trim() ||
            typeof cert.exists !== 'boolean' ||
            (cert.issuer != null && typeof cert.issuer !== 'string') ||
            (cert.validTo != null && typeof cert.validTo !== 'string'),
        )
      ) {
        throw new Error('인증서 목록 형식이 올바르지 않습니다.');
      }
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'listCerts', error);
      this.handleError(error, '인증서 목록을 불러오는데 실패했습니다.');
    }
  }

  async issueCert(form: {
    domain: string;
    email: string;
    mode: string;
  }): Promise<NginxCommandResult> {
    try {
      const { data } = await api.post<NginxCommandResult>(
        `${this.basePath}/certs/issue`,
        form,
      );
      return data;
    } catch (error) {
      this.logError('NginxApiService', 'issueCert', error);
      this.handleError(error, '인증서 발급에 실패했습니다.');
    }
  }

  async renewAll(): Promise<NginxCommandResult> {
    try {
      const { data } = await api.post<NginxCommandResult>(
        `${this.basePath}/certs/renew`,
      );
      return data;
    } catch (error) {
      this.logError('NginxApiService', 'renewAll', error);
      this.handleError(error, '인증서 갱신에 실패했습니다.');
    }
  }

  async getRenewalStatus(signal?: AbortSignal): Promise<CertRenewalStatus> {
    try {
      const { data } = await api.get<CertRenewalStatus>(
        `${this.basePath}/certs/renewal-status`,
        { signal },
      );
      if (
        !data ||
        typeof data.message !== 'string' ||
        (data.lastRunAt !== null && typeof data.lastRunAt !== 'string') ||
        (data.success !== null && typeof data.success !== 'boolean')
      ) {
        throw new Error('인증서 갱신 상태 형식이 올바르지 않습니다.');
      }
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'getRenewalStatus', error);
      this.handleError(error, '자동 갱신 상태를 불러오는데 실패했습니다.');
    }
  }

  async getPublicIp(signal?: AbortSignal): Promise<string> {
    try {
      const { data } = await api.get<{ ip: string }>(
        `${this.basePath}/dns/ip`,
        { signal },
      );
      if (
        typeof data?.ip !== 'string' ||
        !data.ip.trim() ||
        data.ip.trim() === 'unknown'
      ) {
        throw new Error('공인 IP 미수집');
      }
      return data.ip.trim();
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'getPublicIp', error);
      this.handleError(error, '공인 IP를 불러오는데 실패했습니다.');
    }
  }

  async verifyDns(
    domain: string,
    signal?: AbortSignal,
  ): Promise<DnsCheckResult> {
    try {
      const { data } = await api.post<DnsCheckResult>(
        `${this.basePath}/dns/verify`,
        { domain },
        { signal },
      );
      if (
        !isDnsResult(data) ||
        data.domain.toLowerCase() !== domain.toLowerCase()
      )
        throw new Error('요청한 도메인의 DNS 결과가 아닙니다.');
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'verifyDns', error);
      this.handleError(error, 'DNS 확인에 실패했습니다.');
    }
  }

  async verifyAllDns(signal?: AbortSignal): Promise<DnsCheckResult[]> {
    try {
      const { data } = await api.get<DnsCheckResult[]>(
        `${this.basePath}/dns/verify-all`,
        { signal },
      );
      if (!Array.isArray(data) || !data.every(isDnsResult))
        throw new Error('사이트 DNS 목록 형식이 올바르지 않습니다.');
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('NginxApiService', 'verifyAllDns', error);
      this.handleError(error, 'DNS 검증에 실패했습니다.');
    }
  }
}

export const nginxService = new NginxApiService();

function commandResult(data: NginxCommandResult) {
  if (typeof data?.success !== 'boolean' || typeof data.output !== 'string')
    throw new Error('Nginx 명령 응답 형식이 올바르지 않습니다.');
  return data;
}

function isDnsResult(data: DnsCheckResult): boolean {
  return (
    typeof data?.domain === 'string' &&
    !!data.domain.trim() &&
    typeof data.allOk === 'boolean' &&
    Array.isArray(data.records) &&
    data.records.every(
      (record) =>
        typeof record?.type === 'string' &&
        typeof record.host === 'string' &&
        typeof record.value === 'string' &&
        (record.actual == null || typeof record.actual === 'string') &&
        ['ok', 'missing', 'mismatch'].includes(record.status),
    )
  );
}
