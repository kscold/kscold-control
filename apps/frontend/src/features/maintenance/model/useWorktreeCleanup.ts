import { useCallback, useEffect, useRef, useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { worktreeCleanupService } from '../api/worktree-cleanup.service';
import type { WorktreeCleanupTargetStatus } from './maintenance.types';

const RUNNING_REFRESH_MS = 3_000;
const IDLE_REFRESH_MS = 30_000;
const loadOverview = (signal: AbortSignal) =>
  worktreeCleanupService.getOverview(signal);

export function useWorktreeCleanup(
  onRunFinished: (target: WorktreeCleanupTargetStatus) => void,
) {
  const [targetId, setTargetId] = useState('');
  const [historyVersion, setHistoryVersion] = useState(0);
  const [intervalMs, setIntervalMs] = useState(IDLE_REFRESH_MS);
  const pending = useRef(new Map<string, string>());
  const overview = usePollingResource(loadOverview, intervalMs);
  const targets = overview.data?.items;

  const loadRuns = useCallback(
    async (signal: AbortSignal) => ({
      targetId,
      items: await worktreeCleanupService.listRuns(
        { targetId: targetId || undefined, limit: 30 },
        signal,
      ),
    }),
    [targetId],
  );
  const history = usePollingResource(loadRuns, intervalMs, historyVersion);
  const runs = history.data?.targetId === targetId ? history.data.items : null;

  useEffect(() => {
    if (!targets) return;
    if (targetId && !targets.some((target) => target.id === targetId))
      setTargetId('');
    for (const id of pending.current.keys()) {
      if (!targets.some((target) => target.id === id))
        pending.current.delete(id);
    }
    for (const target of targets) {
      const run = target.lastRun;
      if (!run) continue;
      if (target.running) {
        if (run.status === 'running' && !pending.current.has(target.id))
          pending.current.set(target.id, run.id);
        continue;
      }
      // 예약 작업과 수동 실행의 갱신 시점이 달라도 다른 실행의 결과를 완료로 알리지 않는다.
      if (run.status === 'running' || pending.current.get(target.id) !== run.id)
        continue;
      pending.current.delete(target.id);
      onRunFinished(target);
    }
    setIntervalMs(
      targets.some((target) => target.running)
        ? RUNNING_REFRESH_MS
        : IDLE_REFRESH_MS,
    );
  }, [targets, targetId, onRunFinished]);

  async function refresh() {
    setHistoryVersion((version) => version + 1);
    await overview.reload();
  }

  function markRunning(id: string, runId: string) {
    pending.current.set(id, runId);
  }

  return {
    overview,
    history,
    targetId,
    setTargetId,
    runs,
    refresh,
    markRunning,
  };
}
