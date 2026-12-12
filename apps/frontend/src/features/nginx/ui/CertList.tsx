import { CalendarClock, Lock, Plus, RefreshCw } from 'lucide-react';
import { formatFullDateTime } from '@/shared/lib';
import { NginxResourceList } from './NginxResourceList';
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
  disabled,
  onOpenCertModal,
}: {
  cert: CertInfo;
  disabled: boolean;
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
          disabled={disabled}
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
  return (
    <NginxResourceList
      label="인증서"
      listLabel="인증서 목록"
      resource={certificates}
      onReload={onReload}
      refreshing={certificates.loading || renewal.loading}
      placeholder="도메인 또는 발급자"
      searchFields={(cert) => [cert.domain, cert.issuer]}
      states={CERTIFICATE_STATES}
      stateOf={certificateStatus}
      summary={<RenewalStatus renewal={renewal} />}
      actions={
        canWrite && (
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
        )
      }
    >
      {(cert) => (
        <CertificateRow
          key={cert.domain}
          cert={cert}
          disabled={issuing || certificates.loading || certificates.failed}
          onOpenCertModal={canWrite ? onOpenCertModal : undefined}
        />
      )}
    </NginxResourceList>
  );
}
