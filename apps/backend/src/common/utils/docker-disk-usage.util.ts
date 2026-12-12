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

const SIZE_UNITS: Record<string, number> = {
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
  PB: 1024 ** 5,
  KIB: 1024,
  MIB: 1024 ** 2,
  GIB: 1024 ** 3,
  TIB: 1024 ** 4,
  PIB: 1024 ** 5,
};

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

function metricKey(type: unknown) {
  switch (type) {
    case 'Images':
      return 'images';
    case 'Containers':
      return 'containers';
    case 'Local Volumes':
      return 'volumes';
    case 'Build Cache':
      return 'buildCache';
  }
}

function validSize(value: string) {
  const normalized = value.trim().toUpperCase();
  if (normalized === '0') return true;
  const match = normalized.match(/^(\d+(?:\.\d+)?)\s*([A-Z]+)$/);
  return !!match && Number.isFinite(Number(match[1]) * SIZE_UNITS[match[2]]);
}

function readCount(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

export function parseDockerSystemDfOutput(stdout: string): DockerStorageUsage {
  const usage = unavailableDockerUsage();
  const collected = new Set<string>();
  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue;
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    if (!row || typeof row !== 'object' || !('Type' in row)) continue;
    const key = metricKey(row.Type);
    if (
      !key ||
      !('Size' in row) ||
      typeof row.Size !== 'string' ||
      !('Reclaimable' in row) ||
      typeof row.Reclaimable !== 'string'
    ) {
      continue;
    }
    const active = readCount('Active' in row ? row.Active : null);
    const totalCount = readCount('TotalCount' in row ? row.TotalCount : null);
    // 정리 후보는 일부 행의 회수량도 사용하지만, 대시보드 합계에는 네 항목이 모두 필요하다.
    usage[key] = {
      size: parseDockerSizeToBytes(row.Size),
      reclaimable: parseDockerReclaimableToBytes(row.Reclaimable),
      active: active ?? 0,
      totalCount: totalCount ?? 0,
    };
    if (
      validSize(row.Size) &&
      validSize(row.Reclaimable.split('(')[0]) &&
      active !== null &&
      totalCount !== null
    ) {
      collected.add(key);
    } else {
      collected.delete(key);
    }
  }

  if (collected.size === 4) {
    usage.collectionState = 'fresh';
    usage.warning = null;
  }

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

  return usage;
}
