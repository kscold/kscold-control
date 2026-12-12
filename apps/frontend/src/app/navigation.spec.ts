import { PERMISSIONS } from '@/shared/config/permissions';
import { resolveMobileTabs, visibleNavigation } from './navigation';

const reader = {
  id: 'reader',
  email: 'reader@example.com',
  roles: [],
  permissions: [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.SYSTEM_READ],
};

describe('하단 메뉴', () => {
  it('저장값에 권한이 사라진 화면 또는 중복 경로가 있어도 허용한 메뉴만 표시한다', () => {
    const items = visibleNavigation(reader, false);
    const tabs = resolveMobileTabs(items, [
      '/remote-desktop',
      '/logs',
      '/logs',
      '/security',
      '/uptime',
      '/',
    ]);
    expect(tabs.map((tab) => tab.to)).toEqual(['/logs', '/uptime', '/']);
  });

  it('저장된 메뉴를 사용할 수 없으면 접근 가능한 기본 메뉴를 쓴다', () => {
    const items = visibleNavigation(reader, false);
    for (const invalid of [null, [], {}, ['/security'], ['/not-found']]) {
      expect(resolveMobileTabs(items, invalid).map((tab) => tab.to)).toEqual([
        '/',
      ]);
    }
  });

  it('관리자 미리보기에서 저장된 원격 데스크톱 메뉴를 복원하지 않는다', () => {
    const items = visibleNavigation({ ...reader, roles: ['admin'] }, true);
    expect(
      resolveMobileTabs(items, ['/remote-desktop', '/']).map((tab) => tab.to),
    ).toEqual(['/']);
  });

  it('기본 탭이 없는 계정에도 허용한 화면만 최대 네 개 노출한다', () => {
    const items = visibleNavigation(
      { ...reader, permissions: [PERMISSIONS.SYSTEM_READ] },
      false,
    );
    const tabs = resolveMobileTabs(items, null);
    expect(tabs).toHaveLength(4);
    expect(tabs[0].to).toBe('/uptime');
    expect(resolveMobileTabs([], ['/'])).toEqual([]);
  });
});
