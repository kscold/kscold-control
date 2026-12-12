import { PERMISSIONS, ROLES } from '@/shared/config';
import { homeRoute } from './home-route';

describe('로그인 후 첫 화면', () => {
  it('승인 대기 역할이 남아 있거나 읽을 화면이 없으면 대기 화면에 머무른다', () => {
    expect(
      homeRoute({
        roles: [ROLES.PENDING_APPROVAL],
        permissions: [PERMISSIONS.DASHBOARD_READ],
      }),
    ).toBe('/pending');
    expect(homeRoute({ roles: [], permissions: [] })).toBe('/pending');
  });

  it('시스템 조회만 있는 계정은 감시 화면에서 시작한다', () => {
    expect(
      homeRoute({ roles: [], permissions: [PERMISSIONS.SYSTEM_READ] }),
    ).toBe('/uptime');
  });

  it.each([
    [PERMISSIONS.DASHBOARD_READ, '/'],
    [PERMISSIONS.SECRETS_READ, '/keys'],
    [PERMISSIONS.TERMINAL_ACCESS, '/terminal'],
    [PERMISSIONS.DOCKER_READ, '/docker'],
    [PERMISSIONS.RBAC_MANAGE, '/rbac'],
    [PERMISSIONS.REPOSITORY_READ, '/repository'],
    [PERMISSIONS.SECURITY_READ, '/security'],
    [PERMISSIONS.BACKUP_READ, '/backups'],
  ])(
    '시스템 조회를 함께 받아도 기존 %s 권한의 첫 화면을 유지한다',
    (permission, path) => {
      expect(
        homeRoute({
          roles: [],
          permissions: [PERMISSIONS.SYSTEM_READ, permission],
        }),
      ).toBe(path);
    },
  );
});
