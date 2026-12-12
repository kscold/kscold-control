import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyNodeChanges,
  type NodeChange,
  type XYPosition,
} from '@xyflow/react';
import {
  dockerService,
  type TopologySnapshot,
  type TopologyNodePositionUpdate,
} from '@/entities/container';
import { getTopologyCanvasElements } from '../lib/topology-canvas.utils';

export function useTopologyCanvasState(
  snapshot: TopologySnapshot | null,
  canEdit: boolean,
) {
  const elements = useMemo(
    () => getTopologyCanvasElements(snapshot),
    [snapshot],
  );
  const [nodes, setNodes] = useState(elements.nodes);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const committed = useRef(new Map<string, XYPosition>());
  const inFlight = useRef(false);

  useEffect(() => {
    committed.current = new Map(
      elements.nodes
        .filter((node) => node.draggable !== false)
        .map((node) => [node.id, node.position]),
    );
    setNodes(elements.nodes);
    setSaveError(null);
  }, [elements]);

  useEffect(() => {
    if (canEdit) return;
    const previous = committed.current;
    setNodes((current) =>
      current.map((node) =>
        node.dragging
          ? {
              ...node,
              dragging: false,
              position: previous.get(node.id) ?? node.position,
            }
          : node,
      ),
    );
  }, [canEdit]);

  const save = useCallback(async (positions: TopologyNodePositionUpdate[]) => {
    const previous = committed.current;
    inFlight.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await dockerService.updateTopologyNodePositions(positions);
      for (const { nodeId, x, y } of positions) previous.set(nodeId, { x, y });
    } catch (error) {
      // 갱신으로 이미 바뀐 화면에는 이전 저장의 실패를 적용하지 않는다.
      if (previous !== committed.current) return;
      setNodes((current) =>
        current.map((node) => ({
          ...node,
          dragging: false,
          position: previous.get(node.id) ?? node.position,
        })),
      );
      const reason = error instanceof Error ? error.message : '';
      setSaveError(`배치를 저장하지 못해 이전 위치로 되돌렸습니다. ${reason}`);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, []);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const positions: TopologyNodePositionUpdate[] = [];
      const allowed = changes.filter((change) => {
        if (change.type === 'dimensions' || change.type === 'select')
          return true;
        if (change.type !== 'position' || !canEdit || inFlight.current)
          return false;
        const previous = committed.current.get(change.id);
        if (!previous || !change.position) return false;
        const { x, y } = change.position;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        // 드래그 종료와 키보드 이동이 모두 최종 좌표 변경으로 전달된다.
        if (!change.dragging && (previous.x !== x || previous.y !== y))
          positions.push({ nodeId: change.id, x, y });
        return true;
      });
      if (allowed.length)
        setNodes((current) => applyNodeChanges(allowed, current));
      if (positions.length) void save(positions);
    },
    [canEdit, save],
  );

  return { nodes, edges: elements.edges, onNodesChange, saving, saveError };
}
