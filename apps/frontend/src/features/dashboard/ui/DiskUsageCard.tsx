import { ChevronRight, HardDrive } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import { formatBytes } from '@/shared/lib';
import { SkeletonBlock } from '@/shared/ui/SkeletonBlock';
import { getDiskProgressTone } from '../lib/dashboard.colors';
import type { SystemInfo } from '../model/dashboard.types';
import { StackedUsageBar } from './StackedUsageBar';

export function DiskUsageCard({
  systemInfo,
}: {
  systemInfo: SystemInfo | null;
}) {
  const { hasPermission } = usePermissions();
  if (!systemInfo) return <SkeletonBlock className="h-64 rounded-lg" />;

  const { disk } = systemInfo;
  const { docker, applications, other, dockerUsage } = disk.breakdown;
  const { collectionState, storagePath } = dockerUsage;
  const showBreakdown = collectionState === 'fresh' || storagePath !== null;
  const usedSegments = showBreakdown
    ? [
        {
          label: storagePath ? '저장 경로 기준 Docker' : '엔진 기준 Docker',
          value: docker,
          colorClassName: 'bg-cyan-500',
        },
        { label: '앱', value: applications, colorClassName: 'bg-rose-500' },
        { label: '기타', value: other, colorClassName: 'bg-orange-400' },
      ]
    : [{ label: '사용 공간', value: disk.used, colorClassName: 'bg-cyan-500' }];
  const segments = [
    ...usedSegments,
    {
      label: '여유 공간 (Free)',
      value: disk.available,
      colorClassName: 'bg-slate-500',
    },
  ];
  return (
    <section className="flex h-full flex-col justify-between gap-4 rounded-lg border border-gray-800 bg-gray-900 p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <HardDrive
          size={17}
          className={getDiskProgressTone(disk.usedPercent).iconClassName}
        />
        <h3 className="mr-auto text-sm font-semibold text-white">
          {hasPermission(PERMISSIONS.SYSTEM_READ) ? (
            <Link
              to="/maintenance"
              className="-my-2 flex min-h-11 items-center gap-1 rounded-sm hover:text-sky-300 focus-visible:outline-sky-400"
              aria-label="디스크 저장공간 상세"
              title="저장공간 상세"
            >
              디스크 <ChevronRight className="text-sky-300" size={15} />
            </Link>
          ) : (
            '디스크'
          )}
        </h3>
        <p className="text-sm font-medium tabular-nums text-gray-200">
          {disk.usedPercent.toFixed(1)}% 사용
        </p>
      </div>
      <div>
        <p className="mb-2 flex flex-wrap items-baseline gap-x-2 font-semibold tabular-nums text-white">
          <span className="text-xl">{formatBytes(disk.used)}</span>
          <span className="text-sm font-normal text-gray-400">
            / {formatBytes(disk.total)}
          </span>
        </p>
        <StackedUsageBar total={disk.total} segments={segments} />
      </div>
      <dl className="space-y-2 text-sm text-gray-300">
        {segments.map(({ label, value, colorClassName }) => (
          <div key={label} className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2">
              <span
                className={`size-2 shrink-0 rounded-full ${colorClassName}`}
              />
              {label}
            </dt>
            <dd className="shrink-0 tabular-nums text-gray-100">
              {formatBytes(value)}
            </dd>
          </div>
        ))}
      </dl>
      {collectionState === 'unavailable' ? (
        <p className="border-t border-gray-800 pt-3 text-sm text-amber-200">
          Docker 엔진 사용량 미수집
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-2 border-t border-gray-800 pt-3 text-xs text-gray-400">
          <div>
            <dt>
              엔진 내부 Docker{collectionState === 'stale' && ' · 이전 값'}
            </dt>
            <dd className="mt-1 text-sm tabular-nums text-gray-100">
              {formatBytes(dockerUsage.total)}
            </dd>
          </div>
          <div>
            <dt>재확보 가능</dt>
            <dd className="mt-1 text-sm tabular-nums text-amber-300">
              {formatBytes(dockerUsage.reclaimable)}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
