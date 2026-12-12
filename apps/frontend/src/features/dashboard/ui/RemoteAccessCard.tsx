import { Globe } from 'lucide-react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { dashboardService } from '../api/dashboard.service';

const STATE_STYLE = {
  ok: { text: 'text-emerald-300', label: '정상' },
  down: { text: 'text-red-300', label: '끊김' },
  unknown: { text: 'text-amber-300', label: '확인 못 함' },
};

export function RemoteAccessCard({
  refreshVersion = 0,
}: {
  refreshVersion?: number;
}) {
  const { data: paths, failed } = usePollingResource(
    dashboardService.getRemoteAccess,
    60_000,
    refreshVersion,
  );

  return (
    <section className="mb-4 border-y border-gray-800 py-3 sm:mb-5">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
        <Globe size={17} className="text-cyan-400" /> 원격 접속
      </h3>
      {failed ? (
        <p role="alert" className="text-sm text-amber-300">
          상태를 불러오지 못했습니다.
        </p>
      ) : !paths ? (
        <p className="text-sm text-gray-400">확인 중…</p>
      ) : paths.length === 0 ? (
        <p className="text-sm text-gray-400">등록된 접속 경로가 없습니다.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-2 lg:grid-cols-3">
          {paths.map((path) => {
            const style = STATE_STYLE[path.state];
            return (
              <li key={path.id} className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-gray-100">{path.label}</span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 text-xs ${style.text}`}
                  >
                    <span
                      className="size-2 rounded-full bg-current"
                      aria-hidden="true"
                    />
                    {style.label}
                  </span>
                </div>
                {path.detail && (
                  <p className="mt-0.5 text-xs text-gray-400">{path.detail}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
