import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  useStore,
  MiniMap,
  ReactFlow,
  type Node,
  type Edge,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { TopologyToolbar } from './TopologyToolbar';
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

type View = 'all' | 'free' | { id: string };

export function TopologyCanvas(props: TopologyCanvasProps) {
  return (
    <ReactFlowProvider initialMinZoom={0.01} initialMaxZoom={1.8}>
      <Diagram {...props} />
    </ReactFlowProvider>
  );
}

function Diagram({
  nodes,
  edges,
  onNodesChange,
  editable,
}: TopologyCanvasProps) {
  const [view, setView] = useState<View>('all');
  const [showMap, setShowMap] = useState(false);
  const ready = useNodesInitialized();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const { fitView } = useReactFlow();
  const target = typeof view === 'object' ? view.id : null;
  const shown = useMemo(
    () =>
      target === null
        ? nodes
        : nodes.map((node) =>
            node.id === target
              ? {
                  ...node,
                  className:
                    'rounded-xl outline-2 outline-offset-4 outline-sky-400',
                }
              : node,
          ),
    [nodes, target],
  );
  const missing = target !== null && !nodes.some((node) => node.id === target);
  useEffect(() => {
    if (missing) {
      setView('all');
      return;
    }
    // 화면을 돌려도 선택한 노드는 보이게 하되, 사용자가 직접 맞춘 배율은 유지한다.
    if (!ready || !width || !height || view === 'free') return;
    void fitView(
      view === 'all'
        ? { padding: 0.12, maxZoom: 1.2 }
        : { padding: 0.12, nodes: [view], maxZoom: 1.5 },
    );
  }, [fitView, width, height, ready, view, missing, nodes.length]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        <ReactFlow
          nodes={shown}
          edges={edges}
          colorMode="dark"
          onNodesChange={onNodesChange}
          onNodeClick={
            editable ? undefined : (_, node) => setView({ id: node.id })
          }
          onMoveStart={(event) => {
            if (event) setView('free');
          }}
          onNodeDragStart={() => setView('free')}
          nodesDraggable={editable}
          nodesConnectable={false}
          edgesFocusable={false}
          deleteKeyCode={null}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={{ type: 'smoothstep' }}
          minZoom={0.01}
          maxZoom={1.8}
          className="[--xy-background-color:var(--color-gray-950)]"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="#1f2937"
          />
          {showMap && (
            <MiniMap
              nodeColor={miniMapNodeColor}
              maskColor="rgba(0,0,0,0.7)"
              pannable
              zoomable
              className="!hidden !rounded-lg !border-gray-700 !bg-gray-900 md:!block"
            />
          )}
        </ReactFlow>
      </div>
      <TopologyToolbar
        nodes={nodes}
        onFocusNode={(id) => setView({ id })}
        onFit={() => setView('all')}
        onManualZoom={() => setView('free')}
        showMap={showMap}
        onToggleMap={() => setShowMap((open) => !open)}
      />
    </div>
  );
}
