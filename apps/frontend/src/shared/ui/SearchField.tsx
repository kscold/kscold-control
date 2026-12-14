import { useRef, type RefObject } from 'react';
import { Search, X } from 'lucide-react';
import { TextInput } from './FormControls';

interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  title?: string;
  clearLabel?: string;
  inputRef?: RefObject<HTMLInputElement>;
}

export function SearchField({
  label,
  value,
  onChange,
  placeholder = label,
  title,
  clearLabel = '검색어 지우기',
  inputRef,
}: SearchFieldProps) {
  const localRef = useRef<HTMLInputElement>(null);
  const input = inputRef ?? localRef;

  function clear() {
    onChange('');
    input.current?.focus();
  }

  return (
    <div className="form-search relative flex h-11 min-w-0 flex-1 items-center">
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 text-gray-400"
      />
      <TextInput
        ref={input}
        type="search"
        aria-label={label}
        title={title}
        placeholder={placeholder}
        value={value}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !value || event.nativeEvent.isComposing)
            return;
          event.preventDefault();
          event.stopPropagation();
          clear();
        }}
      />
      {value && (
        <button
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-gray-400 hover:text-white"
          onClick={clear}
        >
          <X
            size={16}
            className="motion-safe:animate-in fade-in zoom-in-90 duration-150"
          />
        </button>
      )}
    </div>
  );
}
