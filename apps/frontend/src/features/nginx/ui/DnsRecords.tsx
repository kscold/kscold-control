import {
  AlertTriangle,
  CheckCircle,
  MessageCircleQuestion,
  XCircle,
} from 'lucide-react';
import { CopyTextButton } from '@/shared/ui/CopyTextButton';
import type { DnsCheckResult, DnsRecord } from '../model/nginx.types';

const labels = {
  ok: { label: '정상', icon: CheckCircle, tone: 'text-emerald-300' },
  mismatch: { label: '불일치', icon: AlertTriangle, tone: 'text-amber-300' },
  missing: { label: '미등록', icon: XCircle, tone: 'text-rose-300' },
  unknown: {
    label: '미확인',
    icon: MessageCircleQuestion,
    tone: 'text-gray-300',
  },
};

function hasTarget(record: DnsRecord) {
  return !!record.value.trim() && record.value.trim() !== 'unknown';
}

export function DnsRecords({ result }: { result: DnsCheckResult }) {
  const unknown =
    !result.records.length ||
    result.records.some((record) => !hasTarget(record));
  const ok = !unknown && result.allOk;
  return (
    <section className="min-w-0 border-b border-gray-800 py-4">
      <h4 className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
        <span className="mr-auto min-w-0 [overflow-wrap:anywhere]">
          {result.domain}
        </span>
        <span className={ok ? 'text-emerald-300' : 'text-amber-300'}>
          {unknown ? 'DNS 미확인' : ok ? 'DNS 정상' : 'DNS 설정 필요'}
        </span>
      </h4>
      <ul className="divide-y divide-gray-800">
        {result.records.map((record) => {
          const available = hasTarget(record);
          const {
            label,
            icon: Icon,
            tone,
          } = labels[available ? record.status : 'unknown'];
          return (
            <li
              key={record.type + ':' + record.host}
              className="grid min-w-0 items-center gap-2 py-2 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.5fr)] lg:gap-4"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-mono text-sky-300">{record.type}</span>
                <span className="mr-auto min-w-0 font-mono text-gray-200 [overflow-wrap:anywhere]">
                  {record.host}
                </span>
                <span className={`flex items-center gap-1 text-xs ${tone}`}>
                  <Icon size={14} />
                  {label}
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 text-xs text-gray-400">기대값</span>
                <span className="min-w-0 font-mono text-xs text-gray-100 [overflow-wrap:anywhere]">
                  {available ? record.value : '미수집'}
                </span>
                {available && (
                  <CopyTextButton
                    text={record.value}
                    label={`${record.value} 복사`}
                  />
                )}
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 text-xs text-gray-400">현재값</span>
                <span className="min-w-0 font-mono text-xs text-gray-300 [overflow-wrap:anywhere]">
                  {record.actual || '미확인'}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
