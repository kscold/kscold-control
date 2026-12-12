import { useRef, type KeyboardEvent } from 'react';
import { CalendarClock, FolderX, HardDrive } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
  AutomationsView,
  StorageOverviewView,
  WorktreeCleanupView,
} from '@/features/maintenance';

const TABS = [
  {
    key: 'storage',
    label: '저장공간 현황',
    icon: HardDrive,
    panel: StorageOverviewView,
  },
  {
    key: 'automations',
    label: '자동 작업',
    icon: CalendarClock,
    panel: AutomationsView,
  },
  {
    key: 'worktrees',
    label: '작업 폴더 정리',
    icon: FolderX,
    panel: WorktreeCleanupView,
  },
] as const;

export function MaintenancePage() {
  const [params, setParams] = useSearchParams();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const active = TABS.find((tab) => tab.key === params.get('tab')) ?? TABS[0];

  // 측정에 시간이 걸리므로 방향키로는 초점만 옮기고 선택할 때 화면을 불러온다.
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = TABS.length;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + count - 1) % count;
        break;
      case 'ArrowRight':
        next = (index + 1) % count;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    buttons.current[next]?.focus();
  }

  function selectTab(key: string) {
    if (key === active.key) return;
    const next = new URLSearchParams(params);
    if (key === 'storage') next.delete('tab');
    else next.set('tab', key);
    setParams(next);
  }

  return (
    <div className="h-full overflow-auto bg-gray-950 p-4 sm:p-6">
      <div
        role="tablist"
        aria-label="저장공간 메뉴"
        className="mb-4 grid grid-cols-3 border-b border-gray-800 sm:flex sm:gap-1"
      >
        {TABS.map((tab, index) => {
          const selected = tab === active;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              ref={(button) => {
                buttons.current[index] = button;
              }}
              type="button"
              id={`maintenance-tab-${tab.key}`}
              role="tab"
              aria-selected={selected}
              aria-controls={`maintenance-panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              onKeyDown={(event) => moveFocus(event, index)}
              onClick={() => selectTab(tab.key)}
              className={`-mb-px flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 border-b-2 py-2 text-xs transition-colors focus-visible:outline-sky-300 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${selected ? 'border-sky-400 text-white' : 'border-transparent text-gray-400 hover:text-gray-200'}`}
            >
              <Icon size={16} aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>
      {TABS.map(({ key, panel: Panel }) => (
        <div
          key={key}
          role="tabpanel"
          id={`maintenance-panel-${key}`}
          aria-labelledby={`maintenance-tab-${key}`}
          hidden={active.key !== key}
          tabIndex={0}
        >
          {active.key === key && <Panel />}
        </div>
      ))}
    </div>
  );
}
