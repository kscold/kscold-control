import { Check, RefreshCw, Server } from 'lucide-react';
import { DIALOG_LABEL_CLASS, dialogInputClass } from '@/shared/ui';
import { SearchField } from '@/shared/ui/SearchField';
import { useNginxUpstreams } from '../model/useNginxUpstreams';

interface UpstreamFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function UpstreamField({ value, onChange }: UpstreamFieldProps) {
  const { loading, failed, reload, total, matches, search, setSearch } =
    useNginxUpstreams();

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <label htmlFor="site-form-upstream" className={DIALOG_LABEL_CLASS}>
          프록시 대상
        </label>
        {total != null && total > 0 && (
          <span role="status" className="text-xs tabular-nums text-gray-400">
            후보 {matches.length} / {total}
          </span>
        )}
      </div>
      <input
        id="site-form-upstream"
        className={`${dialogInputClass('blue')} min-h-11`}
        placeholder="예: https://app.example.com"
        autoCapitalize="none"
        spellCheck={false}
        autoComplete="off"
        inputMode="url"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {loading ? (
        <p role="status" className="mt-2 text-xs text-gray-400">
          연결 대상 조회 중
        </p>
      ) : failed ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm text-amber-200">
            연결 대상을 불러오지 못했습니다.
          </p>
          <button
            type="button"
            aria-label="연결 대상 다시 조회"
            title="연결 대상 다시 조회"
            className="grid size-11 place-items-center rounded-lg border border-gray-700 text-gray-200 hover:bg-gray-800"
            onClick={reload}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      ) : total === 0 ? (
        <p className="mt-2 text-xs text-gray-400">
          선택 가능한 연결 대상이 없습니다.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              label="연결 대상 검색"
              placeholder="컨테이너, 포트"
              value={search}
              onChange={setSearch}
            />
            <button
              type="button"
              onClick={() => onChange('http://host.docker.internal:')}
              className="flex min-h-11 items-center gap-1.5 rounded-lg border border-gray-700 px-2 text-xs text-gray-200 hover:bg-gray-800"
            >
              <Server size={14} />
              Mac 호스트
            </button>
          </div>
          {matches.length === 0 ? (
            <p role="status" className="py-2 text-center text-sm text-gray-400">
              검색 결과가 없습니다.
            </p>
          ) : (
            <ul
              aria-label="연결 대상 후보"
              className="max-h-44 divide-y divide-gray-800 overflow-y-auto overscroll-contain"
            >
              {matches.map((option) => (
                <li key={option.value}>
                  <button
                    type="button"
                    aria-pressed={value === option.value}
                    onClick={() => onChange(option.value)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-gray-300 hover:bg-gray-800 aria-pressed:bg-blue-950 aria-pressed:text-blue-200"
                  >
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {option.label}
                    </span>
                    {value === option.value && (
                      <Check
                        size={16}
                        className="shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
