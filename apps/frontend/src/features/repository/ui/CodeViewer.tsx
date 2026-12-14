import { SelectField } from '@/shared/ui/FormControls';
import { useMemo, useState } from 'react';
import { Check, Copy, FileText, Loader2, GitCompare } from 'lucide-react';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github-dark.css';
import {
  useFileContent,
  useFileAtVersion,
  useProjectVersions,
} from '../model/useProjectTree';
import { DiffViewer } from './DiffViewer';
import { formatBytes, formatFullDateTime } from '@/shared/lib';
import { RepositoryError } from './RepositoryError';

interface CodeViewerProps {
  projectId: string;
  selectedPath: string;
}

export function CodeViewer({ projectId, selectedPath }: CodeViewerProps) {
  const [diffMode, setDiffMode] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'error' | null>(null);
  const {
    data: content,
    loading,
    failed,
    reload,
  } = useFileContent(projectId, selectedPath);

  if (loading)
    return (
      <Loader2
        size={20}
        aria-label="파일 조회 중"
        className="mx-auto my-12 animate-spin text-gray-400"
      />
    );
  if (failed || !content)
    return (
      <RepositoryError
        message="파일 내용을 불러오지 못했습니다."
        onRetry={reload}
      />
    );

  const isBinary = content.encoding === 'base64';
  const complete = !isBinary && !content.truncated;
  const language = detectLanguage(selectedPath);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('error');
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-gray-800 bg-gray-900/60 px-2 py-1">
        <div className="min-w-0 flex-1 pl-1">
          <div
            className="truncate text-left font-mono text-xs text-gray-200"
            title={selectedPath}
            dir="rtl"
          >
            <bdi dir="ltr">{selectedPath}</bdi>
          </div>
          <p className="mt-1 truncate text-[11px] text-gray-400">
            {language ? language + ' · ' : ''}
            {formatBytes(content.size)}
          </p>
        </div>
        {complete && (
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => {
                setDiffMode(!diffMode);
                setCopied(null);
              }}
              aria-pressed={diffMode}
              title={diffMode ? '현재 내용 보기' : '버전 비교'}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium ${diffMode ? 'bg-emerald-500/15 text-emerald-200' : 'text-gray-300 hover:bg-gray-800 hover:text-white'}`}
            >
              {diffMode ? <FileText size={16} /> : <GitCompare size={16} />}
              {diffMode ? '현재 내용' : '버전 비교'}
            </button>
            {!diffMode && (
              <button
                type="button"
                onClick={() => void copy(content.content)}
                className="grid size-11 place-items-center rounded-md text-gray-300 hover:bg-gray-800 hover:text-white"
                aria-label="내용 복사"
                title="내용 복사"
              >
                {copied === 'ok' ? (
                  <Check size={17} className="text-emerald-300" />
                ) : (
                  <Copy size={16} />
                )}
              </button>
            )}
          </div>
        )}
      </div>
      {copied === 'ok' && (
        <span role="status" className="sr-only">
          복사했습니다.
        </span>
      )}
      {copied === 'error' && (
        <p role="alert" className="px-3 py-2 text-xs text-amber-200">
          클립보드에 복사하지 못했습니다.
        </p>
      )}
      {isBinary ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-sm text-gray-400">
          <FileText size={30} />
          바이너리 파일은 미리볼 수 없습니다
        </div>
      ) : diffMode ? (
        <VersionComparison
          projectId={projectId}
          selectedPath={selectedPath}
          current={content.content}
        />
      ) : (
        <>
          {content.truncated && (
            <p
              role="status"
              className="bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              파일 앞부분만 표시됩니다.
            </p>
          )}
          <SourceCode text={content.content} language={language} />
        </>
      )}
    </div>
  );
}

function SourceCode({
  text,
  language,
}: {
  text: string;
  language: string | null;
}) {
  const highlighted = useMemo(
    () => renderHighlighted(text, language),
    [text, language],
  );
  const lineCount = text.split('\n').length;
  return (
    <div className="min-h-0 flex-1 overflow-x-auto bg-[#0d1117]">
      <div className="flex w-max min-w-full font-mono text-xs leading-5">
        <div
          aria-hidden="true"
          className="sticky left-0 select-none border-r border-gray-800 bg-gray-900 px-2 py-3 text-right text-gray-400"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <pre className="flex-1 py-3">
          <code
            className={`hljs block px-3 ${language ? 'language-' + language : ''}`}
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
        </pre>
      </div>
    </div>
  );
}

interface ComparisonProps extends CodeViewerProps {
  current: string;
}

function VersionComparison({
  projectId,
  selectedPath,
  current,
}: ComparisonProps) {
  const [choice, setChoice] = useState('');
  const {
    data: versions,
    loading,
    failed,
    reload,
  } = useProjectVersions(projectId);

  if (loading)
    return (
      <Loader2
        size={20}
        aria-label="버전 조회 중"
        className="mx-auto my-10 animate-spin text-gray-400"
      />
    );
  if (failed || !versions)
    return (
      <RepositoryError
        message="버전 목록을 불러오지 못했습니다."
        onRetry={reload}
      />
    );
  if (!versions.length)
    return (
      <p role="status" className="p-4 text-center text-sm text-gray-400">
        저장된 버전이 없습니다
      </p>
    );

  // 업로드 직후에는 최신 저장본이 현재 파일과 같아 그 직전 저장본부터 비교한다.
  const versionId = choice || (versions[1] ?? versions[0]).id;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-gray-800 px-3 py-1">
        <span className="shrink-0 text-xs text-gray-400">비교 기준</span>
        <SelectField
          aria-label="비교할 버전"
          value={versionId}
          onChange={(event) => setChoice(event.target.value)}
          className="flex-1"
        >
          {versions.map((version, index) => (
            <option key={version.id} value={version.id}>
              {formatFullDateTime(version.createdAt)}
              {index === 0 ? ' (최신)' : ''}
            </option>
          ))}
        </SelectField>
      </div>
      <FileComparison
        key={versionId}
        projectId={projectId}
        selectedPath={selectedPath}
        current={current}
        versionId={versionId}
      />
    </div>
  );
}

function FileComparison({
  projectId,
  selectedPath,
  current,
  versionId,
}: ComparisonProps & { versionId: string }) {
  const {
    data: before,
    loading,
    failed,
    reload,
  } = useFileAtVersion(projectId, selectedPath, versionId);
  if (loading)
    return (
      <Loader2
        size={20}
        aria-label="비교 파일 조회 중"
        className="mx-auto my-10 animate-spin text-gray-400"
      />
    );
  if (failed || !before)
    return (
      <RepositoryError
        message="비교 파일을 불러오지 못했습니다."
        onRetry={reload}
      />
    );
  if (before.found && (before.truncated || before.encoding === 'base64')) {
    return (
      <p role="status" className="p-4 text-sm text-amber-200">
        선택한 버전은 전체 텍스트가 없어 비교할 수 없습니다.
      </p>
    );
  }
  return (
    <div className="min-h-0 flex-1">
      <DiffViewer
        beforeText={before.found ? before.content : ''}
        afterText={current}
        beforeMissing={!before.found}
      />
    </div>
  );
}

const LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  java: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  go: 'go',
  rs: 'rust',
  rb: 'ruby',
  php: 'php',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  sql: 'sql',
  html: 'xml',
  htm: 'xml',
  xml: 'xml',
  css: 'css',
  scss: 'scss',
  less: 'less',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  md: 'markdown',
  markdown: 'markdown',
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  r: 'r',
  lua: 'lua',
  pl: 'perl',
  diff: 'diff',
  patch: 'diff',
};

function detectLanguage(path: string | null): string | null {
  if (!path) return null;
  const file = path.split('/').filter(Boolean).pop() ?? '';
  const lower = file.toLowerCase();
  if (lower === 'dockerfile') return 'dockerfile';
  if (lower === 'makefile') return 'makefile';
  const ext = lower.includes('.') ? (lower.split('.').pop() ?? '') : '';
  return LANGUAGE_MAP[ext] ?? null;
}

function renderHighlighted(code: string, language: string | null): string {
  if (language && hljs.getLanguage(language)) {
    try {
      return hljs.highlight(code, { language, ignoreIllegals: true }).value;
    } catch {
      // 실패하면 아래 자동 감지로 넘어간다
    }
  }
  try {
    return hljs.highlightAuto(code).value;
  } catch {
    return escapeHtml(code);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
