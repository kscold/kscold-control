import { expect, test, type Page } from '@playwright/test';
import {
  preview,
  readOnly,
  expectNoOverflow,
} from '../support/control-preview';

async function checkFields(page: Page, coarse: boolean) {
  const fields = page.locator(
    ':is(main, form, [role="dialog"]) :is(input:not([type=checkbox]):not([type=hidden]), select):visible',
  );
  await expect(fields.first()).toBeVisible();
  const metrics = await fields.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        name: element.getAttribute('aria-label') ?? element.tagName,
        height: rect.height,
        font: parseFloat(style.fontSize),
        radius: style.borderRadius,
        border: style.borderColor,
        inside: rect.left >= 0 && rect.right <= window.innerWidth + 1,
      };
    }),
  );
  for (const field of metrics) {
    expect(field.height, field.name).toBeCloseTo(44, 2);
    expect(field.font, field.name).toBeGreaterThanOrEqual(coarse ? 16 : 14);
    expect(field.radius).toBe('8px');
    expect(field.inside).toBe(true);
  }
  expect(new Set(metrics.map((field) => field.border)).size).toBe(1);
  await expectNoOverflow(page);
}
for (const motion of ['no-preference', 'reduce'] as const) {
  test(`로그인 로고와 가입 탭이 동작 줄이기 설정을 따른다: ${motion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
    await page.route('/api/auth/registration', readOnly({ enabled: true }));
    await page.goto('/login');
    const pieces = page.locator('.control-intro use');
    await expect(pieces).toHaveCount(3);
    await expect
      .poll(() =>
        pieces.evaluateAll((nodes) =>
          nodes.every((node) => node.getBoundingClientRect().width > 0),
        ),
      )
      .toBe(true);
    for (const piece of await pieces.all()) {
      await expect(piece).toHaveCSS('animation-iteration-count', '1');
      if (motion === 'reduce') {
        await expect(piece).toHaveCSS('animation-name', 'none');
      } else {
        await expect(piece).not.toHaveCSS('animation-name', 'none');
      }
    }
    const email = page.getByLabel('이메일', { exact: true });
    const logo = page.getByRole('img', { name: 'kscold-control' });
    await expect(logo).toHaveCount(0);
    await email.fill('demo@example.com');
    const register = page.getByRole('button', { name: '회원가입 요청' });
    await register.click();
    await expect(register).toHaveAttribute('aria-pressed', 'true');
    await expect(logo).toBeVisible();
    await expect(email).toHaveValue('demo@example.com');
    await expect(
      page.getByLabel('비밀번호 확인', { exact: true }),
    ).toBeVisible();
    const duration = await page
      .locator('.auth-modes')
      .evaluate((node) => getComputedStyle(node, '::after').transitionDuration);
    expect(parseFloat(duration) > 0).toBe(motion !== 'reduce');
    await expectNoOverflow(page);
  });
}

for (const width of [320, 390, 768, 1280]) {
  const coarse = width <= 768;
  test.describe(width + 'px 공통 입력창', () => {
    test.use({ viewport: { width, height: 720 }, hasTouch: coarse });
    test('로그인 레이블과 키보드 초점, 모바일 글자 크기', async ({ page }) => {
      await page.route(/^https?:\/\/[^/]+\/api\//, (r) =>
        r.fulfill({ status: 404, json: {} }),
      );
      await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
      await page.goto('/login');
      await checkFields(page, coarse);
      const field = page.getByLabel('이메일', { exact: true });
      await field.focus();
      await expect(field).toHaveCSS('outline-style', 'solid');
      await expect(field).toHaveCSS('outline-width', '2px');
      await field.fill('demo@example.com');
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('비밀번호', { exact: true })).toBeFocused();
      await checkFields(page, coarse);
    });
    test('긴 선택값과 검색, 지우기, 날짜 필터가 너비를 넘지 않는다', async ({
      page,
    }) => {
      await preview(page);
      await page.route(
        '/api/logs/services',
        readOnly({ services: [], problems: [] }),
      );
      await page.route('/api/logs?*', readOnly({ logs: ['example'] }));
      await page.route(
        '/api/logs/docker/containers',
        readOnly([
          {
            id: 'example',
            name: 'example-'.repeat(32),
            status: 'Up',
            role: 'app',
          },
        ]),
      );
      await page.route(
        '/api/logs/docker/archive/sources*',
        readOnly({ items: [] }),
      );
      await page.goto('/logs');
      await page.getByRole('tab', { name: 'Docker 컨테이너' }).click();
      await checkFields(page, coarse);
      if (width < 1024)
        await page.getByRole('button', { name: '로그 조회 조건' }).click();
      await page.getByLabel('조회 기간').selectOption('custom');
      const dates = page.locator('input[type=datetime-local]:visible');
      await expect(dates).toHaveCount(2);
      await dates.first().fill('2026-04-07T12:24');
      await checkFields(page, coarse);
      if (width < 1024)
        await page.getByRole('button', { name: '닫기' }).click();
      const search = page.getByRole('searchbox', { name: '로그 검색' });
      await search.fill('example'.repeat(30));
      await checkFields(page, coarse);
      await page.getByRole('button', { name: '검색어 지우기' }).click();
      await expect(search).toBeFocused();
      await expect(search).toHaveValue('');
    });
  });
}
