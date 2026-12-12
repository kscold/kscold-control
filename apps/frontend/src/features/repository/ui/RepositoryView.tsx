import { useRef, useState } from 'react';
import { FolderGit2, Plus, Loader2, RefreshCw } from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import { useProjects } from '../model/useProjects';
import { ProjectCard } from './ProjectCard';
import { CreateProjectModal } from './CreateProjectModal';
import { ProjectBrowser } from './ProjectBrowser';
import { SearchField } from '@/shared/ui/SearchField';
import { RepositoryError } from './RepositoryError';

export function RepositoryView() {
  const { hasPermission } = usePermissions();
  const canWrite = hasPermission(PERMISSIONS.REPOSITORY_WRITE);
  const canDelete = hasPermission(PERMISSIONS.REPOSITORY_DELETE);
  const { projects, loading, failed, reload, create, remove } = useProjects();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState('');
  const opener = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const active = projects.find((project) => project.id === activeId);
  const filter = query.trim().toLowerCase();
  const visible = projects.filter(
    ({ name, description }) =>
      name.toLowerCase().includes(filter) ||
      description?.toLowerCase().includes(filter),
  );

  function showList() {
    setActiveId(null);
    requestAnimationFrame(() => {
      const target = opener.current?.isConnected
        ? opener.current
        : heading.current;
      target?.focus();
    });
  }

  return (
    <div className="h-full overflow-auto bg-gray-950 p-3 sm:p-5">
      <div
        className={`grid h-full min-h-[360px] min-w-0 gap-4 ${active ? 'grid-cols-1 xl:grid-cols-[17rem_minmax(0,1fr)]' : 'grid-cols-1'} grid-rows-[minmax(0,1fr)]`}
      >
        <section
          aria-label="프로젝트"
          className={`min-h-0 min-w-0 flex-col gap-3 ${active ? 'hidden xl:flex' : 'flex'}`}
        >
          <div className="flex shrink-0 items-center justify-between gap-1">
            <h1
              ref={heading}
              tabIndex={-1}
              className="flex min-w-0 items-center gap-2 whitespace-nowrap text-lg font-bold text-white outline-none sm:text-xl"
            >
              <FolderGit2 size={21} className="shrink-0 text-blue-400" />
              소스 저장소
            </h1>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={reload}
                disabled={loading}
                aria-label="프로젝트 새로고침"
                title="프로젝트 새로고침"
                className="grid size-11 shrink-0 place-items-center rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white"
              >
                <RefreshCw
                  size={16}
                  className={loading ? 'animate-spin' : ''}
                />
              </button>
              {canWrite && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    setCreateOpen(true);
                  }}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-2 text-xs font-medium text-white hover:bg-blue-500"
                >
                  <Plus size={16} />새 프로젝트
                </button>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="min-w-0 flex-1">
              <SearchField
                label="프로젝트 검색"
                clearLabel="프로젝트 검색 지우기"
                value={query}
                onChange={setQuery}
              />
            </div>
            {!failed && !loading && (
              <span
                role="status"
                className="text-xs tabular-nums text-gray-400"
              >
                {filter ? visible.length + ' / ' : ''}
                {projects.length}개
              </span>
            )}
          </div>
          {failed && !loading && (
            <RepositoryError
              message="프로젝트 목록을 불러오지 못했습니다."
              onRetry={reload}
            />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {projects.length === 0 && loading ? (
              <Loader2
                aria-label="프로젝트 조회 중"
                size={24}
                className="mx-auto my-12 animate-spin text-gray-400"
              />
            ) : !failed && visible.length === 0 ? (
              <p
                role="status"
                className="py-10 text-center text-sm text-gray-400"
              >
                {projects.length === 0
                  ? '아직 프로젝트가 없습니다'
                  : '검색 결과가 없습니다'}
              </p>
            ) : (
              <div
                className={`grid gap-2 p-0.5 ${active ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] sm:gap-3'}`}
              >
                {visible.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    isActive={project.id === activeId}
                    onSelect={(button) => {
                      opener.current = button;
                      setActiveId(project.id);
                    }}
                    onDelete={
                      canDelete
                        ? async () => {
                            await remove(project.id);
                            setActiveId((current) =>
                              current === project.id ? null : current,
                            );
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </section>
        {active && (
          <ProjectBrowser
            key={active.id}
            project={active}
            canWrite={canWrite}
            canDelete={canDelete}
            onBack={showList}
            onUploaded={reload}
          />
        )}
      </div>
      {canWrite && (
        <CreateProjectModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreate={async (input) => {
            const project = await create(input);
            opener.current = null;
            setQuery('');
            setActiveId(project.id);
          }}
        />
      )}
    </div>
  );
}
