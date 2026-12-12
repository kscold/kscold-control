import { useState } from 'react';
import { dockerService } from '@/entities/container';
import { PERMISSIONS } from '@/shared/config/permissions';
import { useAuthStore, useModalStore, usePermissions } from '@/shared/model';
import { useTopologyCanvasState } from '../model/useTopologyCanvasState';
import { useTopologySnapshot } from '../model/useTopologySnapshot';
import { TopologyCanvas } from './TopologyCanvas';
import { TopologyLegend } from './TopologyLegend';
import { TopologySkeleton } from './TopologySkeleton';

export function TopologyView() {
  const {
    data: snapshot,
    loading,
    failed,
    error,
    reload,
  } = useTopologySnapshot();
  const { hasPermission } = usePermissions();
  const preview = useAuthStore((state) => !!state.impersonation);
  const { showConfirm, showAlert } = useModalStore();
  const [resetting, setResetting] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const canEdit =
    !preview &&
    hasPermission(PERMISSIONS.DOCKER_UPDATE) &&
    !!snapshot &&
    !failed;
  const editable = canEdit && !resetting && !loading;
  const { nodes, edges, onNodesChange, saving, saveError } =
    useTopologyCanvasState(snapshot, editable);

  async function resetLayout() {
    setResetting(true);
    try {
      await dockerService.resetTopologyLayout();
      await reload();
      setCanvasKey((key) => key + 1);
    } catch (caught) {
      showAlert(
        caught instanceof Error
          ? caught.message
          : '배치를 초기화하지 못했습니다.',
        '자동 정렬 실패',
      );
    } finally {
      setResetting(false);
    }
  }

  function confirmReset() {
    showConfirm(
      '옮겨 둔 노드 배치를 지우고 기본 배치로 다시 그릴까요?\n다른 사람의 배치와 서비스에는 영향이 없습니다.',
      () => void resetLayout(),
      '자동 정렬',
    );
  }

  if (loading && !snapshot && !failed) return <TopologySkeleton />;

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-gray-950">
      <TopologyLegend
        loading={loading}
        onRefresh={reload}
        generatedAt={snapshot?.summary.generatedAt ?? null}
        onResetLayout={canEdit && nodes.length ? confirmReset : undefined}
        resettingLayout={resetting || saving}
      />
      {failed && (
        <p
          role="alert"
          className="shrink-0 border-l-2 border-red-400 bg-red-950/30 px-4 py-2 text-sm text-red-200 [overflow-wrap:anywhere]"
        >
          {snapshot
            ? '갱신 실패. 이전 구조도입니다.'
            : '구조도를 불러오지 못했습니다.'}{' '}
          {error instanceof Error && error.message}
        </p>
      )}
      {saveError && !failed && (
        <p
          role="alert"
          className="shrink-0 border-l-2 border-amber-400 bg-amber-950/30 px-4 py-2 text-sm text-amber-200 [overflow-wrap:anywhere]"
        >
          {saveError}
        </p>
      )}
      <div className="relative min-h-0 flex-1">
        {snapshot &&
          (nodes.length ? (
            <TopologyCanvas
              key={canvasKey}
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              editable={editable && !saving}
            />
          ) : (
            <p className="p-6 text-center text-sm text-gray-400">
              조회된 노드가 없습니다.
            </p>
          ))}
        {saving && (
          <p
            role="status"
            className="absolute inset-x-0 top-2 z-10 mx-auto w-fit rounded-lg bg-gray-800 px-3 py-2 text-sm text-sky-200"
          >
            배치 저장 중
          </p>
        )}
      </div>
    </div>
  );
}
