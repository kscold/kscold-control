import { useEffect, useRef, useState } from 'react';
import { RefreshCw, ScrollText } from 'lucide-react';
import { Dialog } from '@/shared/ui';
import { containerOpsService } from '../api/container-ops.service';

const LINE_OPTIONS = [100, 300, 1000] as const;

interface ContainerLogsDialogProps {
  open: boolean;
  dockerId: string;
  name: string;
  onClose: () => void;
}

export function ContainerLogsDialog({
  open,
  dockerId,
  name,
  onClose,
}: ContainerLogsDialogProps) {
  const [lines, setLines] = useState<number>(300);
  const [revision, setRevision] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const viewport = useRef<HTMLPreElement>(null);
  const loading = text === null && !error;

  useEffect(() => {
    setText(null);
    setError(null);
    if (!open) return;
    const request = new AbortController();
    void containerOpsService.getLogs(dockerId, lines, request.signal).then(
      (value) => {
        if (!request.signal.aborted) setText(value);
      },
      (reason: unknown) => {
        if (request.signal.aborted) return;
        setError(
          reason instanceof Error && reason.message
            ? reason.message
            : '로그를 불러오지 못했습니다.',
        );
      },
    );
    return () => request.abort();
  }, [open, dockerId, lines, revision]);

  useEffect(() => {
    const el = viewport.current;
    if (el && text) el.scrollTop = el.scrollHeight;
  }, [text]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      closeOnBackdrop
      icon={<ScrollText size={18} className="text-sky-300" />}
      title="컨테이너 로그"
      description={
        <span title={name} className="line-clamp-2 [overflow-wrap:anywhere]">
          {name}
        </span>
      }
      footer={
        <div className="flex w-full gap-2">
          <div
            className="grid min-w-0 flex-1 grid-cols-3 gap-1"
            role="group"
            aria-label="조회 줄 수"
          >
            {LINE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={lines === option}
                onClick={() => setLines(option)}
                className="min-h-11 rounded-lg bg-gray-800 text-sm text-gray-300 aria-pressed:bg-blue-600 aria-pressed:text-white"
              >
                {option}줄
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="로그 새로고침"
            title="로그 새로고침"
            disabled={loading}
            onClick={() => setRevision((v) => v + 1)}
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? 'motion-safe:animate-spin' : ''}
            />
          </button>
        </div>
      }
    >
      {error ? (
        <p
          role="alert"
          className="text-sm text-rose-300 [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      ) : (
        <pre
          ref={viewport}
          tabIndex={0}
          aria-label="최근 로그"
          aria-busy={loading}
          className="max-h-[min(60dvh,calc(100dvh-15rem))] overflow-auto overscroll-contain whitespace-pre-wrap rounded-lg bg-black/60 p-3 font-mono text-xs leading-5 text-gray-200 [overflow-wrap:anywhere]"
        >
          {loading ? '불러오는 중…' : text || '로그가 없습니다.'}
        </pre>
      )}
    </Dialog>
  );
}
