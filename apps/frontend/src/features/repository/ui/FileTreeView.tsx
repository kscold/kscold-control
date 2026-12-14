import { useMemo, useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileCode,
  File,
} from 'lucide-react';
import type { FileTreeNode } from '@/entities/project';
import { formatBytes } from '@/shared/lib';
import { SearchField } from '@/shared/ui/SearchField';

interface FileTreeViewProps {
  tree: FileTreeNode;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  onStartUpload?: () => void;
}

const pageSize = 100;

function findFiles(tree: FileTreeNode, filter: string) {
  const matches: FileTreeNode[] = [];
  function visit(node: FileTreeNode) {
    if (node.type === 'directory') node.children?.forEach(visit);
    else if (node.path.toLowerCase().includes(filter)) matches.push(node);
  }
  if (filter) visit(tree);
  return matches;
}

export function FileTreeView({
  tree,
  selectedPath,
  onSelect,
  onStartUpload,
}: FileTreeViewProps) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const filter = query.trim().toLowerCase();
  const matches = useMemo(() => findFiles(tree, filter), [tree, filter]);
  if (!tree.children?.length) {
    return (
      <div className="px-4 py-8 text-center text-sm text-gray-400">
        <p>아직 올린 파일이 없습니다</p>
        {onStartUpload && (
          <button
            type="button"
            onClick={onStartUpload}
            className="mt-3 min-h-11 rounded-lg control-action px-3 text-sm font-medium"
          >
            폴더 올리기
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="shrink-0 p-2">
        <SearchField
          label="파일 경로 검색"
          clearLabel="파일 경로 검색 지우기"
          value={query}
          onChange={(value) => {
            setQuery(value);
            setLimit(pageSize);
          }}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {filter && (
          <div role="status" className="px-2 py-2 text-xs text-gray-400">
            {matches.length
              ? `파일 ${matches.length.toLocaleString()}개`
              : '검색 결과가 없습니다'}
          </div>
        )}
        {(filter ? matches.slice(0, limit) : tree.children).map((child) => (
          <TreeNode
            key={child.path}
            node={child}
            depth={0}
            showPath={!!filter}
            selectedPath={selectedPath}
            onSelect={onSelect}
          />
        ))}
        {matches.length > limit && (
          <button
            type="button"
            className="min-h-11 w-full rounded-lg text-sm text-blue-300 hover:bg-gray-800"
            onClick={() => setLimit(limit + pageSize)}
          >
            결과 더 보기
          </button>
        )}
      </div>
    </>
  );
}

function TreeNode({
  node,
  depth,
  showPath,
  selectedPath,
  onSelect,
}: {
  node: FileTreeNode;
  depth: number;
  showPath?: boolean;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  const isFolder = node.type === 'directory';
  const [open, setOpen] = useState(
    depth === 0 || !!selectedPath?.startsWith(node.path + '/'),
  );
  const selected = node.path === selectedPath;
  const detail = selected ? 'text-inherit' : 'text-gray-400';
  const Icon = isFolder ? (open ? FolderOpen : Folder) : getFileIcon(node.name);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div>
      <button
        type="button"
        aria-label={isFolder ? node.name : node.path}
        aria-expanded={isFolder ? open : undefined}
        aria-current={selected || undefined}
        onClick={() => (isFolder ? setOpen(!open) : onSelect(node.path))}
        style={{ paddingLeft: Math.min(depth, 5) * 12 + 6 }}
        className={`flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm transition-colors [@media(hover:hover)_and_(pointer:fine)]:min-h-9 ${selected ? 'control-highlight' : 'text-gray-300 hover:bg-gray-800 hover:text-white'}`}
        title={node.path}
      >
        {isFolder && <Chevron size={14} className={`shrink-0 ${detail}`} />}
        <Icon
          size={16}
          className={`shrink-0 ${isFolder && !selected ? 'text-blue-400' : detail}`}
        />
        <span className="min-w-0">
          <span className="block truncate">{node.name}</span>
          {showPath && node.name !== node.path && (
            <span
              className={`block text-xs [overflow-wrap:anywhere] ${detail}`}
            >
              {node.path.slice(0, -node.name.length)}
            </span>
          )}
        </span>
        {!isFolder && node.size != null && !showPath && (
          <span
            className={`ml-auto shrink-0 whitespace-nowrap text-[11px] tabular-nums ${detail}`}
          >
            {formatBytes(node.size)}
          </span>
        )}
      </button>
      {isFolder &&
        open &&
        node.children?.map((child) => (
          <TreeNode
            key={child.path}
            node={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelect={onSelect}
          />
        ))}
    </div>
  );
}

const codeExts = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'vue',
  'svelte',
  'py',
  'java',
  'kt',
  'go',
  'rs',
  'rb',
  'php',
  'swift',
  'c',
  'cpp',
  'h',
  'cs',
  'sh',
  'bash',
  'zsh',
  'ps1',
  'bat',
  'sql',
  'graphql',
  'proto',
  'html',
  'css',
  'scss',
  'sass',
  'less',
  'json',
  'yml',
  'yaml',
  'toml',
  'xml',
]);

function getFileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return codeExts.has(ext) ? FileCode : File;
}
