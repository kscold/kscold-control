import type { ServiceMonitor } from '../model/uptime.types';

const PRIORITY = { down: 0, retrying: 1, unknown: 2, up: 3, paused: 4 };
export type DisplayStatus = keyof typeof PRIORITY;

export const statusLabel = {
  down: '끊김',
  retrying: '재확인 중',
  unknown: '확인 중',
  up: '정상',
  paused: '감시 중지',
};

function displayStatus(monitor: ServiceMonitor): DisplayStatus {
  if (!monitor.enabled) return 'paused';
  if (monitor.state === 'down') return 'down';
  // 서버는 연속 실패 전까지 이전 상태를 유지하므로 마지막 실패를 정상으로 표시하지 않는다.
  const last = monitor.recent[monitor.recent.length - 1];
  if (last?.ok === false || monitor.lastError) return 'retrying';
  if (!monitor.lastCheckedAt) return 'unknown';
  return monitor.state;
}

export function summarizeMonitors(monitors: ServiceMonitor[]) {
  const rows = monitors
    .map((monitor) => ({ monitor, status: displayStatus(monitor) }))
    .sort((a, b) => PRIORITY[a.status] - PRIORITY[b.status]);
  const counts = { down: 0, retrying: 0, unknown: 0, up: 0, paused: 0 };
  for (const row of rows) counts[row.status]++;
  const attention = counts.down + counts.retrying + counts.unknown;
  const total = rows.length;
  let summary = '감시하는 주소가 없습니다.';
  if (total > 0) {
    const first = rows[0].status;
    if (counts.up === total) summary = `${total}곳 모두 정상`;
    else if (attention)
      summary = `${total}곳 중 ${counts[first]}곳 ${statusLabel[first]}`;
    else summary = `정상 ${counts.up}곳 · 감시 중지 ${counts.paused}곳`;
  }
  return { rows, counts, attention, summary };
}
