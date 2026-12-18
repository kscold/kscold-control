import {
  Container,
  DatabaseBackup,
  FileText,
  FolderGit2,
  GitBranch,
  Globe,
  Activity,
  HardDrive,
  History,
  KeyRound,
  ListOrdered,
  LayoutDashboard,
  Network,
  Shield,
  ShieldAlert,
  Terminal,
  Monitor,
} from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import type { AuthUser } from '@/shared/model';
import { ROLES } from '@/shared/config/roles';

const NAV_ITEMS = [
  {
    to: '/',
    label: '대시보드',
    tab: '홈',
    icon: LayoutDashboard,
    permission: PERMISSIONS.DASHBOARD_READ,
  },
  {
    to: '/uptime',
    label: '서비스 감시',
    tab: '감시',
    icon: Activity,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/remote-desktop',
    label: '원격 데스크톱',
    tab: '원격',
    icon: Monitor,
    administratorOnly: true,
  },
  {
    to: '/keys',
    label: '운영 키',
    tab: '운영 키',
    icon: KeyRound,
    permission: PERMISSIONS.SECRETS_READ,
  },
  {
    to: '/terminal',
    label: '터미널',
    tab: '터미널',
    icon: Terminal,
    permission: PERMISSIONS.TERMINAL_ACCESS,
  },
  {
    to: '/docker',
    label: 'Docker 관리',
    tab: 'Docker',
    icon: Container,
    permission: PERMISSIONS.DOCKER_READ,
  },
  {
    to: '/rbac',
    label: '권한 관리',
    tab: '권한',
    icon: Shield,
    permission: PERMISSIONS.RBAC_MANAGE,
  },
  {
    to: '/logs',
    label: '시스템 로그',
    tab: '로그',
    icon: FileText,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/nginx',
    label: 'Nginx 설정',
    tab: 'Nginx',
    icon: Globe,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/network',
    label: '네트워크',
    tab: '네트워크',
    icon: Network,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/topology',
    label: '토폴로지',
    tab: '토폴로지',
    icon: GitBranch,
    permission: PERMISSIONS.DOCKER_READ,
  },
  {
    to: '/repository',
    label: '소스 저장소',
    tab: '저장소',
    icon: FolderGit2,
    permission: PERMISSIONS.REPOSITORY_READ,
  },
  {
    to: '/backups',
    label: '백업 관리',
    tab: '백업',
    icon: DatabaseBackup,
    permission: PERMISSIONS.BACKUP_READ,
  },
  {
    to: '/maintenance',
    label: '저장공간',
    tab: '저장공간',
    icon: HardDrive,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/ci-queue',
    label: 'CI/CD 대기열',
    tab: '대기열',
    icon: ListOrdered,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/audit',
    label: '운영 기록',
    tab: '기록',
    icon: History,
    permission: PERMISSIONS.SYSTEM_READ,
  },
  {
    to: '/security',
    label: '접속 보안',
    tab: '보안',
    icon: ShieldAlert,
    permission: PERMISSIONS.SECURITY_READ,
  },
] as const;

export type NavigationItem = (typeof NAV_ITEMS)[number];

export function visibleNavigation(user: AuthUser | null, preview: boolean) {
  const permissions = new Set(user?.permissions ?? []);
  return NAV_ITEMS.filter((item) =>
    'administratorOnly' in item
      ? !preview &&
        user?.roles.some(
          (role) => role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN,
        )
      : permissions.has(item.permission),
  );
}

export const MAX_TABS = 4;
const defaults: NavigationItem['to'][] = [
  '/',
  '/terminal',
  '/docker',
  '/security',
  '/uptime',
  '/logs',
  '/audit',
  '/repository',
  '/backups',
];

export function resolveMobileTabs(items: NavigationItem[], saved: unknown) {
  function select(paths: unknown[]) {
    const selected: NavigationItem[] = [];
    for (const path of new Set(paths)) {
      const item = items.find((item) => item.to === path);
      if (item) selected.push(item);
      if (selected.length === MAX_TABS) break;
    }
    return selected;
  }

  const preferred = Array.isArray(saved) ? select(saved) : [];
  if (preferred.length) return preferred;
  return select([...defaults, ...items.map((item) => item.to)]);
}
