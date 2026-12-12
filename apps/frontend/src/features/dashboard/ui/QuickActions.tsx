import { Link } from 'react-router-dom';
import {
  Activity,
  FileText,
  Terminal,
  Container,
  KeyRound,
} from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';

const actions = [
  {
    permission: PERMISSIONS.SYSTEM_READ,
    to: '/uptime',
    icon: Activity,
    title: '서비스 감시',
  },
  {
    permission: PERMISSIONS.SYSTEM_READ,
    to: '/logs',
    icon: FileText,
    title: '시스템 로그',
  },
  {
    permission: PERMISSIONS.DOCKER_READ,
    to: '/docker',
    icon: Container,
    title: 'Docker 관리',
  },
  {
    permission: PERMISSIONS.TERMINAL_ACCESS,
    to: '/terminal',
    icon: Terminal,
    title: '터미널',
  },
  {
    permission: PERMISSIONS.SECRETS_READ,
    to: '/keys',
    icon: KeyRound,
    title: '운영 키 관리',
  },
];

export function QuickActions() {
  const { hasPermission } = usePermissions();
  const available = actions.filter((action) =>
    hasPermission(action.permission),
  );
  if (!available.length) return null;

  return (
    <nav aria-label="바로가기" className="pb-4">
      <h3 className="mb-2 text-base font-semibold text-white">바로가기</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {available.map(({ to, icon: Icon, title }) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-800 px-3 text-sm text-gray-200 hover:border-gray-600 hover:bg-gray-900"
          >
            <Icon size={17} className="shrink-0 text-gray-400" />
            {title}
          </Link>
        ))}
      </div>
    </nav>
  );
}
