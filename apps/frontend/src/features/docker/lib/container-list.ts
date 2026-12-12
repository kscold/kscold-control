import {
  containerState,
  containerStates,
  type Container,
} from '@/entities/container';

export type Ownership = 'all' | 'managed' | 'external';
export const states = [
  ['all', '모든 상태'],
  ['not-running', '실행 중 제외'],
  ...containerStates,
] as const;
export type StateFilter = (typeof states)[number][0];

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
  const matching = containers.filter((item) => {
    const state = containerState(item.liveStatus);
    const selected =
      status === 'not-running'
        ? state !== 'running'
        : status === 'all' || state === status;
    return selected && matchContainer(item, search);
  });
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
