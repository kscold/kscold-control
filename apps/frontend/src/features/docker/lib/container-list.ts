import type { Container } from '@/entities/container';

export type Ownership = 'all' | 'managed' | 'external';
export const states = [
  ['all', '모든 상태'],
  ['running', '실행 중'],
  ['stopped', '중지됨'],
  ['paused', '일시 정지'],
  ['restarting', '재시작 중'],
  ['created', '생성됨'],
  ['removing', '삭제 중'],
  ['failed', '오류'],
  ['unknown', '확인 불가'],
] as const;
export type StateFilter = (typeof states)[number][0];

export function containerState(status: string) {
  switch (status.toLowerCase()) {
    case 'running':
      return 'running';
    case 'exited':
    case 'stopped':
      return 'stopped';
    case 'paused':
      return 'paused';
    case 'restarting':
      return 'restarting';
    case 'created':
      return 'created';
    case 'removing':
      return 'removing';
    case 'dead':
    case 'error':
      return 'failed';
    default:
      return 'unknown';
  }
}

export function matchContainer(container: Container, search: string) {
  if (!search) return true;
  return (
    [
      container.name,
      container.image,
      container.composeProject,
      container.dockerId,
    ].some((value) => value?.toLowerCase().includes(search)) ||
    Object.entries(container.ports).some(
      ([internal, external]) =>
        internal.includes(search) || String(external).includes(search),
    )
  );
}

export function filterContainers(
  containers: Container[],
  ownership: Ownership,
  status: StateFilter,
  query: string,
) {
  const search = query.trim().toLowerCase();
  const matching = containers.filter(
    (item) =>
      (status === 'all' || containerState(item.liveStatus) === status) &&
      matchContainer(item, search),
  );
  const managed = matching.filter((item) => item.isManaged).length;
  const visible =
    ownership === 'all'
      ? matching
      : matching.filter((item) => item.isManaged === (ownership === 'managed'));
  return {
    visible,
    counts: {
      all: matching.length,
      managed,
      external: matching.length - managed,
    },
  };
}
