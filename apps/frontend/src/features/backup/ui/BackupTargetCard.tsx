import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Database,
  History,
  Loader2,
  Pencil,
  Play,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatBytes } from '@/shared/lib';
import {
  backupState,
  buildRestoreCommand,
  describeRunOrigin,
  formatRelativeTime,
  formatRunDuration,
} from '../lib/backup-format';
import type { BackupTargetStatus } from '../model/backup.types';

interface BackupTargetCardProps {
  target: BackupTargetStatus;
  now: Date;
  formatDate: (value: string) => string;
  canManage: boolean;
  busy: boolean;
  onRun: (target: BackupTargetStatus) => void;
  onEdit: (target: BackupTargetStatus) => void;
  onDelete: (target: BackupTargetStatus) => void;
  onToggleEnabled: (target: BackupTargetStatus) => void;
  onHistory: (button: HTMLButtonElement) => void;
}

export function BackupTargetCard({
  target,
  now,
  formatDate,
  canManage,
  busy,
  onRun,
  onEdit,
  onDelete,
  onToggleEnabled,
  onHistory,
}: BackupTargetCardProps) {
  const [archivesOpen, setArchivesOpen] = useState(false);
  const totalBytes = target.archives.reduce(
    (sum, archive) => sum + archive.sizeBytes,
    0,
  );
  const latestArchive = target.archives[0];
  const run = target.lastRun;
  const state = backupState(target);
  const running = state === 'running';
  const duration = run ? formatRunDuration(run.startedAt, run.finishedAt) : '';

  return (
    <article
      aria-label={target.name}
      className="min-w-0 rounded-lg border border-gray-800 bg-gray-900/60 text-sm [overflow-wrap:anywhere]"
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-2 px-3 py-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex min-w-0 items-start gap-2">
            <Database size={16} className="mt-0.5 shrink-0 text-emerald-400" />
            <h3 className="min-w-0 font-mono text-sm font-semibold text-white sm:text-base">
              {target.name}
            </h3>
          </div>
          {target.description && (
            <p className="mt-1 text-xs leading-5 text-gray-400">
              {target.description}
            </p>
          )}
        </div>
        <div className="flex min-w-0 items-start justify-between gap-2 lg:col-start-1">
          <div className="min-w-0 text-xs leading-5 text-gray-400">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {running ? (
                <span className="inline-flex items-center gap-1 font-medium text-sky-300">
                  <Loader2 size={14} className="animate-spin" />
                  백업 중
                </span>
              ) : state === 'failed' ? (
                <span className="inline-flex items-center gap-1 font-medium text-rose-300">
                  <XCircle size={14} />
                  최근 실패
                </span>
              ) : state === 'unknown' ? (
                <span className="font-medium text-amber-300">결과 미확인</span>
              ) : run ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                  <CheckCircle2 size={14} />
                  최근 성공
                </span>
              ) : (
                <span>아직 실행한 적이 없습니다.</span>
              )}
              {run && (!running || run.status === 'running') && (
                <>
                  <time dateTime={run.startedAt}>
                    {formatDate(run.startedAt)}
                  </time>
                  {duration && <span>{duration}</span>}
                  {run.archiveSizeBytes !== null && (
                    <span>{formatBytes(run.archiveSizeBytes)}</span>
                  )}
                  <span>{describeRunOrigin(run)}</span>
                </>
              )}
            </div>
            {!running && state !== 'unknown' && run?.message && (
              <p
                className={
                  state === 'failed' ? 'text-rose-300' : 'text-gray-400'
                }
              >
                {run.message}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={target.name + ' 이력 보기'}
            onClick={(event) => onHistory(event.currentTarget)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-xs text-emerald-300 hover:bg-gray-800 hover:text-white"
          >
            <History size={15} />
            이력
          </button>
        </div>
        {canManage && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <button
              type="button"
              role="switch"
              aria-checked={target.enabled}
              aria-label={target.name + ' 예약 백업 사용'}
              title="예약 백업 사용"
              disabled={busy}
              onClick={() => onToggleEnabled(target)}
              className="grid size-11 place-items-center disabled:opacity-50"
            >
              <span
                className={`relative h-6 w-11 rounded-full transition ${target.enabled ? 'bg-emerald-600' : 'bg-gray-700'}`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${target.enabled ? 'left-[22px]' : 'left-0.5'}`}
                />
              </span>
            </button>
            <button
              type="button"
              disabled={busy || target.running}
              onClick={() => onRun(target)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-600/60 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
            >
              {target.running ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Play size={15} />
              )}
              지금 실행
            </button>
            <button
              type="button"
              aria-label="수정"
              title="수정"
              disabled={busy}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                onEdit(target);
              }}
              className="grid size-11 place-items-center rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-50"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              aria-label={target.name + ' 삭제'}
              title="삭제"
              disabled={busy || target.running}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                onDelete(target);
              }}
              className="grid size-11 place-items-center rounded-lg text-gray-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-gray-800 px-3 py-2 text-xs leading-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] sm:px-4">
        <div className="min-w-0 sm:order-2">
          <dt className="text-gray-400">
            예약 ·{' '}
            <span
              className={target.enabled ? 'text-emerald-300' : 'text-gray-400'}
            >
              {target.enabled ? '사용 중' : '일시 중지'}
            </span>
          </dt>
          <dd className="flex flex-wrap gap-x-2 text-gray-200">
            <span>매일 {target.scheduleTime}</span>
            <span>{target.retentionDays}일</span>
            <span className="text-gray-400">보관</span>
          </dd>
        </div>
        <div className="min-w-0 sm:order-3">
          <dt className="text-gray-400">다음 실행</dt>
          <dd className="flex flex-wrap gap-x-1 text-gray-200">
            {target.nextRunAt ? (
              <>
                <time dateTime={target.nextRunAt}>
                  {formatDate(target.nextRunAt)}
                </time>
                <span className="text-gray-400">
                  {formatRelativeTime(target.nextRunAt, now)}
                </span>
              </>
            ) : target.enabled ? (
              '시각 미확인'
            ) : (
              '예약 없음'
            )}
          </dd>
        </div>
        <div className="col-span-2 min-w-0 sm:order-1 sm:col-span-1">
          <dt className="flex items-center gap-1.5 text-gray-400">
            접속 위치{' '}
            <span>
              {target.engine === 'mongodb' ? 'MongoDB' : target.engine}
            </span>
          </dt>
          <dd className="font-mono text-gray-300">
            {target.connectionSummary}
            {target.networkContainer && (
              <span className="block text-gray-400">
                {target.networkContainer} 컨테이너 안에서 접속
              </span>
            )}
          </dd>
        </div>
      </dl>
      <div className="border-t border-gray-800">
        <button
          type="button"
          onClick={() => setArchivesOpen((open) => !open)}
          aria-expanded={archivesOpen}
          className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs text-gray-400 hover:text-white sm:px-5"
        >
          <span>
            보관 중인 백업{' '}
            <span className="font-medium text-gray-200">
              {target.archives.length
                ? target.archives.length + '개'
                : '조회된 파일 없음'}
            </span>
            {target.archives.length > 0 && (
              <span className="ml-1.5 text-gray-500">
                · {formatBytes(totalBytes)}
              </span>
            )}
          </span>
          <ChevronDown
            size={15}
            className={`shrink-0 transition-transform ${
              archivesOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {archivesOpen && (
          <div className="space-y-3 px-4 pb-4 sm:px-5">
            {target.archives.length === 0 ? (
              <p className="rounded-lg border border-dashed border-gray-800 px-3 py-4 text-center text-xs text-gray-500">
                조회된 백업 파일이 없습니다.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-gray-800 rounded-lg border border-gray-800">
                  {target.archives.map((archive) => (
                    <li
                      key={archive.name}
                      className="flex flex-col gap-1 px-3 py-2 text-xs sm:flex-row sm:items-center sm:gap-4"
                    >
                      <span className="w-32 shrink-0 text-gray-200">
                        {formatDate(archive.takenAt)}
                      </span>
                      <span className="w-20 shrink-0 text-gray-400">
                        {formatBytes(archive.sizeBytes)}
                      </span>
                      <span
                        className="min-w-0 font-mono text-xs text-gray-400 [overflow-wrap:anywhere]"
                        title={archive.path}
                      >
                        {archive.path}
                      </span>
                    </li>
                  ))}
                </ul>
                {latestArchive && (
                  <details className="rounded-lg border border-gray-800 bg-gray-950/60 px-3 py-2 text-xs text-gray-400">
                    <summary className="cursor-pointer select-none text-gray-300">
                      복원 방법
                    </summary>
                    <p className="mt-2 leading-5">
                      가장 최근 백업을 되돌리는 명령입니다. 복원할 곳의 접속 URI
                      를 <code className="font-mono">MONGODB_URI</code>{' '}
                      환경변수로 준 뒤 서버에서 실행하세요.
                    </p>
                    <pre className="mt-2 overflow-x-auto rounded-md bg-black/40 p-2 font-mono text-[11px] leading-5 text-gray-300">
                      {buildRestoreCommand(
                        latestArchive.path,
                        target.dumpImage,
                      )}
                    </pre>
                  </details>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
