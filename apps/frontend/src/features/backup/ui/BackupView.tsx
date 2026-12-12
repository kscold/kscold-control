import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DatabaseBackup,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  History,
} from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { formatBytes } from '@/shared/lib';
import { usePermissions, useModalStore } from '@/shared/model';
import { backupState, createBackupDateFormatter } from '../lib/backup-format';
import { ALL_TARGETS, useBackupManagement } from '../model/useBackupManagement';
import type {
  BackupTargetStatus,
  CreateBackupTargetInput,
  UpdateBackupTargetInput,
} from '../model/backup.types';
import { BackupRunHistory } from './BackupRunHistory';
import { BackupSummary } from './BackupSummary';
import { BackupTargetCard } from './BackupTargetCard';
import { BackupTargetFormModal } from './BackupTargetFormModal';

type Notice = { tone: 'success' | 'error' | 'info'; message: string };

const NOTICE_CLASS: Record<Notice['tone'], string> = {
  success: 'border-emerald-900/50 bg-emerald-950/30 text-emerald-200',
  error: 'border-red-900/50 bg-red-950/30 text-red-300',
  info: 'border-sky-900/50 bg-sky-950/30 text-sky-200',
};

const NOTICE_DURATION_MS = 6_000;

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 백업 관리 화면 — 대상 목록, 등록·수정·삭제, 수동 실행, 실행 이력 */
export function BackupView() {
  const { hasPermission } = usePermissions();
  const { showConfirm } = useModalStore();
  const canManage = hasPermission(PERMISSIONS.BACKUP_MANAGE);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BackupTargetStatus | null>(null);
  const [busyTargets, setBusyTargets] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState('');
  const [state, setState] = useState('all');
  const [status, setStatus] = useState('all');
  const historySection = useRef<HTMLElement>(null);
  const targetsHeading = useRef<HTMLHeadingElement>(null);
  const previousButton = useRef<HTMLButtonElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const notify = useCallback((next: Notice) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice(next);
    noticeTimerRef.current = window.setTimeout(
      () => setNotice(null),
      NOTICE_DURATION_MS,
    );
  }, []);

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    },
    [],
  );

  const handleRunFinished = useCallback(
    (target: BackupTargetStatus) => {
      const run = target.lastRun;
      if (!run || run.status === 'running') return;
      notify(
        run.status === 'failed'
          ? { tone: 'error', message: `${target.name}: ${run.message}` }
          : {
              tone: 'success',
              message: `${target.name} 백업을 완료했습니다${
                run.archiveSizeBytes !== null
                  ? ` (${formatBytes(run.archiveSizeBytes)})`
                  : ''
              }.`,
            },
      );
    },
    [notify],
  );

  const {
    overview,
    runs,
    runFilter,
    setRunFilter,
    loading,
    error,
    refresh,
    updatedAt,
    retryOverview,
    historyError,
    historyLoading,
    retryHistory,
    limit,
    setLimit,
    createTarget,
    updateTarget,
    removeTarget,
    runTarget,
  } = useBackupManagement({ onRunFinished: handleRunFinished });

  const items = overview?.items ?? [];
  const timeZone = overview?.timeZone ?? 'Asia/Seoul';
  const formatDate = useMemo(
    () => createBackupDateFormatter(timeZone),
    [timeZone],
  );
  const now = useMemo(() => new Date(updatedAt ?? Date.now()), [updatedAt]);
  const query = search.trim().toLowerCase();
  const visible = items.filter((target) => {
    if (
      state === 'paused'
        ? target.enabled
        : state !== 'all' && backupState(target) !== state
    )
      return false;
    return [target.name, target.description, target.connectionSummary].some(
      (value) => value.toLowerCase().includes(query),
    );
  });

  const openHistory = (button: HTMLButtonElement, id = ALL_TARGETS) => {
    previousButton.current = button;
    setRunFilter(id);
    setStatus('all');
    requestAnimationFrame(() => {
      historySection.current?.focus({ preventScroll: true });
      historySection.current?.scrollIntoView?.({ block: 'start' });
    });
  };

  function returnToTargets() {
    const target = previousButton.current?.isConnected
      ? previousButton.current
      : targetsHeading.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'center' });
  }

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (target: BackupTargetStatus) => {
    setEditing(target);
    setFormOpen(true);
  };

  /** 대상 하나에 대한 요청을 보내는 동안 그 카드의 버튼을 잠근다. */
  const withBusyTarget = async (
    target: BackupTargetStatus,
    action: () => Promise<void>,
  ) => {
    setBusyTargets((current) => new Set(current).add(target.id));
    try {
      await action();
    } catch (caught) {
      notify({ tone: 'error', message: toMessage(caught) });
    } finally {
      setBusyTargets((current) => {
        const next = new Set(current);
        next.delete(target.id);
        return next;
      });
    }
  };

  const handleRun = (target: BackupTargetStatus) =>
    withBusyTarget(target, async () => {
      const accepted = await runTarget(target.id);
      if (accepted.status === 'running') {
        notify({
          tone: 'info',
          message: `${target.name} 백업을 시작했습니다. 끝나면 결과를 알려드립니다.`,
        });
      } else {
        handleRunFinished({ ...target, lastRun: accepted });
      }
      await refresh();
    });

  const handleToggleEnabled = (target: BackupTargetStatus) =>
    withBusyTarget(target, async () => {
      await updateTarget(target.id, { enabled: !target.enabled });
      notify({
        tone: 'info',
        message: target.enabled
          ? `${target.name} 예약 백업을 일시 중지했습니다.`
          : `${target.name} 예약 백업을 다시 켰습니다.`,
      });
    });

  const handleDelete = (target: BackupTargetStatus) => {
    showConfirm(
      `${target.name} 대상을 삭제할까요?\n\n설정과 실행 이력이 지워지고 예약 백업이 멈춥니다.\n이미 만든 백업 파일${target.archives.length ? ` ${target.archives.length}개는` : '은'} 서버에 그대로 남습니다.`,
      () => {
        void withBusyTarget(target, async () => {
          await removeTarget(target.id);
          notify({
            tone: 'info',
            message: `${target.name} 대상을 삭제했습니다.`,
          });
        });
      },
      '백업 대상 삭제',
    );
  };

  const handleCreate = async (input: CreateBackupTargetInput) => {
    await createTarget(input);
    notify({
      tone: 'success',
      message:
        input.enabled === false
          ? `${input.name} 대상을 일시 중지 상태로 등록했습니다.`
          : `${input.name} 대상을 등록했습니다. 다음 예약 시각부터 백업합니다.`,
    });
  };

  const handleUpdate = async (id: string, input: UpdateBackupTargetInput) => {
    const target = await updateTarget(id, input);
    notify({ tone: 'success', message: `${target.name} 설정을 저장했습니다.` });
  };

  return (
    <div className="h-full overflow-y-auto bg-gray-950 p-3 sm:p-5 [container-type:size]">
      <div className="mb-3 flex items-center justify-between gap-1">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 whitespace-nowrap text-lg font-bold text-white sm:text-2xl">
            <DatabaseBackup size={22} className="shrink-0 text-emerald-400" />
            백업 관리
          </h1>
          <p className="mt-1 flex flex-wrap gap-x-1.5 text-[11px] text-gray-400 sm:text-xs">
            <span>{timeZone}</span>
            {updatedAt !== null && <span>{formatDate(updatedAt)} 기준</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={refresh}
            aria-label="새로고침"
            title="새로고침"
            disabled={loading}
            className="grid size-11 place-items-center rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-60"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          {canManage && (
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                openCreate();
              }}
              className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-500 sm:px-3 sm:text-sm"
            >
              <Plus size={16} />
              대상 추가
            </button>
          )}
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center justify-between gap-x-2 border-l-2 border-amber-400 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
        >
          <p className="[overflow-wrap:anywhere]">
            {error}
            {overview && ' · 이전 조회 결과입니다.'}
          </p>
          <button
            type="button"
            onClick={retryOverview}
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-1.5 text-xs hover:text-white"
          >
            <RefreshCw size={14} />
            현황 다시 시도
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className={`sticky top-0 z-10 mb-3 border px-3 py-2 text-sm backdrop-blur [overflow-wrap:anywhere] ${NOTICE_CLASS[notice.tone]}`}
        >
          {notice.message}
        </div>
      )}
      {!overview && loading && (
        <div className="flex items-center justify-center py-10">
          <Loader2
            size={22}
            aria-label="백업 현황 조회 중"
            className="animate-spin text-gray-400"
          />
        </div>
      )}
      <div className="space-y-5">
        <section className="space-y-2" aria-label="백업 대상">
          {overview && items.length > 0 && (
            <BackupSummary items={items} now={now} formatDate={formatDate} />
          )}
          <div className="flex items-center justify-between gap-2">
            <h2
              tabIndex={-1}
              ref={targetsHeading}
              className="flex items-center gap-2 text-base font-semibold text-white outline-none"
            >
              백업 대상
              {overview && (
                <span
                  className="text-xs font-normal tabular-nums text-gray-400"
                  aria-live="polite"
                >
                  {state !== 'all' || query ? `${visible.length} / ` : ''}
                  {items.length}개
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={(event) => openHistory(event.currentTarget)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-xs text-emerald-300 hover:text-white"
            >
              <History size={15} />
              전체 이력
            </button>
          </div>
          {overview && items.length === 0 && (
            <div className="border-y border-dashed border-gray-800 py-8 text-center">
              <DatabaseBackup size={30} className="mx-auto text-gray-500" />
              <p className="mt-3 text-sm text-gray-300">
                {canManage
                  ? '등록된 백업 대상이 없습니다.'
                  : '볼 수 있는 백업 대상이 없습니다.'}
              </p>
              {canManage ? (
                <button
                  type="button"
                  onClick={openCreate}
                  className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500"
                >
                  <Plus size={16} />첫 대상 추가
                </button>
              ) : (
                <p className="mt-1 text-xs text-gray-400">
                  관리자가 열람 범위에 넣어 준 대상만 여기에 보입니다.
                </p>
              )}
            </div>
          )}
          {items.length > 0 && (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <div className="flex min-w-0 items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 focus-within:border-emerald-400">
                  <Search size={16} className="shrink-0 text-gray-400" />
                  <input
                    type="search"
                    value={search}
                    autoCapitalize="none"
                    autoComplete="off"
                    aria-label="백업 대상 검색"
                    placeholder="대상 검색"
                    onChange={(event) => setSearch(event.target.value)}
                    className="h-11 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-gray-400 sm:text-sm"
                  />
                </div>
                <select
                  aria-label="대상 상태"
                  value={state}
                  onChange={(event) => setState(event.target.value)}
                  className="h-11 min-w-0 rounded-lg border border-gray-700 bg-gray-900 px-2 text-sm text-white"
                >
                  <option value="all">모든 상태</option>
                  <option value="failed">최근 실패</option>
                  <option value="running">실행 중</option>
                  <option value="success">최근 성공</option>
                  <option value="pending">실행 전</option>
                  <option value="unknown">결과 미확인</option>
                  <option value="paused">일시 중지</option>
                </select>
              </div>
              {visible.length === 0 && (
                <div className="py-5 text-center text-sm text-gray-400">
                  <p>조건에 맞는 백업 대상이 없습니다.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setState('all');
                    }}
                    className="min-h-11 px-3 text-emerald-300 hover:text-white"
                  >
                    조건 초기화
                  </button>
                </div>
              )}
              <div className="space-y-3">
                {visible.map((target) => (
                  <BackupTargetCard
                    key={target.id}
                    target={target}
                    now={now}
                    formatDate={formatDate}
                    canManage={canManage}
                    busy={busyTargets.has(target.id)}
                    onRun={(item) => void handleRun(item)}
                    onEdit={openEdit}
                    onDelete={handleDelete}
                    onToggleEnabled={(item) => void handleToggleEnabled(item)}
                    onHistory={(button) => openHistory(button, target.id)}
                  />
                ))}
              </div>
            </>
          )}
        </section>
        <BackupRunHistory
          sectionRef={historySection}
          runs={runs}
          targets={items}
          filter={runFilter}
          onFilterChange={setRunFilter}
          status={status}
          onStatusChange={setStatus}
          limit={limit}
          onLimitChange={setLimit}
          formatDate={formatDate}
          loading={historyLoading}
          error={historyError}
          retry={retryHistory}
          onBack={returnToTargets}
        />
      </div>
      {formOpen && (
        <BackupTargetFormModal
          target={editing}
          timeZone={timeZone}
          onClose={() => setFormOpen(false)}
          onCreate={handleCreate}
          onUpdate={handleUpdate}
        />
      )}
    </div>
  );
}
