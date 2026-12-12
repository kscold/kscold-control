import { useEffect, useMemo, useRef, useState } from 'react';
import type { Node } from '@xyflow/react';
import { Box, ChevronRight, Globe, Search, Server } from 'lucide-react';
import { Dialog } from '@/shared/ui';
import { categories, describeNode, filterNodes } from '../lib/topology-search';

interface Props {
  nodes: Node[];
  onChoose: (id: string) => void;
  onClose: () => void;
}

const icons = { infra: Server, container: Box, site: Globe };
const field =
  'h-11 min-w-0 rounded-lg border border-gray-700 bg-gray-950 px-2.5 text-gray-100 focus-visible:outline-sky-400';

export function TopologyFinder({ nodes, onChoose, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<(typeof categories)[number][0]>('all');
  const input = useRef<HTMLInputElement>(null);
  const items = useMemo(() => nodes.map(describeNode), [nodes]);
  const matches = filterNodes(items, query, group);
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
  }, []);
  return (
    <Dialog
      open
      title="노드 찾기"
      onClose={onClose}
      size="lg"
      closeOnBackdrop
      icon={<Search size={18} className="text-sky-400" />}
    >
      <div className="sticky -top-4 z-10 -mt-4 bg-gray-900 pt-4">
        <div className="flex gap-2">
          <input
            ref={input}
            type="search"
            aria-label="노드 검색"
            placeholder="이름, 도메인, 상태"
            className={field + ' flex-1 text-base sm:text-sm'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.nativeEvent.isComposing &&
                matches.length === 1
              ) {
                event.preventDefault();
                onChoose(matches[0].id);
              }
            }}
          />
          <select
            aria-label="노드 분류"
            value={group}
            className={field + ' w-28 text-sm'}
            onChange={(event) => {
              const entry = categories.find(
                ([key]) => key === event.target.value,
              );
              if (entry) setGroup(entry[0]);
            }}
          >
            {categories.map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <p role="status" className="py-3 text-xs tabular-nums text-gray-400">
          {matches.length}개 / 전체 {items.length}개
        </p>
      </div>
      {matches.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">
          검색 결과가 없습니다.
        </p>
      ) : (
        <ul className="divide-y divide-gray-800">
          {matches.map((item) => {
            const Icon = icons[item.group];
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-2 rounded-md py-2.5 text-left hover:bg-gray-800 focus-visible:outline-sky-400"
                  onClick={() => onChoose(item.id)}
                >
                  <Icon size={16} className="shrink-0 text-sky-400" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 [overflow-wrap:anywhere]">
                    <span className="text-sm font-semibold text-gray-100">
                      {item.title}
                    </span>
                    {item.detail && (
                      <span className="text-xs text-gray-400">
                        {item.detail}
                      </span>
                    )}
                  </span>
                  {item.status && (
                    <span className="shrink-0 text-xs text-gray-300">
                      {item.status}
                    </span>
                  )}
                  <ChevronRight size={15} className="shrink-0 text-gray-500" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
