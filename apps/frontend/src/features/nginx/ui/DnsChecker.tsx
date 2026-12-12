import { RefreshCw, Search, Server } from 'lucide-react';
import { CopyTextButton } from '@/shared/ui/CopyTextButton';
import { useNginxDns } from '../model/useNginxDns';
import { DnsRecords } from './DnsRecords';

interface DnsCheckerProps {
  domain: string;
  setDomain: (value: string) => void;
}

export function DnsChecker({ domain, setDomain }: DnsCheckerProps) {
  const { sites, address, lookup, verify, resetLookup } = useNginxDns();
  const refreshing = sites.loading || address.loading;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <section className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-medium text-gray-200">
            <Server size={16} className="text-sky-300" />
            서버 공인 IP
          </h3>
          {address.failed && (
            <p role="alert" className="mt-1 text-sm text-amber-200">
              공인 IP를 불러오지 못했습니다.
              {address.data && ' 이전 결과를 표시합니다.'}
            </p>
          )}
          {address.data ? (
            <div className="flex items-center gap-1">
              <span className="min-w-0 font-mono text-sm text-white [overflow-wrap:anywhere]">
                {address.data}
              </span>
              {!address.failed && (
                <CopyTextButton text={address.data} label="서버 공인 IP 복사" />
              )}
            </div>
          ) : (
            address.loading && (
              <p role="status" className="text-sm text-gray-400">
                주소 조회 중
              </p>
            )
          )}
        </section>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            void sites.reload();
            void address.reload();
          }}
          className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 px-3 text-sm text-gray-100 hover:bg-gray-800 disabled:opacity-60"
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'motion-safe:animate-spin' : ''}
          />
          전체 검증
        </button>
      </div>

      <form
        className="mb-5 border-y border-gray-800 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void verify(domain);
        }}
      >
        <label
          htmlFor="dns-domain"
          className="mb-2 block text-sm font-medium text-gray-200"
        >
          개별 도메인 DNS 확인
        </label>
        <div className="flex gap-2">
          <input
            id="dns-domain"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            placeholder="app.example.com"
            value={domain}
            onChange={(e) => {
              resetLookup();
              setDomain(e.target.value);
            }}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-900 px-3 text-base text-white placeholder:text-gray-500 sm:text-sm"
          />
          <button
            type="submit"
            disabled={!domain.trim() || lookup.state === 'loading'}
            className="flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-3 text-sm text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Search size={16} />
            확인
          </button>
        </div>
        {lookup.state === 'loading' && (
          <p role="status" className="mt-2 text-sm text-gray-400">
            도메인 확인 중
          </p>
        )}
        {lookup.state === 'failed' && (
          <p role="alert" className="mt-2 text-sm text-amber-200">
            도메인 DNS를 확인하지 못했습니다.
          </p>
        )}
        {lookup.state === 'ready' && <DnsRecords result={lookup.data} />}
      </form>

      <h3 className="mb-2 text-base font-semibold text-white">
        프록시 사이트 DNS 상태
      </h3>
      {sites.failed && (
        <p role="alert" className="py-2 text-sm text-amber-200">
          사이트 DNS 상태를 불러오지 못했습니다.
          {sites.data && ' 이전 결과를 표시합니다.'}
        </p>
      )}
      {!sites.data && sites.loading && (
        <p role="status" className="py-6 text-sm text-gray-400">
          사이트 검증 중
        </p>
      )}
      {sites.data?.length === 0 && !sites.failed && (
        <p className="py-6 text-sm text-gray-400">
          등록된 프록시 사이트가 없습니다.
        </p>
      )}
      {sites.data?.map((result) => (
        <DnsRecords key={result.domain} result={result} />
      ))}
    </>
  );
}
