import { useState } from 'react';
import { FolderGit2, Trash2, Download, Loader2 } from 'lucide-react';
import type { RepositoryProject } from '@/entities/project';
import { useProjectArchive } from '../model/useProjectArchive';
import { formatBytes } from '@/shared/lib';

interface ProjectCardProps {
  project: RepositoryProject;
  isActive: boolean;
  onSelect: (button: HTMLButtonElement) => void;
  onDelete?: () => Promise<void>;
}

export function ProjectCard({
  project,
  isActive,
  onSelect,
  onDelete,
}: ProjectCardProps) {
  const archive = useProjectArchive(project.id);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const pending = deleting || archive.downloading;

  async function handleDelete() {
    if (
      pending ||
      !onDelete ||
      !window.confirm(`"${project.name}" 프로젝트를 삭제할까요?`)
    )
      return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete();
    } catch {
      setDeleteError('프로젝트를 삭제하지 못했습니다.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className={`relative flex min-w-0 flex-col rounded-lg border px-3 pt-3 transition-colors ${isActive ? 'border-amber-400 bg-blue-950/30' : 'border-gray-800 bg-gray-900/60 hover:border-gray-600'}`}
    >
      <button
        type="button"
        aria-label={project.name + ' 열기'}
        aria-current={isActive ? 'true' : undefined}
        disabled={deleting}
        title={project.name}
        onClick={(event) => onSelect(event.currentTarget)}
        className="flex min-h-11 w-full flex-col gap-2 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-blue-400"
      >
        <span className="flex w-full items-center gap-2">
          <FolderGit2 size={17} className="shrink-0 text-blue-400" />
          <span className="truncate text-sm font-semibold text-white">
            {project.name}
          </span>
        </span>
        {project.description && (
          <span className="line-clamp-2 w-full text-xs text-gray-400 [overflow-wrap:anywhere]">
            {project.description}
          </span>
        )}
      </button>
      <div className="mt-auto flex items-center justify-between gap-1 text-xs text-gray-400">
        <div className="flex flex-wrap gap-x-2 py-1">
          <span>{project.fileCount.toLocaleString()}개</span>
          <span>{formatBytes(Number(project.totalSize))}</span>
          <time dateTime={project.updatedAt}>
            {new Date(project.updatedAt).toLocaleDateString('ko-KR', {
              year: '2-digit',
              month: 'numeric',
              day: 'numeric',
            })}
          </time>
        </div>
        <div className="relative flex shrink-0">
          <button
            type="button"
            title="프로젝트 다운로드"
            aria-label={project.name + ' 다운로드'}
            disabled={pending}
            onClick={archive.download}
            className="grid size-11 place-items-center rounded-lg hover:bg-gray-800 hover:text-white disabled:opacity-60"
          >
            {archive.downloading ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
          </button>
          {onDelete && (
            <button
              type="button"
              title="프로젝트 삭제"
              aria-label={project.name + ' 삭제'}
              disabled={pending}
              onClick={handleDelete}
              className="grid size-11 place-items-center rounded-lg hover:bg-rose-950 hover:text-rose-300 disabled:opacity-60"
            >
              {deleting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Trash2 size={16} />
              )}
            </button>
          )}
        </div>
      </div>
      {(deleteError || archive.error) && (
        <p role="alert" className="pb-3 text-xs text-rose-300">
          {[deleteError, archive.error].filter(Boolean).join(' ')}
        </p>
      )}
    </div>
  );
}
