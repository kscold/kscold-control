export interface MetricPoint {
  at: string;
  cpu: number;
  memory: number;
  disk: number | null;
}

export const METRIC_RETENTION_HOURS = 72;
export const MAX_HISTORY_HOURS = 72;
/** 휴대폰 그래프는 이 정도 점이면 충분하다 */
export const MAX_POINTS = 240;

export function clampHistoryHours(value: unknown): number {
  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0) return 24;
  return Math.min(Math.ceil(hours), MAX_HISTORY_HOURS);
}

function average(values: number[]): number {
  const sum = values.reduce((total, value) => total + value, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

export function downsample(
  samples: readonly {
    at: Date;
    cpu: number;
    memory: number;
    disk: number | null;
  }[],
  maxPoints = MAX_POINTS,
): MetricPoint[] {
  if (samples.length === 0) return [];
  const size = Math.max(1, Math.ceil(samples.length / maxPoints));
  const points: MetricPoint[] = [];
  for (let i = 0; i < samples.length; i += size) {
    const bucket = samples.slice(i, i + size);
    const disks = bucket.map((s) => s.disk).filter((disk) => disk !== null);
    points.push({
      at: bucket[bucket.length - 1].at.toISOString(),
      cpu: average(bucket.map((s) => s.cpu)),
      memory: average(bucket.map((s) => s.memory)),
      disk: disks.length ? average(disks) : null,
    });
  }
  return points;
}
