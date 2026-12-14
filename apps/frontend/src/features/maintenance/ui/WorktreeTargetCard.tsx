import { useEffect, useId, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { formatShortDateTime } from '@/shared/lib';
import { Dialog, dialogButtonClass } from '@/shared/ui';
import { worktreeCleanupService } from '../api/worktree-cleanup.service';
import { formatSize } from '../lib/format';
import { summarizePreview } from '../lib/worktree-preview';
import type {
  WorktreeCleanupPreview,
  WorktreeCleanupTargetStatus,
} from '../model/maintenance.types';
import { WorktreePreviewTable } from './WorktreePreviewTable';

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; result: WorktreeCleanupPreview };

interface Props {
  target: WorktreeCleanupTargetStatus;
  canManage: boolean;
  stale: boolean;
  nextRun: string;
  onEdit: () => void;
  onRun: () => Promise<void>;
  onDelete: () => Promise<void>;
}

function RunSummary({ preview }: { preview?: WorktreeCleanupPreview }) {
  const summary = preview && summarizePreview(preview);
  return (
    <>
      {summary && (
        <p>
          전체 미리보기 기준 {summary.remove}개 폴더 ·{' '}
          {formatSize(summary.bytes)}. 검색과 필터는 정리 범위에 영향을 주지
          않습니다.
        </p>
      )}
      {!!preview?.staleRepositories.length && (
        <p className="text-amber-200">
          원격 상태가 갱신되지 않은 저장소가 있습니다.
        </p>
      )}
      <p>
        실행 시 전체 폴더를 다시 검사하므로 결과가 달라질 수 있습니다. .env 같은
        로컬 파일과 복원 방법은 백업으로 남깁니다.
      </p>
    </>
  );
}

const buttonClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-gray-700 px-1 text-xs text-gray-200 hover:bg-gray-800 disabled:opacity-50 min-[360px]:gap-1.5 min-[360px]:px-2 min-[360px]:text-sm';

export function WorktreeTargetCard({
  target,
  canManage,
  stale,
  nextRun,
  onEdit,
  onRun,
  onDelete,
}: Props) {
  const [preview, setPreview] = useState<PreviewState>({ status: 'idle' });
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<'run' | 'delete' | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const resultArea = useRef<HTMLDivElement>(null);
  const previewId = useId();
  const messageId = useId();
  const run = target.lastRun;
  const inspecting = preview.status === 'loading';
  const unavailable = busy || target.running || inspecting || stale;
  const blocked =
    unavailable || preview.status === 'failed' || run?.status === 'running';

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (preview.status !== 'ready' && preview.status !== 'failed') return;
    // 조회 중 다른 대상으로 이동했다면 늦게 온 응답이 초점을 가져가지 않는다.
    if (document.activeElement !== trigger.current) return;
    const bounds = trigger.current?.getBoundingClientRect();
    if (!bounds || bounds.bottom < 0 || bounds.top > window.innerHeight) return;
    resultArea.current?.focus({ preventScroll: true });
    resultArea.current?.scrollIntoView?.({ block: 'start' });
  }, [preview.status]);

  function closePreview() {
    request.current?.abort();
    setPreview({ status: 'idle' });
    trigger.current?.focus({ preventScroll: true });
    trigger.current?.scrollIntoView?.({ block: 'center' });
  }

  async function inspect() {
    if (unavailable) return;
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setPreview({ status: 'loading' });
    try {
      const result = await worktreeCleanupService.preview(
        target.id,
        controller.signal,
      );
      if (!controller.signal.aborted) setPreview({ status: 'ready', result });
    } catch (caught) {
      if (!controller.signal.aborted)
        setPreview({
          status: 'failed',
          message:
            caught instanceof Error ? caught.message : '미리보기 조회 실패',
        });
    }
  }

  async function confirm() {
    if (
      !confirmation ||
      !canManage ||
      unavailable ||
      (confirmation === 'run' && blocked)
    )
      return;
    setBusy(true);
    setError(null);
    setConfirmation(null);
    setPreview({ status: 'idle' });
    // 접수 직후에도 조회 결과가 이전 상태일 수 있어, 대상이 교체되거나 사라질 때까지 잠근다.
    try {
      if (confirmation === 'run') await onRun();
      else await onDelete();
    } catch (caught) {
      setBusy(false);
      setError(
        caught instanceof Error
          ? caught.message
          : '처리 결과를 확인할 수 없습니다.',
      );
    }
  }

  return (
    <article
      aria-label={target.name}
      className="min-w-0 rounded-lg border border-gray-800 bg-gray-900/50 [overflow-wrap:anywhere]"
    >
      <div className="flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="min-w-0 font-mono text-base font-semibold text-white">
              {target.name}
            </h3>
            <span
              className={`text-xs ${target.running ? 'text-sky-300' : target.enabled ? 'text-emerald-300' : 'text-gray-400'}`}
            >
              {target.running
                ? '정리 중'
                : target.enabled
                  ? '자동 정리 사용'
                  : '일시 중지'}
            </span>
          </div>
          {target.description && (
            <p className="mt-1 text-sm text-gray-300">{target.description}</p>
          )}
          <p className="mt-1 font-mono text-xs text-gray-400">
            {target.rootPath}
          </p>
        </div>
        <div className="flex flex-wrap gap-1 min-[360px]:gap-1.5 lg:max-w-[55%] lg:shrink-0 lg:justify-end">
          <button
            type="button"
            ref={trigger}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              if (inspecting) closePreview();
              else void inspect();
            }}
            aria-controls={previewId}
            aria-expanded={preview.status !== 'idle'}
            disabled={!inspecting && unavailable}
            className={buttonClass}
          >
            {inspecting ? (
              <Loader2 size={15} className="animate-spin" />
            ) : preview.status === 'idle' ? (
              <Eye size={15} />
            ) : (
              <RefreshCw size={15} />
            )}
            {inspecting
              ? '조회 취소'
              : preview.status === 'idle'
                ? '미리보기'
                : '다시 확인'}
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setConfirmation('run')}
                disabled={blocked}
                className={`${buttonClass} border-amber-700/60 text-amber-200 hover:bg-amber-950/60`}
              >
                <Play size={14} /> 지금 정리
              </button>
              <button
                type="button"
                title="수정"
                aria-label="수정"
                className={buttonClass}
                onClick={onEdit}
                disabled={unavailable}
              >
                <Pencil size={16} />
              </button>
              <button
                type="button"
                title="정리 대상 삭제"
                aria-label={target.name + ' 삭제'}
                className={`${buttonClass} hover:text-red-300`}
                onClick={() => setConfirmation('delete')}
                disabled={unavailable}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-3 border-y border-gray-800 p-3 text-xs text-gray-400 sm:p-4 xl:grid-cols-4 [&_dd]:mt-1 [&_dd]:text-sm [&_dd]:text-gray-100">
        <div>
          <dt>실행 일정</dt>
          <dd>매일 {target.scheduleTime}</dd>
        </div>
        <div>
          <dt>다음 실행</dt>
          <dd>{nextRun}</dd>
        </div>
        <div>
          <dt>남기는 기준</dt>
          <dd>
            최근 {target.keepRecent}개
            {target.protectUnmerged ? ' + 미병합' : ''}
          </dd>
        </div>
        <div>
          <dt>기준 브랜치</dt>
          <dd className="font-mono">{target.baseRefs.join(', ')}</dd>
        </div>
      </dl>
      <div className="space-y-3 p-3 text-xs leading-5 sm:p-4">
        <p className="text-gray-400">
          {run ? (
            <>
              최근 실행 {formatShortDateTime(run.startedAt)} ·{' '}
              {run.trigger === 'schedule' ? '예약' : '수동'} ·{' '}
              <span
                className={
                  run.status === 'failed' ? 'text-red-300' : 'text-gray-300'
                }
              >
                {run.status === 'running'
                  ? target.running
                    ? '정리 중'
                    : '결과 미확인'
                  : run.message}
              </span>
            </>
          ) : (
            '아직 실행한 적이 없습니다.'
          )}
        </p>
        {busy && <p className="text-sky-300">변경 결과 확인 중</p>}
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
        <div
          ref={resultArea}
          id={previewId}
          tabIndex={-1}
          className="scroll-mt-3"
          hidden={preview.status === 'idle'}
        >
          {inspecting && (
            <p role="status" className="text-sky-300">
              폴더 상태를 확인하고 있습니다.
            </p>
          )}
          {preview.status === 'failed' && (
            <p role="alert" className="text-red-300">
              미리보기 실패 · {preview.message}
            </p>
          )}
          {preview.status === 'ready' && (
            <>
              <WorktreePreviewTable preview={preview.result} />
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 text-sm text-sky-300"
                onClick={closePreview}
              >
                <EyeOff size={15} />
                미리보기 닫기
              </button>
            </>
          )}
        </div>
      </div>
      <Dialog
        open={!!confirmation && canManage}
        role="alertdialog"
        size="sm"
        title={confirmation === 'run' ? '작업 폴더 정리' : '정리 대상 삭제'}
        describedById={messageId}
        onClose={() => setConfirmation(null)}
        footer={
          <>
            <button
              type="button"
              className={dialogButtonClass()}
              onClick={() => setConfirmation(null)}
            >
              취소
            </button>
            <button
              type="button"
              className={dialogButtonClass('danger')}
              disabled={confirmation === 'run' ? blocked : unavailable}
              onClick={() => void confirm()}
            >
              확인
            </button>
          </>
        }
      >
        <div
          id={messageId}
          className="space-y-3 text-sm leading-6 text-gray-300 [overflow-wrap:anywhere]"
        >
          <p>
            <strong className="text-white">{target.name}</strong>{' '}
            {confirmation === 'run'
              ? '작업 폴더를 지금 정리할까요?'
              : '정리 대상을 삭제할까요?'}
          </p>
          {confirmation === 'run' ? (
            <RunSummary
              preview={preview.status === 'ready' ? preview.result : undefined}
            />
          ) : (
            <p>설정과 이력만 지워지고 작업 폴더와 백업은 그대로 남습니다.</p>
          )}
          {stale && (
            <p className="text-red-300">현재 설정을 확인할 수 없습니다.</p>
          )}
        </div>
      </Dialog>
    </article>
  );
}
