import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Node,
  type Edge,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ContainerNode, HostNode, InternetNode, NginxNode } from './nodes';

const nodeTypes = {
  host: HostNode,
  container: ContainerNode,
  nginx: NginxNode,
  internet: InternetNode,
};

interface TopologyCanvasProps {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  editable: boolean;
}

export function TopologyCanvas({
  nodes,
  edges,
  onNodesChange,
  editable,
}: TopologyCanvasProps) {
  const miniMapNodeColor = (node: Node) => {
    switch (node.type) {
      case 'internet':
        return '#6366f1';
      case 'host':
        return '#3b82f6';
      case 'container':
        return '#22c55e';
      case 'nginx':
        return '#d97706';
      default:
        return '#6b7280';
    }
  };

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      nodesDraggable={editable}
      nodesConnectable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.16 }}
      defaultEdgeOptions={{ type: 'smoothstep' }}
      proOptions={{ hideAttribution: true }}
      minZoom={0.35}
      maxZoom={1.2}
      className="[--xy-background-color:var(--color-gray-950)]"
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={20}
        size={1}
        color="#1f2937"
      />
      <Controls
        showInteractive={false}
        className="!rounded-xl !border-gray-700 !bg-gray-900 !shadow-lg [&>button]:!border-gray-700 [&>button]:!bg-gray-800 [&>button]:!text-gray-300 [&>button:hover]:!bg-gray-700"
      />
      <MiniMap
        nodeColor={miniMapNodeColor}
        maskColor="rgba(0,0,0,0.7)"
        // 휴대폰에서는 미니맵이 화면 4분의 1을 덮어 노드를 가린다. 손가락으로 움직이면 되므로 숨긴다
        className="!hidden !rounded-xl !border-gray-700 !bg-gray-900 md:!block"
      />
    </ReactFlow>
  );
}
