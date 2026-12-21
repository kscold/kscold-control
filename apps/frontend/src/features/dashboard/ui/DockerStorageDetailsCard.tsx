import { Layers3, Box, Database, PackageOpen } from 'lucide-react';
import type { SystemInfo } from '../model/dashboard.types';
import { formatBytes } from '@/shared/lib';

const resources = [
  { key: 'images', label: 'Images', icon: Layers3 },
  { key: 'containers', label: 'Containers', icon: Box },
  { key: 'volumes', label: 'Volumes', icon: Database },
  { key: 'buildCache', label: 'Build Cache', icon: PackageOpen },
] as const;

export function DockerStorageDetailsCard({
  systemInfo,
}: {
  systemInfo: SystemInfo | null;
}) {
  if (!systemInfo) return null;
  const { dockerUsage } = systemInfo.disk.breakdown;
  return (
    <section className="mb-6 border-y border-gray-800 py-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
        <h3 className="text-base font-semibold text-white">
          Docker 저장소 세부 내역
        </h3>
        <p className="text-xs text-gray-400">
          마지막 수집{' '}
          {dockerUsage.lastCollectedAt
            ? new Date(dockerUsage.lastCollectedAt).toLocaleTimeString('ko-KR')
            : '없음'}
        </p>
      </div>
      {dockerUsage.collectionState !== 'fresh' || dockerUsage.warning ? (
        <p
          role="status"
          className="mb-3 rounded-lg bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
        >
          {dockerUsage.warning ??
            (dockerUsage.collectionState === 'unavailable'
              ? 'Docker 엔진 사용량을 수집하지 못했습니다.'
              : '최근 수집값을 보여주고 있습니다.')}
        </p>
      ) : null}
      {dockerUsage.collectionState !== 'unavailable' && (
        <>
          <table
            aria-label="Docker 저장소 항목별 사용량"
            className="w-full text-right text-xs tabular-nums sm:text-sm"
          >
            <thead className="text-gray-400">
              <tr>
                <th scope="col" className="pb-2 text-left font-normal">
                  항목
                </th>
                <th
                  scope="col"
                  className="hidden pb-2 font-normal sm:table-cell"
                >
                  사용 중 / 전체
                </th>
                <th scope="col" className="pb-2 font-normal">
                  사용량
                </th>
                <th scope="col" className="pb-2 font-normal">
                  회수 가능
                </th>
              </tr>
            </thead>
            <tbody className="text-gray-200">
              {resources.map(({ key, label, icon: Icon }) => {
                const metric = dockerUsage[key];
                const counts = `${metric.active} / ${metric.totalCount}`;
                return (
                  <tr key={key} className="border-t border-gray-800">
                    <th scope="row" className="py-2.5 text-left font-medium">
                      <span className="flex items-center gap-2">
                        <Icon
                          size={16}
                          className="hidden text-gray-400 sm:block"
                        />
                        {label}
                      </span>
                      <span className="mt-1 block text-xs font-normal text-gray-400 sm:hidden">
                        사용 {counts}
                      </span>
                    </th>
                    <td className="hidden sm:table-cell">{counts}</td>
                    <td>{formatBytes(metric.size)}</td>
                    <td className="text-amber-300">
                      {formatBytes(metric.reclaimable)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs leading-5 text-gray-400">
            회수 가능은 컨테이너가 쓰지 않는 양입니다. 백업·빌드가 쓰는 이미지나
            보존용 볼륨도 들어갈 수 있습니다.
          </p>
          <p className="mt-1 text-xs leading-5 text-gray-400">
            엔진 내부 사용량과 실제 저장 경로 사용량은 다를 수 있습니다. 엔진{' '}
            {formatBytes(dockerUsage.total)}
            {dockerUsage.storagePath &&
              ` · ${dockerUsage.storageLabel} ${formatBytes(dockerUsage.storagePathSize)}`}
          </p>
        </>
      )}
    </section>
  );
}
