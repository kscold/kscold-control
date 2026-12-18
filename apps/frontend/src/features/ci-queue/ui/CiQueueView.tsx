import { useState } from 'react';
import { ListOrdered, Loader2, Pause, Play } from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import { Dialog, dialogButtonClass } from '@/shared/ui';
import { useCiQueue, type CiQueueAction } from '../model/useCiQueue';
import type { CiQueueJob, CiQueueJobStatus } from '../model/ci-queue.types';

const STATUS_LABEL: Record<CiQueueJobStatus, string> = {
  waiting: '기다리는 중',
  running: '실행 중',
  succeeded: '성공',
  failed: '실패',
  cancelled: '취소됨',
  interrupted: '중단됨',
};

const STATUS_CLASS: Record<CiQueueJobStatus, string> = {
  waiting: 'text-sky-300',
  running: 'text-amber-300',
  succeeded: 'text-emerald-300',
  failed: 'text-red-300',
  cancelled: 'text-gray-400',
  interrupted: 'text-orange-300',
};

const KIND_LABEL = { ci: '검사·빌드', cd: '배포' } as const;

const CONFIRM: Record<
  CiQueueAction['type'],
  { title: string; body: string; button: string; danger?: boolean }
> = {
  pause: {
    title: '대기열을 멈출까요?',
    body: '지금 실행 중인 작업은 끝까지 진행됩니다. 다음 작업부터 시작하지 않고 기다립니다.',
    button: '일시 정지',
  },
  resume: {
    title: '대기열을 다시 시작할까요?',
    body: '기다리던 작업이 순서대로 다시 시작됩니다.',
    button: '다시 시작',
  },
  cancel: {
    title: '이 작업의 대기를 취소할까요?',
    body: '아직 시작하지 않은 작업만 취소됩니다. 요청한 쪽에서는 실패로 끝납니다.',
    button: '대기 취소',
    danger: true,
  },
  resolve: {
    title: '연락이 끊긴 작업을 정리할까요?',
    body: '실행하던 프로세스가 모두 사라진 작업입니다. 중단됨으로 기록하고 다음 작업이 시작되게 합니다.',
    button: '중단으로 정리',
    danger: true,
  },
};

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatTime(value: string | null) {
  return value ? timeFormat.format(new Date(value)) : '-';
}

function JobLine({
  job,
  action,
  onAction,
}: {
  job: CiQueueJob;
  action?: { type: 'cancel' | 'resolve'; label: string };
  onAction?: (action: CiQueueAction) => void;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-gray-800 bg-gray-900/60 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium text-white">
          {job.position ? `${job.position}번째 · ` : ''}
          {job.service}{' '}
          <span className="text-sm text-gray-400">{KIND_LABEL[job.kind]}</span>
        </p>
        <p className="text-sm text-gray-400">
          <span className={STATUS_CLASS[job.status]}>
            {STATUS_LABEL[job.status]}
          </span>
          {job.lostContact ? ' · 연락 끊김' : ''}
          {job.exitCode !== null && job.status === 'failed'
            ? ` · 종료 코드 ${job.exitCode}`
            : ''}
          {' · 요청 '}
          {formatTime(job.queuedAt)}
          {job.finishedAt ? ` · 끝남 ${formatTime(job.finishedAt)}` : ''}
        </p>
      </div>
      {action && onAction && (
        <button
          type="button"
          className={dialogButtonClass('neutral')}
          onClick={() => onAction({ type: action.type, id: job.id })}
        >
          {action.label}
        </button>
      )}
    </li>
  );
}

/** CI/CD 대기열 화면 — 지금 실행 중인 작업, 기다리는 순서, 최근 기록 */
export function CiQueueView() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission(PERMISSIONS.SYSTEM_WRITE);
  const { data, loading, failed, error, busy, perform } = useCiQueue();
  const [pending, setPending] = useState<CiQueueAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function confirm() {
    if (!pending) return;
    setActionError(null);
    try {
      await perform(pending);
      setPending(null);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : String(reason));
      setPending(null);
    }
  }

  const running = data?.running ?? null;
  const confirmText = pending ? CONFIRM[pending.type] : null;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <ListOrdered className="h-6 w-6" aria-hidden />
            CI/CD 대기열
          </h1>
          <p className="text-sm text-gray-400">
            여러 서비스의 무거운 빌드·배포를 한 번에 하나씩 순서대로 돌립니다.
          </p>
        </div>
        {canManage && data && (
          <button
            type="button"
            className={dialogButtonClass(data.paused ? 'primary' : 'neutral')}
            onClick={() =>
              setPending({ type: data.paused ? 'resume' : 'pause' })
            }
          >
            {data.paused ? (
              <Play className="h-4 w-4" aria-hidden />
            ) : (
              <Pause className="h-4 w-4" aria-hidden />
            )}
            {data.paused ? '다시 시작' : '일시 정지'}
          </button>
        )}
      </header>

      {actionError && (
        <p
          role="alert"
          className="rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300"
        >
          {actionError}
        </p>
      )}
      {failed && !data && (
        <p role="alert" className="text-sm text-red-300">
          {error instanceof Error
            ? error.message
            : '대기열을 불러오지 못했습니다.'}
        </p>
      )}
      {loading && !data && !failed && (
        <p className="flex items-center gap-2 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          불러오는 중
        </p>
      )}

      {data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section aria-labelledby="ci-queue-now" className="space-y-3">
            <h2 id="ci-queue-now" className="text-lg font-semibold text-white">
              지금 상태
            </h2>
            {data.paused && (
              <p className="rounded-lg border border-amber-900/50 bg-amber-950/30 p-3 text-sm text-amber-200">
                일시 정지됨 — 다음 작업을 시작하지 않습니다.
              </p>
            )}
            {running ? (
              <ul className="space-y-2" aria-label="실행 중인 작업">
                <JobLine
                  job={running}
                  action={
                    canManage && running.canResolve
                      ? { type: 'resolve', label: '중단으로 정리' }
                      : undefined
                  }
                  onAction={setPending}
                />
              </ul>
            ) : (
              <p className="text-sm text-gray-400">
                실행 중인 작업이 없습니다.
              </p>
            )}
            {running?.lostContact && !running.canResolve && (
              <p className="text-sm text-orange-300">
                연락이 끊겼지만 프로세스가 아직 살아 있어 기다립니다.
              </p>
            )}

            <h2 className="pt-2 text-lg font-semibold text-white">
              기다리는 순서 ({data.waiting.length})
            </h2>
            {data.waiting.length ? (
              <ol className="space-y-2" aria-label="기다리는 작업">
                {data.waiting.map((job) => (
                  <JobLine
                    key={job.id}
                    job={job}
                    action={
                      canManage
                        ? { type: 'cancel', label: '대기 취소' }
                        : undefined
                    }
                    onAction={setPending}
                  />
                ))}
              </ol>
            ) : (
              <p className="text-sm text-gray-400">기다리는 작업이 없습니다.</p>
            )}
          </section>

          <section aria-labelledby="ci-queue-history" className="space-y-3">
            <h2
              id="ci-queue-history"
              className="text-lg font-semibold text-white"
            >
              최근 기록
            </h2>
            {data.history.length ? (
              <ul className="space-y-2" aria-label="최근 기록">
                {data.history.map((job) => (
                  <JobLine key={job.id} job={job} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">아직 기록이 없습니다.</p>
            )}
          </section>
        </div>
      )}

      <Dialog
        open={confirmText !== null}
        role="alertdialog"
        title={confirmText?.title ?? ''}
        description={confirmText?.body}
        busy={busy}
        onClose={() => setPending(null)}
        footer={
          <>
            <button
              type="button"
              className={dialogButtonClass('neutral')}
              disabled={busy}
              onClick={() => setPending(null)}
            >
              닫기
            </button>
            <button
              type="button"
              className={dialogButtonClass(
                confirmText?.danger ? 'danger' : 'primary',
              )}
              disabled={busy}
              onClick={() => void confirm()}
            >
              {confirmText?.button}
            </button>
          </>
        }
      />
    </div>
  );
}
