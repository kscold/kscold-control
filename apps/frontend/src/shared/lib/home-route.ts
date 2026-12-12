import { PERMISSIONS, ROLES } from '../config';
import type { AuthUser } from '../model/auth.store';

const routes = [
  [PERMISSIONS.DASHBOARD_READ, '/'],
  [PERMISSIONS.SECRETS_READ, '/keys'],
  [PERMISSIONS.TERMINAL_ACCESS, '/terminal'],
  [PERMISSIONS.DOCKER_READ, '/docker'],
  [PERMISSIONS.RBAC_MANAGE, '/rbac'],
  [PERMISSIONS.REPOSITORY_READ, '/repository'],
  [PERMISSIONS.SECURITY_READ, '/security'],
  [PERMISSIONS.BACKUP_READ, '/backups'],
  [PERMISSIONS.SYSTEM_READ, '/uptime'],
] as const;

export function homeRoute(user: Pick<AuthUser, 'roles' | 'permissions'>) {
  if (user.roles.includes(ROLES.PENDING_APPROVAL)) return '/pending';
  return (
    routes.find(([permission]) => user.permissions.includes(permission))?.[1] ??
    '/pending'
  );
}
