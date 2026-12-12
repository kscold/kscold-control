import { useEffect } from 'react';
import { Clock3, RefreshCw } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { homeRoute } from '@/shared/lib/home-route';
import { useAuthStore } from '@/shared/model';

export function PendingApprovalPage() {
  const { user, validateToken, isValidating } = useAuthStore();
  const path = user ? homeRoute(user) : '/pending';

  useEffect(() => {
    if (path !== '/pending') return;
    // 첫 진입 검증은 상위 경로가 맡는다. 숨겨진 탭은 돌아온 시점에 곧바로 확인한다.
    const check = () => {
      if (
        document.visibilityState === 'visible' &&
        !useAuthStore.getState().isValidating
      )
        void validateToken();
    };
    const timer = window.setInterval(check, 15_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [path, validateToken]);

  if (path !== '/pending') return <Navigate to={path} replace />;

  return (
    <div className="flex h-full flex-col overflow-auto bg-gray-950 p-5 sm:p-8">
      <section className="m-auto w-full max-w-md">
        <Clock3 size={28} className="mb-4 text-amber-300" />
        <h2 className="text-xl font-semibold text-white sm:text-2xl">
          관리자 승인 대기 중
        </h2>
        <p className="mt-2 text-sm text-gray-300">{user?.email}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-gray-800 pt-5">
          <button
            type="button"
            disabled={isValidating}
            onClick={() => void validateToken()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 text-sm font-semibold text-gray-950 hover:bg-amber-300 disabled:opacity-70"
          >
            <RefreshCw
              size={16}
              className={isValidating ? 'motion-safe:animate-spin' : ''}
            />
            승인 상태 확인
          </button>
          <p role="status" className="text-xs text-gray-400">
            {isValidating ? '확인 중…' : '15초마다 자동 확인'}
          </p>
        </div>
      </section>
    </div>
  );
}
