import type { Node } from '@xyflow/react';
import { containerState, containerStateLabel } from '@/entities/container';

export const categories = [
  ['all', '전체'],
  ['infra', '인프라'],
  ['site', '사이트'],
  ['container', '컨테이너'],
] as const;

type Category = (typeof categories)[number][0];

function label(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function category(node: Node): Exclude<Category, 'all'> {
  if (node.type === 'nginx') return 'site';
  if (node.type === 'container' && !node.data.isLocal) return 'container';
  return 'infra';
}

export function describeNode(node: Node) {
  const { id, data } = node;
  const group = category(node);
  const title =
    label(data.domain) || label(data.label) || label(data.name) || id;
  const meta = data.meta;
  const alias =
    meta && typeof meta === 'object' && 'label' in meta
      ? label(meta.label)
      : '';
  const domains = Array.isArray(data.domains) ? data.domains.map(label) : [];
  const detail = [alias, label(data.subtitle), label(data.name), ...domains]
    .filter((value) => value && value !== title)
    .join(' · ');
  const status =
    group === 'container'
      ? containerStateLabel(containerState(data.status))
      : data.isLocal
        ? '로컬 서비스'
        : group === 'site' && data.enabled === false
          ? '사용 안 함'
          : '';
  const search = [title, detail, status, label(data.image)]
    .join(' ')
    .toLowerCase();
  return { id, group, title, detail, status, search };
}

export function filterNodes(
  items: ReturnType<typeof describeNode>[],
  query: string,
  group: Category,
) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return items.filter(
    (item) =>
      (group === 'all' || item.group === group) &&
      words.every((word) => item.search.includes(word)),
  );
}
