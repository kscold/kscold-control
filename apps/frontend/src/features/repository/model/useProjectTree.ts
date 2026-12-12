import { useCallback } from 'react';
import { repositoryService } from '@/entities/project';
import { usePollingResource } from '@/shared/model/usePollingResource';

export function useProjectTree(projectId: string) {
  const load = useCallback(
    (signal: AbortSignal) => repositoryService.getTree(projectId, signal),
    [projectId],
  );
  return usePollingResource(load, null);
}

export function useProjectVersions(projectId: string) {
  const load = useCallback(
    (signal: AbortSignal) => repositoryService.listVersions(projectId, signal),
    [projectId],
  );
  return usePollingResource(load, null);
}

export function useFileContent(projectId: string, path: string) {
  const load = useCallback(
    (signal: AbortSignal) =>
      repositoryService.readFile(projectId, path, signal),
    [projectId, path],
  );
  return usePollingResource(load, null);
}

export function useFileAtVersion(
  projectId: string,
  path: string,
  versionId: string,
) {
  const load = useCallback(
    (signal: AbortSignal) =>
      repositoryService.readFileAtVersion(projectId, path, versionId, signal),
    [projectId, path, versionId],
  );
  return usePollingResource(load, null);
}
