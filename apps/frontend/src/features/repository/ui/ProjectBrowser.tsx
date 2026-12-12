import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Upload,
  Code2,
  AlertTriangle,
  X,
  History,
  ArrowLeft,
  FolderTree,
  FileText,
  Download,
} from 'lucide-react';
import { useProjectArchive } from '../model/useProjectArchive';
import { useProjectTree } from '../model/useProjectTree';
import { formatBytes } from '@/shared/lib';
import { FileTreeView } from './FileTreeView';
import { CodeViewer } from './CodeViewer';
import { UploadDropzone } from './UploadDropzone';
import { VersionList } from './VersionList';
import { RepositoryError } from './RepositoryError';
import type {
  RepositoryProject,
  RepositoryUploadActivity,
} from '@/entities/project';

interface ProjectBrowserProps {
  project: RepositoryProject;
  canWrite: boolean;
  canDelete: boolean;
  onBack: () => void;
  onUploaded: () => void;
}

const tabs = [
  { id: 'browse', label: '파일', icon: Code2 },
  { id: 'upload', label: '업로드', icon: Upload },
  { id: 'versions', label: '버전', icon: History },
] as const;

type Tab = (typeof tabs)[number]['id'];

export function ProjectBrowser({
  project,
  canWrite,
  canDelete,
  onBack,
  onUploaded,
}: ProjectBrowserProps) {
  const [tab, setTab] = useState<Tab>('browse');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [uploadActivity, setUploadActivity] =
    useState<RepositoryUploadActivity | null>(null);
  const { data: tree, loading, failed, reload } = useProjectTree(project.id);
  const archive = useProjectArchive(project.id);
  const heading = useRef<HTMLHeadingElement>(null);
  const fileList = useRef<HTMLDivElement>(null);
  const backToFiles = useRef<HTMLButtonElement>(null);
  const isUploading =
    uploadActivity?.phase === 'preparing' ||
    uploadActivity?.phase === 'uploading';

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  function showFiles() {
    const selected =
      fileList.current?.querySelector<HTMLButtonElement>('[aria-current]');
    setSelectedPath(null);
    requestAnimationFrame(() => selected?.focus());
  }

  function refreshProject() {
    setSelectedPath(null);
    onUploaded();
    void reload();
    setTab('browse');
  }

  const statusTone =
    uploadActivity?.phase === 'success'
      ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-100'
      : uploadActivity?.phase === 'error'
        ? 'border-rose-400/25 bg-rose-500/10 text-rose-100'
        : uploadActivity?.phase === 'paused'
          ? 'border-amber-400/25 bg-amber-500/10 text-amber-100'
          : 'border-blue-400/25 bg-blue-500/10 text-blue-100';

  return (
    <section
      aria-label="프로젝트 상세"
      className="@container/browser flex min-h-0 min-w-0 flex-col overflow-hidden"
    >
      <div className="shrink-0">
        <div className="flex flex-col gap-2 pb-2 @min-[38rem]/browser:flex-row @min-[38rem]/browser:items-center @min-[38rem]/browser:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              title="프로젝트 목록"
              aria-label="프로젝트 목록"
              disabled={isUploading}
              onClick={onBack}
              className="grid size-11 shrink-0 place-items-center rounded-lg border border-gray-800 text-gray-300 hover:bg-gray-800 disabled:opacity-50"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0 flex-1">
              <h2
                ref={heading}
                tabIndex={-1}
                title={project.name}
                className="truncate text-base font-semibold text-white outline-none"
              >
                {project.name}
              </h2>
              {project.description && (
                <p className="truncate text-xs text-gray-400">
                  {project.description}
                </p>
              )}
            </div>
            <button
              type="button"
              title="프로젝트 다운로드"
              aria-label="현재 프로젝트 다운로드"
              disabled={isUploading || archive.downloading}
              onClick={archive.download}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-60"
            >
              {archive.downloading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Download size={17} />
              )}
            </button>
          </div>
          <div
            role="group"
            aria-label="저장소 보기"
            className="flex shrink-0 gap-1 rounded-lg border border-gray-800 bg-gray-900 p-0.5"
          >
            {tabs.map(({ id, label, icon: Icon }) =>
              id === 'upload' && !canWrite ? null : (
                <button
                  type="button"
                  key={id}
                  aria-pressed={tab === id}
                  disabled={isUploading && id !== 'upload'}
                  onClick={() => {
                    setTab(id);
                    if (id === 'browse' && tab === 'browse') showFiles();
                  }}
                  className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors disabled:opacity-50 ${tab === id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ),
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-lg border border-gray-800 bg-gray-900/40">
        {archive.error && (
          <p role="alert" className="px-3 py-2 text-sm text-rose-300">
            {archive.error}
          </p>
        )}
        {uploadActivity && (
          <div
            className={`max-h-[35%] shrink-0 overflow-y-auto border-b p-3 [overflow-wrap:anywhere] ${statusTone}`}
            data-testid="repository-upload-activity"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {uploadActivity.phase === 'success' ? (
                    <CheckCircle2 size={16} />
                  ) : uploadActivity.phase === 'error' ? (
                    <AlertTriangle size={16} />
                  ) : (
                    <Loader2
                      size={16}
                      className={isUploading ? 'animate-spin' : ''}
                    />
                  )}
                  <span>{uploadActivity.message}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs opacity-90">
                  <span>
                    {uploadActivity.phase === 'success'
                      ? '반영 완료'
                      : '서버 수신'}{' '}
                    {uploadActivity.uploadedCount}/{uploadActivity.totalFiles}
                  </span>
                  <span>
                    배치 {uploadActivity.batchCurrent}/
                    {uploadActivity.batchTotal}
                  </span>
                  <span>{formatBytes(uploadActivity.totalBytes)}</span>
                  {uploadActivity.transportProgress !== null && (
                    <span>전송 {uploadActivity.transportProgress}%</span>
                  )}
                  {uploadActivity.sessionStatus && (
                    <span>세션 {uploadActivity.sessionStatus}</span>
                  )}
                  {uploadActivity.filteredCount > 0 && (
                    <span>제외 {uploadActivity.filteredCount}개</span>
                  )}
                </div>
                {uploadActivity.error && (
                  <p className="mt-2 text-xs text-rose-200">
                    {uploadActivity.error}
                  </p>
                )}
                {uploadActivity.failedFiles.length > 0 && (
                  <p className="mt-2 text-xs text-amber-100/90">
                    실패 파일:{' '}
                    {uploadActivity.failedFiles.slice(0, 5).join(', ')}
                    {uploadActivity.failedFiles.length > 5 && (
                      <span> 외 {uploadActivity.failedFiles.length - 5}개</span>
                    )}
                  </p>
                )}
                {uploadActivity.resumable &&
                  uploadActivity.phase === 'paused' && (
                    <p className="mt-2 text-xs text-amber-100/80">
                      업로드 탭에서 같은 폴더를 다시 선택하면 실패/미완료 배치만
                      이어서 업로드할 수 있습니다.
                    </p>
                  )}
              </div>
              <div className="flex items-center gap-2">
                {uploadActivity.phase === 'success' && (
                  <button
                    onClick={() => setTab('browse')}
                    className="rounded-lg border border-white/10 bg-black/20 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-black/30"
                  >
                    소스 보기
                  </button>
                )}
                <button
                  onClick={() => setUploadActivity(null)}
                  disabled={isUploading}
                  className="grid size-11 place-items-center rounded-lg border border-white/10 bg-black/20 p-1.5 text-white/80 transition hover:bg-black/30 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="업로드 상태 닫기"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/20">
              <div
                className="h-full rounded-full bg-current transition-all duration-300"
                style={{ width: `${Math.max(uploadActivity.progress, 4)}%` }}
              />
            </div>
          </div>
        )}

        {tab === 'browse' ? (
          <div className="flex min-h-0 flex-1">
            <div
              ref={fileList}
              className={`${selectedPath ? 'hidden' : 'flex'} min-h-0 w-full min-w-0 flex-col @min-[42rem]/browser:flex @min-[42rem]/browser:w-[32%] @min-[42rem]/browser:max-w-72 @min-[42rem]/browser:border-r @min-[42rem]/browser:border-gray-800`}
            >
              {loading ? (
                <Loader2
                  size={20}
                  aria-label="파일 목록 조회 중"
                  className="mx-auto my-12 animate-spin text-gray-400"
                />
              ) : failed || !tree ? (
                <RepositoryError
                  message="파일 목록을 불러오지 못했습니다."
                  onRetry={reload}
                />
              ) : (
                <FileTreeView
                  tree={tree}
                  selectedPath={selectedPath}
                  onSelect={(path) => {
                    setSelectedPath(path);
                    requestAnimationFrame(() =>
                      backToFiles.current?.focus({ preventScroll: true }),
                    );
                  }}
                  onStartUpload={canWrite ? () => setTab('upload') : undefined}
                />
              )}
            </div>
            {selectedPath ? (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <button
                  ref={backToFiles}
                  type="button"
                  onClick={showFiles}
                  className="flex min-h-11 shrink-0 items-center gap-2 border-b border-gray-800 px-3 text-sm text-blue-300 @min-[42rem]/browser:hidden"
                >
                  <FolderTree size={16} />
                  파일 목록
                </button>
                <CodeViewer
                  key={selectedPath}
                  projectId={project.id}
                  selectedPath={selectedPath}
                />
              </div>
            ) : (
              <div className="hidden flex-1 flex-col items-center justify-center gap-3 text-sm text-gray-400 @min-[42rem]/browser:flex">
                <FileText size={30} className="text-gray-600" />
                선택한 파일이 없습니다
              </div>
            )}
          </div>
        ) : tab === 'upload' && canWrite ? (
          <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
            <UploadDropzone
              project={project}
              onUploadActivityChange={setUploadActivity}
              onUploaded={refreshProject}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
            <VersionList
              projectId={project.id}
              canWrite={canWrite}
              canDelete={canDelete}
              onRestored={refreshProject}
            />
          </div>
        )}
      </div>
    </section>
  );
}
