import {
  AlertTriangle,
  CalendarClock,
  Database,
  HardDrive,
  Activity,
} from 'lucide-react';
import { formatBytes } from '@/shared/lib';
import { backupState, formatRelativeTime } from '../lib/backup-format';
import type { BackupTargetStatus } from '../model/backup.types';

interface BackupSummaryProps {
  items: BackupTargetStatus[];
  now: Date;
  formatDate: (value: string) => string;
}

export function BackupSummary({ items, now, formatDate }: BackupSummaryProps) {
  const enabled = items.filter((item) => item.enabled).length;
  const archives = items.flatMap((item) => item.archives);
  const totalBytes = archives.reduce(
    (sum, archive) => sum + archive.sizeBytes,
    0,
  );
  const failed = items.filter((item) => backupState(item) === 'failed');
  const running = items.filter(
    (item) => backupState(item) === 'running',
  ).length;
  const pending = items.filter(
    (item) => backupState(item) === 'pending' && item.enabled,
  ).length;
  const unknown = items.filter(
    (item) => backupState(item) === 'unknown',
  ).length;
  const completed = items.filter(
    (item) => backupState(item) === 'success',
  ).length;
  const next = items
    .filter((item) => item.enabled && item.nextRunAt)
    .sort(
      (a, b) => Date.parse(a.nextRunAt ?? '') - Date.parse(b.nextRunAt ?? ''),
    )[0];

  const metrics = [
    {
      icon: failed.length || unknown ? AlertTriangle : Activity,
      label: '최근 실행',
      value: failed.length
        ? `실패 ${failed.length}개`
        : unknown
          ? `미확인 ${unknown}개`
          : running
            ? `실행 중 ${running}개`
            : pending
              ? `첫 실행 전 ${pending}개`
              : completed
                ? `성공 ${completed}개`
                : '기록 없음',
      detail:
        failed.length && running
          ? `실행 중 ${running}개`
          : failed.length
            ? failed.map((item) => item.name).join(', ')
            : `전체 ${items.length}개 중 성공 ${completed}개`,
      tone: failed.length
        ? 'text-rose-300'
        : unknown
          ? 'text-amber-300'
          : running
            ? 'text-sky-300'
            : pending || !completed
              ? 'text-gray-300'
              : 'text-emerald-300',
    },
    {
      icon: CalendarClock,
      label: '다음 실행',
      value: next?.nextRunAt
        ? formatDate(next.nextRunAt)
        : enabled
          ? '시각 미확인'
          : '예약 없음',
      detail: next?.nextRunAt
        ? `${formatRelativeTime(next.nextRunAt, now)} · ${next.name}`
        : enabled
          ? '예약 정보 없음'
          : '사용 중인 대상 없음',
      tone: 'text-sky-300',
    },
    {
      icon: Database,
      label: '예약 백업',
      value: `${enabled}개 사용 중`,
      detail: `일시 중지 ${items.length - enabled}개`,
      tone: 'text-gray-100',
    },
    {
      icon: HardDrive,
      label: '조회된 백업 파일',
      value: archives.length ? `${archives.length.toLocaleString()}개` : '-',
      detail: archives.length ? formatBytes(totalBytes) : '조회된 파일 없음',
      tone: 'text-gray-100',
    },
  ];

  return (
    <dl
      aria-label="백업 요약"
      className="grid min-w-0 grid-cols-2 gap-px border-y border-gray-800 bg-gray-800 lg:grid-cols-4"
    >
      {metrics.map(({ icon: Icon, label, value, detail, tone }) => (
        <div
          key={label}
          className="min-w-0 bg-gray-900 px-3 py-2.5 sm:px-4 sm:py-3"
        >
          <dt className="flex items-center gap-1.5 text-xs text-gray-400">
            <Icon size={14} className={tone} />
            {label}
          </dt>
          <dd
            className={`mt-1 text-sm font-semibold tabular-nums sm:text-lg ${tone}`}
          >
            {value}
          </dd>
          <dd title={detail} className="mt-0.5 truncate text-xs text-gray-400">
            {detail}
          </dd>
        </div>
      ))}
    </dl>
  );
}
