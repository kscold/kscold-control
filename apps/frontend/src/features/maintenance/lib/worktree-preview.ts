import {
  KEEP_REASON_LABELS,
  type WorktreeCleanupPreview,
  type WorktreeDecision,
} from '../model/maintenance.types';

export function summarizePreview(preview: WorktreeCleanupPreview) {
  const remove = preview.items.filter((item) => item.action === 'remove');
  return {
    remove: remove.length,
    keep: preview.items.length - remove.length,
    bytes: remove.reduce((sum, item) => sum + item.sizeBytes, 0),
    failures: preview.items.filter((item) =>
      item.reasons.includes('inspection-failed'),
    ).length,
  };
}

export function selectDecisions(
  items: WorktreeDecision[],
  query: string,
  filter: string,
  order: string,
) {
  const search = query.trim().toLowerCase();
  const visible = items.filter((item) => {
    if (
      filter === 'failed'
        ? !item.reasons.includes('inspection-failed')
        : filter && item.action !== filter
    )
      return false;
    return (
      !search ||
      [
        item.name,
        item.path,
        item.branch,
        item.detail,
        ...item.reasons.map((reason) => KEEP_REASON_LABELS[reason]),
      ].some((value) => value?.toLowerCase().includes(search))
    );
  });
  if (order === 'size')
    return visible.sort((left, right) => right.sizeBytes - left.sizeBytes);
  if (order === 'name')
    return visible.sort((left, right) =>
      left.name.localeCompare(right.name, 'ko', { numeric: true }),
    );
  return visible;
}
