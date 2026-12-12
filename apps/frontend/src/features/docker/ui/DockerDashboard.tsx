import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatBytes } from '@/shared/lib';
import { usePermissions } from '@/shared/model';
import { PERMISSIONS } from '@/shared/config/permissions';
import {
  useContainers,
  useContainerActions,
  useCreateContainer,
  useDockerCleanupCandidates,
} from '../model';
import { ContainerList } from './ContainerList';
import { CreateContainerModal } from './CreateContainerModal';
import { DockerCleanupSection } from './DockerCleanupSection';
import { DockerContainerFilters } from './DockerContainerFilters';
import { DockerDashboardHeader } from './DockerDashboardHeader';
import { DockerDashboardSkeleton } from './DockerDashboardSkeleton';

import {
  filterContainers,
  states,
  type Ownership,
  type StateFilter,
} from '../lib/container-list';

export function DockerDashboard() {
  const { containers, loading, initial, failed, updatedAt, reload } =
    useContainers();
  const {
    candidates,
    loading: cleanupLoading,
    error: cleanupError,
    reload: reloadCleanup,
  } = useDockerCleanupCandidates();
  const { startContainer, stopContainer, deleteContainer, importContainer } =
    useContainerActions(reload);
  const {
    showModal,
    config,
    isCreating,
    isPreparingTemplate,
    templateWarning,
    openModal,
    closeModal,
    updateConfig,
    createContainer,
  } = useCreateContainer(reload);
  const { checkPermission, hasPermission } = usePermissions();
  const [params, setParams] = useSearchParams();
  const scope = params.get('ownership');
  const ownership = scope === 'managed' || scope === 'external' ? scope : 'all';
  const status =
    states.find(([key]) => key === params.get('status'))?.[0] ?? 'all';
  const [query, setQuery] = useState('');
  const { visible, counts } = filterContainers(
    containers,
    ownership,
    status,
    query,
  );
  function setFilters(nextOwnership: Ownership, nextStatus: StateFilter) {
    const next = new URLSearchParams(params);
    if (nextOwnership === 'all') next.delete('ownership');
    else next.set('ownership', nextOwnership);
    if (nextStatus === 'all') next.delete('status');
    else next.set('status', nextStatus);
    setParams(next, { replace: true });
  }

  if (initial) return <DockerDashboardSkeleton />;

  return (
    <div className="flex h-full min-w-0 flex-col overflow-y-auto bg-gray-950 p-3 sm:p-6">
      <DockerDashboardHeader
        isCreating={isCreating}
        loading={loading}
        updatedAt={updatedAt}
        total={containers.length}
        visible={visible.length}
        onReload={reload}
        onCreate={
          hasPermission(PERMISSIONS.DOCKER_CREATE)
            ? () => checkPermission(PERMISSIONS.DOCKER_CREATE, openModal)
            : undefined
        }
      />
      {failed && (
        <p
          role="alert"
          className="mb-3 shrink-0 rounded-lg border border-amber-800 bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
        >
          컨테이너 목록을 불러오지 못했습니다.
          {updatedAt !== null && ' 이전에 받은 목록입니다.'}
        </p>
      )}
      {updatedAt !== null && (
        <>
          <DockerContainerFilters
            ownership={ownership}
            status={status}
            query={query}
            counts={counts}
            onOwnership={(value) => setFilters(value, status)}
            onStatus={(value) => setFilters(ownership, value)}
            onSearch={setQuery}
            onReset={() => {
              setFilters('all', 'all');
              setQuery('');
            }}
          />
          {visible.length > 0 ? (
            <ContainerList
              containers={visible}
              complete={
                !failed &&
                ownership === 'all' &&
                status === 'all' &&
                !query.trim()
              }
              onStart={startContainer}
              onStop={stopContainer}
              onDelete={deleteContainer}
              onImport={importContainer}
            />
          ) : (
            !failed && (
              <p
                role="status"
                className="shrink-0 px-2 py-10 text-center text-sm text-gray-400"
              >
                {containers.length
                  ? '조건에 맞는 컨테이너가 없습니다.'
                  : '등록된 컨테이너가 없습니다.'}
              </p>
            )
          )}
        </>
      )}

      {/* 정리는 가끔 하는 일이라 컨테이너 목록 아래에 접어 둔다. */}
      <details className="group mt-8 rounded-2xl border border-gray-800 bg-gray-950/40">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm text-gray-300 hover:text-white">
          <span className="font-medium">디스크 정리 후보</span>
          <span className="text-xs text-gray-500">
            {cleanupLoading && !candidates
              ? '계산 중…'
              : candidates
                ? `예상 절감 ${formatBytes(candidates.summary.reclaimableBytes)}`
                : '열어서 확인'}
          </span>
        </summary>
        <div className="border-t border-gray-800 p-4">
          <DockerCleanupSection
            onRefreshContainers={reload}
            candidates={candidates}
            loading={cleanupLoading}
            error={cleanupError}
            onReload={() => {
              void reloadCleanup();
            }}
          />
        </div>
      </details>

      <CreateContainerModal
        show={showModal}
        config={config}
        isCreating={isCreating}
        isPreparing={isPreparingTemplate}
        templateWarning={templateWarning}
        onClose={closeModal}
        onConfigChange={updateConfig}
        onCreate={createContainer}
      />
    </div>
  );
}
