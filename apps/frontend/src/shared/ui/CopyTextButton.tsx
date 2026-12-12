import { useEffect, useRef, useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';

type CopyState = 'idle' | 'pending' | 'done' | 'failed';

export function CopyTextButton({
  text,
  label,
}: {
  text: string;
  label: string;
}) {
  const [state, setState] = useState<CopyState>('idle');
  const version = useRef(0);

  useEffect(() => {
    setState('idle');
    return () => {
      version.current += 1;
    };
  }, [text]);

  useEffect(() => {
    if (state !== 'done') return;
    const timer = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    const current = version.current;
    setState('pending');
    try {
      await navigator.clipboard.writeText(text);
      if (current === version.current) setState('done');
    } catch {
      if (current === version.current) setState('failed');
    }
  }

  const result =
    state === 'failed' ? '복사 실패' : state === 'done' ? '복사됨' : '';
  return (
    <button
      type="button"
      aria-label={label}
      title={state === 'failed' ? '복사 실패, 다시 시도' : result || label}
      className="grid size-11 shrink-0 place-items-center rounded-md text-gray-300 transition-colors hover:bg-gray-700 hover:text-white focus-visible:outline-sky-400"
      onClick={copy}
      disabled={state === 'pending'}
    >
      <span
        role="status"
        className={`whitespace-normal break-keep text-center text-xs font-medium ${state === 'failed' ? 'text-rose-300' : state === 'done' ? 'text-emerald-300' : ''}`}
      >
        {state === 'idle' && <Copy size={16} />}
        {state === 'pending' && (
          <Loader2 size={16} className="motion-safe:animate-spin" />
        )}
        {result}
      </span>
    </button>
  );
}
