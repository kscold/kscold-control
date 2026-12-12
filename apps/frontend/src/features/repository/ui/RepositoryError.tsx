import { AlertCircle, RefreshCw } from 'lucide-react';

interface RepositoryErrorProps {
  message: string;
  onRetry: () => void;
}

export function RepositoryError({ message, onRetry }: RepositoryErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-3 border-l-2 border-amber-400 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
    >
      <span className="flex items-center gap-2">
        <AlertCircle size={16} className="shrink-0" />
        {message}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-white"
      >
        <RefreshCw size={14} /> 다시 시도
      </button>
    </div>
  );
}
