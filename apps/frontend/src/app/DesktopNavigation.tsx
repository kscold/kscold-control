import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, PanelLeftClose, PanelLeftOpen, UserRound } from 'lucide-react';
import { useAuthStore } from '@/shared/model';
import { ControlMark } from '@/shared/ui/ControlMark';
import type { NavigationItem } from './navigation';

const TABLET = '(min-width: 48rem) and (max-width: 63.999rem)';

export function DesktopNavigation({ items }: { items: NavigationItem[] }) {
  const { user, logout, impersonation } = useAuthStore();
  const [compact, setCompact] = useState(
    () => window.matchMedia?.(TABLET).matches ?? false,
  );
  useEffect(() => {
    const tablet = window.matchMedia?.(TABLET);
    if (!tablet) return;
    const reset = () => setCompact(tablet.matches);
    tablet.addEventListener('change', reset);
    return () => tablet.removeEventListener('change', reset);
  }, []);

  const toggle = compact ? '메뉴 펼치기' : '메뉴 접기';
  const ToggleIcon = compact ? PanelLeftOpen : PanelLeftClose;
  const row = `flex w-full items-center rounded-lg text-sm motion-safe:transition-colors ${compact ? 'justify-center min-h-11' : 'min-h-10 gap-3 px-3'}`;
  const inactive = 'text-gray-300 hover:bg-gray-800 hover:text-white';
  const link = (active: boolean, keys = false) =>
    `${row} ${!active ? inactive : keys ? 'bg-amber-400 text-gray-950' : 'bg-cyan-300/10 font-medium text-cyan-200 inset-ring inset-ring-cyan-300/25'}`;

  return (
    <aside
      className={`hidden h-dvh shrink-0 flex-col border-r border-gray-800 bg-gray-900 md:flex ${compact ? 'w-[4.5rem]' : 'w-60'}`}
    >
      <div className="flex items-center justify-center gap-1 border-b border-gray-800 p-3">
        {!compact && <ControlMark size={32} />}
        <div className={compact ? 'sr-only' : 'min-w-0 flex-1 pl-1'}>
          <h1 className="text-base font-bold text-white">kscold-control</h1>
          <p
            className="mt-1 truncate text-xs text-gray-400"
            title={user?.email}
          >
            {user?.email}
          </p>
        </div>
        <button
          type="button"
          title={toggle}
          aria-label={toggle}
          aria-expanded={!compact}
          onClick={() => setCompact((value) => !value)}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white"
        >
          <ToggleIcon size={19} />
        </button>
      </div>
      <nav
        aria-label="전체 메뉴"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3"
      >
        {items.map(({ icon: Icon, to, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            title={compact ? label : undefined}
            className={({ isActive }) => link(isActive, to === '/keys')}
          >
            <Icon size={18} />
            <span className={compact ? 'sr-only' : undefined}>{label}</span>
          </NavLink>
        ))}
        {items.length === 0 && !compact && (
          <p className="rounded-lg bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
            관리자 승인 후 허용된 메뉴가 표시됩니다.
          </p>
        )}
      </nav>
      <div className="space-y-1 border-t border-gray-800 p-3">
        {!impersonation && (
          <NavLink
            to="/account"
            title={compact ? '내 계정' : undefined}
            className={({ isActive }) => link(isActive)}
          >
            <UserRound size={18} />
            <span className={compact ? 'sr-only' : undefined}>내 계정</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={logout}
          title={compact ? '로그아웃' : undefined}
          className={`${row} ${inactive}`}
        >
          <LogOut size={18} />
          <span className={compact ? 'sr-only' : undefined}>로그아웃</span>
        </button>
      </div>
    </aside>
  );
}
