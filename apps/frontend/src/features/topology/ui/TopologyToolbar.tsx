import { useState } from 'react';
import { useReactFlow, useStore, type Node } from '@xyflow/react';
import { Map, Maximize, Minus, Plus, Search } from 'lucide-react';
import { TopologyFinder } from './TopologyFinder';

interface Props {
  nodes: Node[];
  onFocusNode: (id: string) => void;
  onFit: () => void;
  onManualZoom: () => void;
  showMap: boolean;
  onToggleMap: () => void;
}

const control =
  'grid size-11 shrink-0 place-items-center rounded-lg text-gray-300 hover:bg-gray-800 focus-visible:outline-sky-400 disabled:opacity-40';

export function TopologyToolbar({
  nodes,
  onFocusNode,
  onFit,
  onManualZoom,
  showMap,
  onToggleMap,
}: Props) {
  const [open, setOpen] = useState(false);
  const { zoomIn, zoomOut } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);
  const min = useStore((state) => state.minZoom);
  const max = useStore((state) => state.maxZoom);
  return (
    <>
      <div
        role="group"
        aria-label="구조도 보기"
        className="flex shrink-0 items-center gap-0.5 border-t border-gray-800 bg-gray-950 px-2 py-1 sm:gap-2 sm:px-3"
      >
        <button
          type="button"
          aria-label="노드 찾기"
          aria-haspopup="dialog"
          aria-expanded={open}
          className="mr-auto flex h-11 min-w-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-sky-300 hover:bg-gray-800 focus-visible:outline-sky-400"
          onClick={() => setOpen(true)}
        >
          <Search size={17} />
          <span>노드 찾기</span>
          <span className="hidden tabular-nums text-gray-400 sm:inline">
            {nodes.length}
          </span>
        </button>
        <button
          type="button"
          className={control}
          title="축소"
          aria-label="축소"
          disabled={zoom <= min}
          onClick={() => {
            onManualZoom();
            void zoomOut();
          }}
        >
          <Minus size={17} />
        </button>
        <span className="w-11 shrink-0 text-center text-xs tabular-nums text-gray-300">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className={control}
          title="확대"
          aria-label="확대"
          disabled={zoom >= max}
          onClick={() => {
            onManualZoom();
            void zoomIn();
          }}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          className={control}
          title="전체 맞춤"
          aria-label="전체 맞춤"
          onClick={onFit}
        >
          <Maximize size={16} />
        </button>
        <button
          type="button"
          className={
            control +
            ' max-md:hidden aria-pressed:bg-sky-950 aria-pressed:text-sky-300'
          }
          title="미니맵"
          aria-label="미니맵"
          aria-pressed={showMap}
          onClick={onToggleMap}
        >
          <Map size={18} />
        </button>
      </div>
      {open && (
        <TopologyFinder
          nodes={nodes}
          onClose={() => setOpen(false)}
          onChoose={(id) => {
            setOpen(false);
            onFocusNode(id);
          }}
        />
      )}
    </>
  );
}
