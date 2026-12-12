import { Search, X } from 'lucide-react';
import { useRef } from 'react';

interface RepositorySearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function RepositorySearch({
  label,
  value,
  onChange,
}: RepositorySearchProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 pl-3 focus-within:border-blue-400">
      <Search size={16} className="shrink-0 text-gray-400" />
      <input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 min-w-0 flex-1 bg-transparent text-base text-gray-100 outline-none placeholder:text-gray-400 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label={label + ' 지우기'}
          title="검색어 지우기"
          className="grid size-11 shrink-0 place-items-center text-gray-400 hover:text-white"
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
