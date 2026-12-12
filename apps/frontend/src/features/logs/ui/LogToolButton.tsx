import type { LucideIcon } from 'lucide-react';

interface LogToolButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  busy?: boolean;
}

export function LogToolButton({
  icon: Icon,
  label,
  disabled,
  active,
  busy,
  onClick,
}: LogToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={`flex size-11 shrink-0 items-center justify-center rounded-lg border disabled:opacity-40
        ${active ? 'border-blue-400 bg-blue-950 text-blue-200' : 'border-gray-700 text-gray-300 hover:bg-gray-800 hover:text-white'}`}
    >
      <Icon
        size={17}
        className={busy ? 'motion-safe:animate-spin' : undefined}
      />
    </button>
  );
}
