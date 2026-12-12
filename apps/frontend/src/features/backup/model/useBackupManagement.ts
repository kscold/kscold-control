import { useCallback, useEffect, useRef, useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { backupTargetService } from '../api/backup-target.service';
import type {
  BackupTargetStatus,
  CreateBackupTargetInput,
  UpdateBackupTargetInput,
} from './backup.types';

const RUNNING_REFRESH_MS = 3_000;
const IDLE_REFRESH_MS = 30_000;
export const ALL_TARGETS = 'all';
export const HISTORY_LIMITS = [30, 50, 100];

interface UseBackupManagementOptions {
  onRunFinished?: (target: BackupTargetStatus) => void;
}

const loadOverview = (signal: AbortSignal) =>
  backupTargetService.getOverview(signal);

export function useBackupManagement({
  onRunFinished,
}: UseBackupManagementOptions = {}) {
  const [runFilter, setRunFilter] = useState(ALL_TARGETS);
  const [limit, setLimit] = useState(HISTORY_LIMITS[0]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [intervalMs, setIntervalMs] = useState(IDLE_REFRESH_MS);
  const pendingRuns = useRef(new Map<string, string | null>());
  const targets = usePollingResource(loadOverview, intervalMs);
  const overview = targets.data;

  const loadHistory = useCallback(
    async (signal: AbortSignal) => {
      const items = await backupTargetService.listRuns(
        {
          targetId: runFilter === ALL_TARGETS ? undefined : runFilter,
          limit,
        },
        signal,
      );
      return { items, runFilter, limit };
    },
    [runFilter, limit],
  );
  const history = usePollingResource(loadHistory, intervalMs, historyVersion);

  // 필터를 바꾼 직후나 새 조건의 조회가 실패한 경우에 이전 대상의 기록을 노출하지 않는다.
  const runs =
    history.data?.runFilter === runFilter && history.data.limit === limit
      ? history.data.items
      : null;

  useEffect(() => {
    if (!overview) return;
    const pending = pendingRuns.current;
    for (const id of pending.keys()) {
      if (!overview.items.some((target) => target.id === id))
        pending.delete(id);
    }
    for (const target of overview.items) {
      const run = target.lastRun;
      if (target.running) {
        if (run?.status === 'running') pending.set(target.id, run.id);
        else if (!pending.has(target.id)) pending.set(target.id, null);
        continue;
      }

      // 예약 실행의 번호를 모를 수 있다. 수동 실행은 요청한 번호와 같은 결과만 완료로 알린다.
      const requested = pending.get(target.id);
      if (
        requested === undefined ||
        !run ||
        run.status === 'running' ||
        (requested !== null && requested !== run.id)
      )
        continue;
      pending.delete(target.id);
      onRunFinished?.(target);
    }
    setIntervalMs(
      overview.items.some((item) => item.running)
        ? RUNNING_REFRESH_MS
        : IDLE_REFRESH_MS,
    );
    setRunFilter((id) =>
      id === ALL_TARGETS || overview.items.some((item) => item.id === id)
        ? id
        : ALL_TARGETS,
    );
  }, [overview, onRunFinished]);

  const refresh = async () => {
    // 이력이 느려도 현황을 갱신한 즉시 대상별 작업을 다시 허용한다.
    setHistoryVersion((version) => version + 1);
    await targets.reload();
  };

  async function createTarget(input: CreateBackupTargetInput) {
    const target = await backupTargetService.createTarget(input);
    await refresh();
    return target;
  }

  async function updateTarget(id: string, input: UpdateBackupTargetInput) {
    const target = await backupTargetService.updateTarget(id, input);
    await refresh();
    return target;
  }

  async function removeTarget(id: string) {
    const target = await backupTargetService.removeTarget(id);
    pendingRuns.current.delete(id);
    setRunFilter((current) => (current === id ? ALL_TARGETS : current));
    await refresh();
    return target;
  }

  async function runTarget(id: string) {
    const run = await backupTargetService.runTarget(id);
    pendingRuns.current.set(id, run.id);
    return run;
  }

  return {
    overview,
    loading: targets.loading,
    updatedAt: targets.updatedAt,
    error: targets.failed
      ? targets.error instanceof Error
        ? targets.error.message
        : '백업 현황 조회 실패'
      : null,
    retryOverview: targets.reload,
    runs,
    runFilter,
    setRunFilter,
    limit,
    setLimit,
    historyLoading: history.loading,
    historyError: history.failed
      ? history.error instanceof Error
        ? history.error.message
        : '백업 실행 이력 조회 실패'
      : null,
    retryHistory: history.reload,
    refresh,
    createTarget,
    updateTarget,
    removeTarget,
    runTarget,
  };
}
