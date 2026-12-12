import { repositoryService, type CreateProjectInput } from '@/entities/project';
import { usePollingResource } from '@/shared/model/usePollingResource';

const loadProjects = (signal: AbortSignal) =>
  repositoryService.listProjects(signal);

export function useProjects() {
  const { data, loading, failed, reload } = usePollingResource(
    loadProjects,
    null,
  );

  async function create(input: CreateProjectInput) {
    const project = await repositoryService.createProject(input);
    await reload();
    return project;
  }

  async function remove(id: string) {
    await repositoryService.deleteProject(id);
    await reload();
  }

  return { projects: data ?? [], loading, failed, reload, create, remove };
}
