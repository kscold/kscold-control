import { useCallback, useMemo, useState } from 'react';
import { FolderX, Loader2, Plus, RefreshCw } from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import { worktreeCleanupService } from '../api/worktree-cleanup.service';
import { useWorktreeCleanup } from '../model/useWorktreeCleanup';
import type { WorktreeCleanupTargetStatus } from '../model/maintenance.types';
import { WorktreeCleanupFormModal } from './WorktreeCleanupFormModal';
import { WorktreeTargetCard } from './WorktreeTargetCard';
import { WorktreeRunHistory } from './WorktreeRunHistory';

type Notice = {
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
};
const NOTICE_CLASS: Record<Notice['tone'], string> = {
  success: 'border-emerald-400 bg-emerald-950/30 text-emerald-200',
  error: 'border-red-400 bg-red-950/30 text-red-200',
  info: 'border-sky-400 bg-sky-950/30 text-sky-200',
  warning: 'border-amber-400 bg-amber-950/30 text-amber-200',
};

export function WorktreeCleanupView() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission(PERMISSIONS.SYSTEM_WRITE);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [formTarget, setFormTarget] = useState<
    WorktreeCleanupTargetStatus | null | undefined
  >(undefined);

  const onRunFinished = useCallback((target: WorktreeCleanupTargetStatus) => {
    const run = target.lastRun;
    if (!run || run.status === 'running') return;
    const partial = run.kept.some((item) =>
      item.reasons.includes('inspection-failed'),
    );
    setNotice({
      tone: run.status === 'failed' ? 'error' : partial ? 'warning' : 'success',
      message: `${target.name}: ${run.message}${partial ? ' · 확인 실패 포함' : ''}`,
    });
  }, []);
  const {
    overview,
    history,
    targetId,
    setTargetId,
    runs,
    refresh,
    markRunning,
  } = useWorktreeCleanup(onRunFinished);
  const items = overview.data?.items ?? [];
  const timeZone = overview.data?.timeZone ?? 'Asia/Seoul';
  const schedule = useMemo(
    () =>
      new Intl.DateTimeFormat('ko-KR', {
        timeZone,
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [timeZone],
  );

  async function handleRun(target: WorktreeCleanupTargetStatus) {
    const run = await worktreeCleanupService.run(target.id);
    markRunning(target.id, run.id);
    setNotice({
      tone: 'info',
      message: `${target.name} 정리를 시작했습니다. 완료 결과를 기다리고 있습니다.`,
    });
    await refresh();
  }

  async function handleDelete(target: WorktreeCleanupTargetStatus) {
    await worktreeCleanupService.removeTarget(target.id);
    setNotice({
      tone: 'info',
      message: `${target.name} 정리 대상을 삭제했습니다.`,
    });
    await refresh();
  }

  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-white sm:text-2xl">
            <FolderX size={22} aria-hidden="true" className="text-amber-300" />
            작업 폴더 정리
          </h1>
          {overview.data && (
            <p className="mt-1 text-xs text-gray-400">
              대상 {items.length}개 · 일정 {timeZone} 기준
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={overview.loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 text-sm text-gray-200 hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              aria-hidden="true"
              className={overview.loading ? 'animate-spin' : ''}
            />
            새로고침
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setFormTarget(null)}
              disabled={overview.failed}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              <Plus size={16} aria-hidden="true" />
              대상 추가
            </button>
          )}
        </div>
      </div>

      {overview.failed && (
        <div
          role="alert"
          className="border-l-2 border-red-400 bg-red-950/30 px-3 py-2 text-sm text-red-200"
        >
          {overview.data
            ? '이전 대상 목록입니다.'
            : '정리 대상을 불러오지 못했습니다.'}{' '}
          {overview.error instanceof Error && overview.error.message}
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
      {!overview.data && overview.loading && (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
          <Loader2 size={22} aria-hidden="true" className="animate-spin" />
          정리 대상 조회 중
        </p>
      )}
      {overview.data && (
        <section aria-label="정리 대상" className="space-y-3">
          {!overview.failed && items.length === 0 && (
            <p className="py-8 text-center text-sm text-gray-400">
              등록된 정리 대상이 없습니다.
            </p>
          )}
          {/* 설정이나 실행이 바뀌면 이전 판단과 확인창을 함께 폐기한다. */}
          {items.map((target) => (
            <WorktreeTargetCard
              key={[
                target.id,
                target.updatedAt,
                target.running,
                target.lastRun?.id,
                target.lastRun?.status,
              ].join(':')}
              target={target}
              canManage={canManage}
              stale={overview.failed}
              nextRun={
                target.nextRunAt &&
                Number.isFinite(Date.parse(target.nextRunAt))
                  ? schedule.format(new Date(target.nextRunAt))
                  : target.enabled
                    ? '시각 미확인'
                    : '예약 없음'
              }
              onEdit={() => setFormTarget(target)}
              onRun={() => handleRun(target)}
              onDelete={() => handleDelete(target)}
            />
          ))}
        </section>
      )}
      <WorktreeRunHistory
        targets={items}
        targetId={targetId}
        onTargetChange={setTargetId}
        runs={runs}
        loading={history.loading}
        error={
          history.failed
            ? history.error instanceof Error
              ? history.error.message
              : '이력 조회 실패'
            : null
        }
        onRetry={() => void history.reload()}
      />
      {canManage && formTarget !== undefined && (
        <WorktreeCleanupFormModal
          target={formTarget}
          timeZone={timeZone}
          onClose={() => setFormTarget(undefined)}
          onCreate={async (input) => {
            await worktreeCleanupService.createTarget(input);
            setNotice({
              tone: 'success',
              message: `${input.name} 정리 대상을 등록했습니다.`,
            });
            await refresh();
          }}
          onUpdate={async (id, input) => {
            const target = await worktreeCleanupService.updateTarget(id, input);
            setNotice({
              tone: 'success',
              message: `${target.name} 설정을 저장했습니다.`,
            });
            await refresh();
          }}
        />
      )}
    </div>
  );
}
