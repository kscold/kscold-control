import type { StorageOverview } from '../model/maintenance.types';

export const usageLabels = {
  folder: '맥 폴더',
  container: '컨테이너',
  image: '미사용 이미지',
  volume: '미연결 볼륨',
};

const states: Record<string, string> = {
  running: '실행 중',
  exited: '꺼짐',
  created: '만들어짐',
  paused: '일시 정지',
  restarting: '다시 시작 중',
};

export interface StorageUsage {
  key: string;
  kind: keyof typeof usageLabels;
  name: string;
  description?: string;
  path?: string;
  bytes: number | null;
  oversized?: boolean;
}

export function storageUsage({
  folders,
  docker,
}: StorageOverview): StorageUsage[] {
  const items: StorageUsage[] = folders.map((folder) => ({
    key: folder.key,
    kind: 'folder',
    name: folder.label,
    path: folder.path,
    description: folder.description,
    bytes: folder.sizeBytes,
  }));
  if (!docker) return items;

  for (const container of docker.containers) {
    items.push({
      key: container.name,
      kind: 'container',
      name: container.name,
      description: states[container.state] ?? container.state,
      path: container.image,
      bytes: container.writableBytes,
      oversized: container.oversized,
    });
  }
  for (const image of docker.unusedImages) {
    items.push({
      key: image.id,
      kind: 'image',
      name: image.reference ?? `이름 없는 이미지 ${image.id}`,
      path: image.reference ? image.id : undefined,
      bytes: image.uniqueBytes,
    });
  }
  for (const volume of docker.unreferencedVolumes) {
    items.push({
      key: volume.name,
      kind: 'volume',
      name: volume.name,
      description: volume.project ? `${volume.project} 프로젝트` : undefined,
      bytes: volume.sizeBytes,
    });
  }
  return items;
}

export function selectStorageUsage(
  items: StorageUsage[],
  kind: string,
  query: string,
  order: string,
) {
  const search = query.trim().toLowerCase();
  return items
    .filter(
      (item) =>
        (!kind || item.kind === kind) &&
        (!search ||
          [item.name, item.path, item.description].some((value) =>
            value?.toLowerCase().includes(search),
          )),
    )
    .sort((left, right) => {
      if (order === 'name')
        return left.name.localeCompare(right.name, 'ko', { numeric: true });
      if (left.bytes === null) return right.bytes === null ? 0 : 1;
      if (right.bytes === null) return -1;
      return order === 'small'
        ? left.bytes - right.bytes
        : right.bytes - left.bytes;
    });
}
