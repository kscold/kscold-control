import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  AlertCircle,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { formatShortDateTime } from '@/shared/lib';
import { useModalStore, usePermissions } from '@/shared/model';
import { storageService } from '../api/storage.service';
import { formatSize } from '../lib/format';
import type { StorageOverview } from '../model/maintenance.types';
import { useStorageOverview } from '../model/useStorageOverview';
import { StorageUsageList } from './StorageUsageList';

/** 이보다 적게 돌려받을 수 있으면 공간 반환을 권하지 않는다 */
const MIN_RECLAIM_BYTES = 1024 ** 3;
/** 파일시스템 메타데이터 정도의 차이는 돌려줄 공간이 없는 것으로 보여준다 */
const MIN_SHOWN_RECLAIM_BYTES = 64 * 1024 ** 2;

type Tone = 'ok' | 'warn' | 'danger';
type Notice = { tone: 'success' | 'warning' | 'error'; message: string };

const NOTICE_CLASS = {
  success: 'border-emerald-400 bg-emerald-950/30 text-emerald-200',
  warning: 'border-amber-400 bg-amber-950/30 text-amber-200',
  error: 'border-red-400 bg-red-950/30 text-red-200',
};

const BAR_CLASS: Record<Tone, string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  danger: 'bg-red-500',
};
const VALUE_CLASS: Record<Tone, string> = {
  ok: 'text-white',
  warn: 'text-amber-200',
  danger: 'text-red-300',
};

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function hostTone(host: NonNullable<StorageOverview['host']>): Tone {
  const freeRatio = host.freeBytes / Math.max(host.totalBytes, 1);
  if (freeRatio < 0.1) return 'danger';
  if (freeRatio < 0.2) return 'warn';
  return 'ok';
}

function UsageBar({ ratio, tone }: { ratio: number; tone: Tone }) {
  return (
    <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-800">
      <div
        className={`h-full rounded-full ${BAR_CLASS[tone]}`}
        style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
      />
    </div>
  );
}

function ExternalVolumes({
  volumes,
}: {
  volumes: StorageOverview['externalVolumes'];
}) {
  return (
    <section
      aria-label="연결된 디스크"
      className="border-b border-gray-800 pb-4"
    >
      <h2 className="text-sm font-medium text-gray-300">연결된 디스크</h2>
      {volumes === null ? (
        <p className="mt-1 text-sm text-gray-400">연결된 디스크 확인 불가</p>
      ) : volumes.length === 0 ? (
        <p className="mt-1 text-sm text-gray-400">
          연결된 USB·외장 디스크 없음
        </p>
      ) : (
        <ul className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
          {volumes.map((volume) => (
            <li key={volume.mountPath} className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="truncate font-medium text-white">
                  {volume.name}
                </span>
                <span
                  className={`tabular-nums text-sm ${VALUE_CLASS[hostTone(volume)]}`}
                >
                  {formatSize(volume.freeBytes)} 남음
                </span>
              </div>
              <UsageBar
                ratio={volume.usedBytes / Math.max(volume.totalBytes, 1)}
                tone={hostTone(volume)}
              />
              <p className="mt-1 truncate text-xs text-gray-400">
                {volume.mountPath} · {volume.fileSystem || '형식 모름'} · 전체{' '}
                {formatSize(volume.totalBytes)}
                {volume.readOnly && ' · 읽기 전용'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DockerUsageSummary({ docker }: { docker: StorageOverview['docker'] }) {
  const { hasPermission } = usePermissions();
  if (!docker)
    return (
      <p className="text-sm text-amber-200">
        도커 사용량을 확인할 수 없습니다.
      </p>
    );

  const largeCount = docker.containers.filter((item) => item.oversized).length;
  const imageBytes = docker.unusedImages.reduce(
    (sum, image) => sum + image.uniqueBytes,
    0,
  );
  const volumeBytes = docker.unreferencedVolumes.reduce(
    (sum, volume) => sum + volume.sizeBytes,
    0,
  );

  return (
    <section aria-label="도커 사용량" className="border-b border-gray-800 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-base font-semibold text-white">도커 사용량</h2>
        {hasPermission(PERMISSIONS.DOCKER_READ) && (
          <Link
            to="/docker"
            className="inline-flex min-h-11 items-center gap-1 text-sm text-sky-300 hover:underline"
          >
            Docker 관리 <ChevronRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-4 text-xs text-gray-400 sm:grid-cols-4 [&_dd]:mt-1 [&_dd]:text-sm [&_dd]:tabular-nums">
        <div>
          <dt>컨테이너 쓰기 영역</dt>
          <dd className={largeCount > 0 ? 'text-amber-200' : 'text-gray-200'}>
            5 GiB 이상 {largeCount}개
          </dd>
        </div>
        <div>
          <dt>미사용 이미지 고유 용량</dt>
          <dd className="text-gray-200">
            {formatSize(imageBytes)} · {docker.unusedImages.length}개
          </dd>
        </div>
        <div>
          <dt>미연결 볼륨</dt>
          <dd className="text-gray-200">
            {formatSize(volumeBytes)} · {docker.unreferencedVolumes.length}개
          </dd>
        </div>
        <div>
          <dt>빌드 캐시</dt>
          <dd className="text-gray-200">
            {formatSize(docker.buildCacheBytes)}
          </dd>
        </div>
      </dl>
      {(docker.unusedImages.length > 0 ||
        docker.unreferencedVolumes.length > 0) && (
        <p className="mt-3 text-xs leading-5 text-gray-400">
          미사용 이미지와 미연결 볼륨에는 예약 작업이나 복구용 자료가 포함될 수
          있습니다.
        </p>
      )}
    </section>
  );
}

export function StorageOverviewView() {
  const { hasPermission } = usePermissions();
  const { showConfirm } = useModalStore();
  const canManage = hasPermission(PERMISSIONS.SYSTEM_WRITE);
  const { overview, loading, error, reload } = useStorageOverview();
  const [trimming, setTrimming] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const host = overview?.host ?? null;
  const vm = overview?.dockerVm ?? null;
  const reclaimable = vm?.reclaimableBytes ?? 0;
  const unavailable = loading || trimming || error !== null;
  const held = vm?.heldDeletedBytes;

  const handleTrim = () =>
    showConfirm(
      `도커 VM 안에서 지운 공간을 맥에 돌려줄까요?\n\n지금 돌려줄 수 있는 공간: ${formatSize(reclaimable)}\n서비스는 멈추지 않고 보통 몇 초면 끝납니다. 파일은 아무것도 지우지 않습니다.`,
      () => {
        void (async () => {
          setTrimming(true);
          setNotice(null);
          try {
            const result = await storageService.trimDockerDisk();
            const returned = Math.max(
              0,
              result.allocatedBeforeBytes - result.allocatedAfterBytes,
            );
            setNotice({
              tone: returned > 0 ? 'success' : 'warning',
              message:
                returned > 0
                  ? `맥에 ${formatSize(returned)}를 돌려줬습니다. 도커 VM 디스크가 이제 ${formatSize(result.allocatedAfterBytes)}를 차지합니다.`
                  : `반환 후 디스크 사용량이 줄지 않았습니다. 현재 ${formatSize(result.allocatedAfterBytes)}입니다.`,
            });
            await reload();
          } catch (caught) {
            setNotice({ tone: 'error', message: toMessage(caught) });
          } finally {
            setTrimming(false);
          }
        })();
      },
      '공간 반환',
    );

  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-white sm:text-2xl">
          <HardDrive size={22} aria-hidden="true" className="text-sky-400" />{' '}
          저장공간
        </h1>
        <button
          type="button"
          onClick={() => void reload({ refresh: true })}
          disabled={loading || trimming}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 text-sm text-gray-200 hover:text-white disabled:opacity-60 sm:order-3"
        >
          <RefreshCw
            size={15}
            aria-hidden="true"
            className={loading ? 'animate-spin' : ''}
          />
          {loading ? '측정 중' : '다시 재기'}
        </button>
        {overview && (
          <time
            dateTime={overview.measuredAt}
            className="w-full text-xs text-gray-400 sm:ml-auto sm:mr-2 sm:w-auto"
          >
            마지막 측정 {formatShortDateTime(overview.measuredAt)}
          </time>
        )}
      </div>
      {error !== null && (
        <div
          role="alert"
          className="border-l-2 border-red-400 bg-red-950/30 px-3 py-2 text-sm text-red-200"
        >
          {overview
            ? '재측정 실패. 이전 측정값입니다.'
            : '저장공간을 측정하지 못했습니다.'}{' '}
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className={`border-l-2 px-3 py-2 text-sm ${NOTICE_CLASS[notice.tone]}`}
        >
          {notice.message}
        </div>
      )}
      {!overview && loading && (
        <div
          role="status"
          className="flex flex-col items-center gap-3 py-16 text-sm text-gray-400"
        >
          <Loader2 size={24} aria-hidden="true" className="animate-spin" /> 폴더
          크기를 측정하고 있습니다.
        </div>
      )}
      {overview && (
        <>
          {overview.warnings.length > 0 && (
            <section className="border-l-2 border-amber-400 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
              <h2 className="flex items-center gap-2 font-semibold">
                <AlertCircle size={15} aria-hidden="true" />
                일부 항목을 읽지 못했습니다
              </h2>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {overview.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </section>
          )}
          <div className="grid grid-cols-1 gap-4 border-y border-gray-800 py-4 md:grid-cols-3">
            <section>
              <h2 className="text-sm font-medium text-gray-300">
                맥 여유 공간
              </h2>
              {host ? (
                <>
                  <p
                    className={`mt-1 text-xl font-semibold tabular-nums ${VALUE_CLASS[hostTone(host)]}`}
                  >
                    {formatSize(host.freeBytes)} 남음
                  </p>
                  <UsageBar
                    ratio={host.usedBytes / Math.max(host.totalBytes, 1)}
                    tone={hostTone(host)}
                  />
                  <p className="mt-1.5 text-xs text-gray-400">
                    전체 {formatSize(host.totalBytes)} 중{' '}
                    {Math.round(
                      (host.usedBytes / Math.max(host.totalBytes, 1)) * 100,
                    )}
                    % 사용
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-gray-400">
                  맥 디스크 확인 불가
                </p>
              )}
            </section>
            <section className="md:border-x md:border-gray-800 md:px-4">
              <h2 className="text-sm font-medium text-gray-300">
                도커 VM 디스크
              </h2>
              {vm ? (
                <>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-white">
                    {formatSize(vm.allocatedBytes)}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    {vm.usedBytes === null
                      ? 'VM 내부 사용량 확인 불가'
                      : `VM 내부 ${formatSize(vm.usedBytes)} 사용`}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    {held == null ? (
                      '열린 파일 확인 불가'
                    ) : held > 0 ? (
                      <>
                        재시작 시{' '}
                        <span className="text-gray-200">
                          {formatSize(held)}
                        </span>{' '}
                        반환 · 삭제된 파일 {vm.heldDeletedFiles}개
                      </>
                    ) : (
                      '열린 상태로 삭제된 파일 없음'
                    )}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-gray-400">도커 VM 확인 불가</p>
              )}
            </section>
            <section>
              <h2 className="text-sm font-medium text-gray-300">
                맥에 반환 가능한 공간
              </h2>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 md:flex-col md:items-start xl:flex-row xl:items-center">
                {vm?.reclaimableBytes == null ? (
                  <p className="text-sm text-gray-400">
                    반환 가능 용량 확인 불가
                  </p>
                ) : (
                  <p
                    className={`text-xl font-semibold tabular-nums ${reclaimable >= MIN_RECLAIM_BYTES ? 'text-amber-200' : 'text-white'}`}
                  >
                    {reclaimable < MIN_SHOWN_RECLAIM_BYTES
                      ? '없음'
                      : formatSize(reclaimable)}
                  </p>
                )}
                {canManage && vm && (
                  <button
                    type="button"
                    onClick={handleTrim}
                    disabled={unavailable || reclaimable < MIN_RECLAIM_BYTES}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg control-action px-3 text-sm font-medium disabled:cursor-not-allowed disabled:bg-gray-800 disabled:text-gray-400"
                  >
                    {trimming ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <RotateCcw size={15} />
                    )}
                    공간 반환
                  </button>
                )}
              </div>
              {canManage &&
                vm?.reclaimableBytes != null &&
                reclaimable < MIN_RECLAIM_BYTES && (
                  <p className="mt-1 text-xs text-gray-400">
                    1 GiB부터 반환 가능
                  </p>
                )}
            </section>
          </div>
          <ExternalVolumes volumes={overview.externalVolumes} />
          <DockerUsageSummary docker={overview.docker} />
          <StorageUsageList overview={overview} />
        </>
      )}
    </div>
  );
}
