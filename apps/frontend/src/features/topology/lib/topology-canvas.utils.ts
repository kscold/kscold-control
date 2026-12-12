import type { Edge, Node } from '@xyflow/react';
import type { TopologySnapshot } from '@/entities/container';

export interface TopologyCanvasElements {
  nodes: Node[];
  edges: Edge[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function getTopologyCanvasElements(
  snapshot: TopologySnapshot | null,
): TopologyCanvasElements {
  if (!snapshot) return { nodes: [], edges: [] };
  const nodes: Node[] = [];
  const hidden = new Set<string>();
  for (const node of snapshot.nodes) {
    if (node.type === 'service' || !isObject(node.data)) {
      hidden.add(node.id);
      continue;
    }
    nodes.push({
      ...node,
      data: node.data,
      // 개별 true 값은 캔버스의 읽기 전용 설정을 덮어쓰므로 고정 지정만 유지한다.
      draggable: node.draggable === false ? false : undefined,
    });
  }
  return {
    nodes,
    edges: snapshot.edges.filter(
      (edge) => !hidden.has(edge.source) && !hidden.has(edge.target),
    ),
  };
}
