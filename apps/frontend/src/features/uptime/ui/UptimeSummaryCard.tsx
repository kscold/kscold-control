import { Link } from 'react-router-dom';
import { Activity, ChevronRight } from 'lucide-react';
import { summarizeMonitors, statusLabel } from '../lib/monitor-status';
import { useServiceMonitors } from '../model/useServiceMonitors';

export function UptimeSummaryCard({
  refreshVersion = 0,
}: {
  refreshVersion?: number;
}) {
  const { data, failed } = useServiceMonitors(refreshVersion);
  if (!failed && !data?.length) return null;

  const { rows, attention, counts, summary } = summarizeMonitors(data ?? []);
  const alert = !failed && attention > 0;
  const tone =
    failed || (!counts.down && (attention || counts.paused))
      ? 'text-amber-300'
      : counts.down
        ? 'text-red-300'
        : 'text-emerald-300';
  const first = rows[0];
  return (
    <Link
      to={alert ? '/uptime?status=attention' : '/uptime'}
      className={`mb-4 flex items-center gap-3 rounded-lg border bg-gray-900 p-3 hover:bg-gray-800 sm:mb-5 sm:p-4 ${tone} ${!failed && counts.down ? 'border-red-400/50' : 'border-gray-800'}`}
    >
      <Activity className="shrink-0" size={20} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">서비스 감시</p>
        <p className="truncate text-sm">
          {failed
            ? '서비스 상태를 불러오지 못했습니다.'
            : alert
              ? `${statusLabel[first.status]}: ${first.monitor.name}${attention > 1 ? ` 외 ${attention - 1}곳 확인 필요` : ''}`
              : summary}
        </p>
      </div>
      <ChevronRight size={17} className="shrink-0 text-gray-400" />
    </Link>
  );
}
