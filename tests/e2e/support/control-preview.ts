import { expect, type Page, type Route } from '@playwright/test';
import { PERMISSIONS } from '../../../apps/frontend/src/shared/config/permissions';

export const sizes = [
  { width: 320, height: 568 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

// 실서버와 인증 정보를 사용하지 않고, 준비하지 않은 API 호출도 서버에 전달하지 않는다.
export async function preview(
  page: Page,
  permissions: string[] = Object.values(PERMISSIONS),
) {
  const user = {
    id: 'demo',
    email: 'demo@example.com',
    roles: ['admin'],
    permissions,
  };
  await page.addInitScript((user) => {
    localStorage.setItem(
      'auth-storage',
      JSON.stringify({
        state: { token: 'local-preview', user, impersonation: null },
        version: 0,
      }),
    );
  }, user);
  await page.routeWebSocket(/socket\.io/, (socket) => socket.close());
  await page.route(/^https?:\/\/[^/]+\/api\//, (route) => {
    if (new URL(route.request().url()).pathname === '/api/auth/me') {
      return route.fulfill({ json: user });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ contentType: 'text/css', body: '' }),
  );
}

export function readOnly(data: unknown) {
  return (route: Route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: data })
      : route.fulfill({ status: 405 });
}

export async function expectNoOverflow(page: Page) {
  const overflows = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'html, body, main, main *, [role="dialog"], [role="dialog"] *',
      ),
    ]
      .filter(
        (el) =>
          el.clientWidth &&
          el.scrollWidth > el.clientWidth + 2 &&
          !el.matches(
            'input, select, textarea, .truncate, .overflow-x-auto, .overflow-x-scroll',
          ),
      )
      .map((el) => [el.tagName, el.className, el.scrollWidth, el.clientWidth]),
  );
  expect(overflows).toEqual([]);
}
