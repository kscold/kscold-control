import { SearchField } from '@/shared/ui/SearchField';
import type { ReactNode, RefObject } from 'react';
import { ChevronDown } from 'lucide-react';

interface MaintenanceFiltersProps {
  searchRef: RefObject<HTMLInputElement>;
  label: string;
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  children: ReactNode;
}

export function MaintenanceFilters({
  searchRef,
  label,
  placeholder,
  query,
  onQueryChange,
  children,
}: MaintenanceFiltersProps) {
  return (
    <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_9rem]">
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <SearchField
          label={label}
          placeholder={placeholder}
          value={query}
          onChange={onQueryChange}
          inputRef={searchRef}
        />
      </div>

      {children}
    </div>
  );
}

interface MaintenanceSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
}

export function MaintenanceSelect({
  label,
  value,
  onChange,
  options,
}: MaintenanceSelectProps) {
  return (
    <div className="relative min-w-0">
      <select
        className="h-11 w-full min-w-0 appearance-none rounded-lg border border-gray-700 bg-gray-900 pl-2 pr-7 text-sm text-gray-200 forced-colors:appearance-auto"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 forced-colors:hidden"
      />
    </div>
  );
}
