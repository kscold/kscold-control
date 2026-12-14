import { useRef, type KeyboardEvent } from 'react';
import { Boxes } from 'lucide-react';

export interface ServiceTab {
  id: string;
  label: string;
}

interface ServiceTabsProps {
  tabs: ServiceTab[];
  activeId: string;
  onSelect: (id: string) => void;
  /** 끝에 붙는 Docker 컨테이너 탭 id (없으면 붙이지 않음) */
  dockerTabId?: string;
}

/** 서비스 탭. 휴대폰에서는 옆으로 밀어 보고, 화살표·Home·End 로 옮겨 다닌다 */
export function ServiceTabs({
  tabs,
  activeId,
  onSelect,
  dockerTabId,
}: ServiceTabsProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const all = dockerTabId
    ? [...tabs, { id: dockerTabId, label: 'Docker 컨테이너' }]
    : tabs;

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = all.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    buttons.current[next]?.focus();
    onSelect(all[next].id);
  }

  return (
    <div
      role="tablist"
      aria-label="서비스"
      className="flex shrink-0 gap-1 overflow-x-auto border-b border-gray-800 [scrollbar-width:none]"
    >
      {all.map((tab, index) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            ref={(button) => {
              buttons.current[index] = button;
            }}
            type="button"
            role="tab"
            id={`log-service-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls="log-service-panel"
            tabIndex={selected ? 0 : -1}
            onKeyDown={(event) => moveFocus(event, index)}
            onClick={() => onSelect(tab.id)}
            className={`-mb-px flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${
              selected
                ? 'border-amber-400 font-semibold text-amber-400'
                : 'border-transparent text-gray-400 hover:text-gray-100'
            }`}
          >
            {tab.id === dockerTabId && <Boxes size={16} aria-hidden="true" />}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
