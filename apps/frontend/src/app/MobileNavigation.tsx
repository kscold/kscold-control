import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LogOut, MoreHorizontal, Pencil, UserRound } from 'lucide-react';
import { ControlMark } from '@/shared/ui/ControlMark';
import { useAuthStore } from '@/shared/model';
import { Dialog } from '@/shared/ui/Dialog';
import { resolveMobileTabs, type NavigationItem } from './navigation';
import { MobileTabsEditor } from './MobileTabsEditor';

function readTabs(key: string | null): unknown {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function MobileNavigation({ items }: { items: NavigationItem[] }) {
  const { user, logout, impersonation } = useAuthStore();
  const { pathname } = useLocation();
  const [view, setView] = useState<'closed' | 'more' | 'edit'>('closed');
  const key = user && !impersonation ? `mobile-tabs:${user.id}` : null;
  const [saved, setSaved] = useState(() => readTabs(key));
  const tabs = resolveMobileTabs(items, saved);
  const more = items.filter((item) => !tabs.includes(item));
  const open = view !== 'closed';
  const inMore =
    pathname === '/account' || more.some((item) => item.to === pathname);

  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia?.('(min-width: 48rem)');
    if (!wide) return;
    const closeWhenWide = () => {
      if (wide.matches) setView('closed');
    };
    wide.addEventListener('change', closeWhenWide);
    return () => wide.removeEventListener('change', closeWhenWide);
  }, [open]);

  return (
    <>
      <nav
        aria-label="주요 화면"
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-gray-800 bg-gray-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        style={{
          gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))`,
        }}
      >
        {tabs.map(({ to, icon: Icon, tab }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex h-14 motion-safe:transition-colors flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'text-cyan-300' : 'text-gray-400 active:text-white'}`
            }
          >
            <Icon size={21} />
            {tab}
          </NavLink>
        ))}
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            setView('more');
          }}
          className={`flex h-14 motion-safe:transition-colors flex-col items-center justify-center gap-0.5 text-xs ${open || inMore ? 'text-cyan-300' : 'text-gray-400'}`}
        >
          <MoreHorizontal size={22} /> 더보기
        </button>
      </nav>
      <Dialog
        open={view === 'more'}
        onClose={() => setView('closed')}
        closeOnBackdrop
        title="더보기"
        icon={<ControlMark size={22} />}
        footer={
          <>
            {!impersonation && (
              <NavLink
                to="/account"
                onClick={() => setView('closed')}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gray-800 text-sm text-gray-200"
              >
                <UserRound size={17} />내 계정
              </NavLink>
            )}
            <button
              type="button"
              onClick={logout}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gray-800 text-sm text-gray-200"
            >
              <LogOut size={17} />
              로그아웃
            </button>
          </>
        }
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-gray-400">{user?.email}</p>
          {key && items.length > 1 && (
            <button
              type="button"
              onClick={() => setView('edit')}
              className="flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-xs text-blue-300"
            >
              <Pencil size={14} /> 하단 메뉴 편집
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {more.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setView('closed')}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1.5 rounded-lg px-1 py-3 text-center text-xs ${isActive ? 'bg-cyan-300/10 text-cyan-200 inset-ring inset-ring-cyan-300/25' : 'bg-gray-800 text-gray-200 active:bg-gray-700'}`
              }
            >
              <Icon size={21} />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </Dialog>
      {view === 'edit' && key && (
        <MobileTabsEditor
          items={items}
          tabs={tabs}
          onCancel={() => setView('more')}
          onSave={(paths) => {
            if (paths === null) localStorage.removeItem(key);
            else localStorage.setItem(key, JSON.stringify(paths));
            setSaved(paths);
            setView('closed');
          }}
        />
      )}
    </>
  );
}
