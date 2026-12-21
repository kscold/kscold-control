import type {
  DockerStorageMetric,
  DockerStorageUsage,
} from '../../system/domain/types/system-info.type';

const EMPTY_METRIC: DockerStorageMetric = {
  size: 0,
  reclaimable: 0,
  active: 0,
  totalCount: 0,
};

/**
 * Docker CLI 는 크기를 1000 단위(kB·MB·GB)로 쓴다(예: 8615221464 바이트 → "8.615GB").
 * KiB·MiB·GiB 처럼 i 가 붙은 값만 1024 단위다. 둘을 섞으면 GB 값이 7% 넘게 부풀어
 * 실제 디스크(df·statfs) 바이트와 비교가 어긋난다.
 */
const SIZE_UNITS: Record<string, number> = {
  B: 1,
  KB: 1000,
  MB: 1000 ** 2,
  GB: 1000 ** 3,
  TB: 1000 ** 4,
  PB: 1000 ** 5,
  KIB: 1024,
  MIB: 1024 ** 2,
  GIB: 1024 ** 3,
  TIB: 1024 ** 4,
  PIB: 1024 ** 5,
};

/** 컨테이너가 이 상태이면 Docker 도 "사용 중"으로 센다 */
const ACTIVE_CONTAINER_STATES = new Set(['running', 'paused', 'restarting']);

/** 실행·일시정지·재시작 중이 아니면 꺼진 컨테이너로 본다(Docker 의 회수 가능 기준과 같다) */
export function isActiveContainerState(state: string | undefined): boolean {
  return ACTIVE_CONTAINER_STATES.has(state ?? '');
}

/** `docker system df -v --format '{{json .}}'` 출력 중 쓰는 필드 */
export interface DockerSystemDfJson {
  Images?: Array<{
    ID?: string;
    Repository?: string;
    Tag?: string;
    Size?: string;
    SharedSize?: string;
    UniqueSize?: string;
    Containers?: string;
  }> | null;
  Containers?: Array<{
    ID?: string;
    Names?: string;
    Image?: string;
    State?: string;
    Status?: string;
    Size?: string;
    LocalVolumes?: string;
  }> | null;
  Volumes?: Array<{
    Name?: string;
    Size?: string;
    Links?: string;
    Labels?: string;
  }> | null;
  BuildCache?: Array<{
    ID?: string;
    CacheType?: string;
    Size?: string;
    InUse?: string;
    Shared?: string;
    LastUsedSince?: string;
    UsageCount?: string;
  }> | null;
}

export function parseDockerSizeToBytes(value: string): number {
  const normalized = value.trim().toUpperCase();
  if (!normalized || normalized === '0' || normalized === '0B') return 0;

  const match = normalized.match(/^([\d.]+)\s*([A-Z]+)$/);
  if (!match) return 0;

  const amount = parseFloat(match[1]);
  const unit = match[2];
  const multiplier = SIZE_UNITS[unit];
  if (!multiplier || Number.isNaN(amount)) return 0;

  return Math.round(amount * multiplier);
}

/** `120MB (virtual 1GB)`·`1.2GB (87%)`처럼 괄호가 붙은 값에서 앞의 크기만 읽는다 */
export function parseDockerReclaimableToBytes(value: string): number {
  return parseDockerSizeToBytes(value.split('(')[0] || '0B');
}

export function unavailableDockerUsage(): DockerStorageUsage {
  return {
    total: 0,
    reclaimable: 0,
    storageLabel: 'Docker',
    storagePath: null,
    storagePathSize: 0,
    lastCollectedAt: null,
    collectionState: 'unavailable',
    warning: 'Docker 엔진 사용량을 수집하지 못했습니다.',
    images: { ...EMPTY_METRIC },
    containers: { ...EMPTY_METRIC },
    volumes: { ...EMPTY_METRIC },
    buildCache: { ...EMPTY_METRIC },
  };
}

/** `docker system df -v --format '{{json .}}'` 출력을 읽는다. 모양이 다르면 null */
export function parseDockerSystemDfJson(
  stdout: string,
): DockerSystemDfJson | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  const json = parsed as Record<string, unknown>;
  const required = ['Images', 'Containers', 'Volumes'];
  if (required.some((key) => !(key in json))) return null;
  const listOrEmpty = (value: unknown) =>
    value === null || value === undefined || Array.isArray(value);
  if (
    ![...required, 'BuildCache'].every((key) => listOrEmpty(json[key])) ||
    [...required, 'BuildCache'].some((key) =>
      ((json[key] as unknown[] | null | undefined) ?? []).some(
        (row) => !row || typeof row !== 'object',
      ),
    )
  ) {
    return null;
  }
  return json as DockerSystemDfJson;
}

/** 크기 문자열을 바이트로 읽는다. 못 읽는 값(N/A 등)은 0으로 본다 */
function bytes(value: string | undefined): number {
  return parseDockerReclaimableToBytes(value ?? '0B');
}

function sum<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((total, row) => total + pick(row), 0);
}

/**
 * 상세 목록으로 항목별 사용량을 직접 센다.
 *
 * containerd 이미지 저장소를 쓰는 엔진에서는 `docker system df` 요약의 이미지 크기가
 * 실제보다 두 배 가까이 나오고, 컨테이너가 쓰는 이미지까지 회수 가능으로 센다.
 * 그래서 요약 행은 쓰지 않고 이미지·컨테이너·볼륨·빌드 캐시 목록에서 다시 계산한다.
 * 쓰는지 알 수 없는 값(-1, N/A)은 회수 가능에서 빼서 지울 수 있는 양을 부풀리지 않는다.
 */
export function summarizeDockerDiskUsage(
  json: DockerSystemDfJson,
): DockerStorageUsage {
  const usage = unavailableDockerUsage();
  const images = json.Images ?? [];
  const containers = json.Containers ?? [];
  const volumes = json.Volumes ?? [];
  const buildCache = json.BuildCache ?? [];

  const imageBytes = (image: (typeof images)[number]) =>
    bytes(image.UniqueSize ?? image.Size);
  const unusedImages = images.filter((image) => image.Containers === '0');
  usage.images = {
    // 공유 레이어는 이미지마다 겹쳐 잡히므로 가장 큰 공유분만 한 번 더한다(추정치).
    size:
      sum(images, imageBytes) +
      Math.max(0, ...images.map((image) => bytes(image.SharedSize))),
    reclaimable: sum(unusedImages, imageBytes),
    active: images.length - unusedImages.length,
    totalCount: images.length,
  };

  const stopped = containers.filter(
    (container) => !isActiveContainerState(container.State),
  );
  usage.containers = {
    size: sum(containers, (container) => bytes(container.Size)),
    reclaimable: sum(stopped, (container) => bytes(container.Size)),
    active: containers.length - stopped.length,
    totalCount: containers.length,
  };

  const unlinked = volumes.filter((volume) => volume.Links === '0');
  usage.volumes = {
    size: sum(volumes, (volume) => bytes(volume.Size)),
    reclaimable: sum(unlinked, (volume) => bytes(volume.Size)),
    active: volumes.length - unlinked.length,
    totalCount: volumes.length,
  };

  // 다른 빌더와 함께 쓰는 캐시는 Docker 도 크기와 회수 가능에서 뺀다.
  const ownCache = buildCache.filter((entry) => entry.Shared !== 'true');
  usage.buildCache = {
    size: sum(ownCache, (entry) => bytes(entry.Size)),
    reclaimable: sum(
      ownCache.filter((entry) => entry.InUse !== 'true'),
      (entry) => bytes(entry.Size),
    ),
    active: buildCache.filter((entry) => entry.InUse === 'true').length,
    totalCount: buildCache.length,
  };

  usage.total =
    usage.images.size +
    usage.containers.size +
    usage.volumes.size +
    usage.buildCache.size;
  usage.reclaimable =
    usage.images.reclaimable +
    usage.containers.reclaimable +
    usage.volumes.reclaimable +
    usage.buildCache.reclaimable;
  usage.collectionState = 'fresh';
  usage.warning = null;
  return usage;
}
