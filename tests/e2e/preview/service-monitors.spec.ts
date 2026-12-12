import { test, expect } from '@playwright/test';
import type { ServiceMonitor } from '../../../apps/frontend/src/features/uptime/model/uptime.types';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const now = new Date().toISOString();
const healthy: ServiceMonitor = {
  id: 'docs',
  name: '문서',
  url: 'https://docs.example.com',
  intervalSeconds: 60,
  enabled: true,
  state: 'up',
  stateChangedAt: now,
  lastCheckedAt: now,
  uptime24hPercent: 100,
  averageLatencyMs: 81,
  lastError: null,
  recent: [{ at: now, ok: true, latencyMs: 81 }],
};

const unavailable: ServiceMonitor = {
  ...healthy,
  id: 'catalog',
  name: 'catalog-'.repeat(10),
  url: 'https://catalog.example.com/' + 'preview/'.repeat(30),
  state: 'down',
  uptime24hPercent: 95,
  lastError: 'HTTP 502',
  recent: Array.from({ length: 40 }, (_, index) => ({
    at: new Date(Date.now() - (39 - index) * 60_000).toISOString(),
    ok: index < 38,
    latencyMs: index < 38 ? 50 + index : null,
  })),
};

for (const viewport of sizes) {
  test.describe(`${viewport.width}px 서비스 감시`, () => {
    test.use({ viewport, hasTouch: viewport.width <= 768 });
    test('끊긴 곳의 검사 기록과 검색, 추가 창 복귀', async ({ page }) => {
      await preview(page);
      await page.route(
        '/api/uptime/monitors',
        readOnly([healthy, unavailable]),
      );
      await page.goto('/uptime');
      const first = page.getByRole('article').first();
      await expect(first).toContainText('마지막 실패: HTTP 502');
      await expect(first.getByText('마지막 실패: HTTP 502')).toBeInViewport();
      await expectNoOverflow(page);
      await first.getByText('최근 검사 40회 · 실패 2회').click();
      const history = first.getByRole('list', { name: '검사 기록' });
      await expect(history.getByRole('listitem')).toHaveCount(40);
      await expect(history.getByRole('listitem').first()).toContainText('실패');
      await expectNoOverflow(page);
      await page.getByRole('searchbox').fill('문서');
      await expect(page.getByRole('article')).toHaveAccessibleName('문서');
      await page.getByRole('combobox', { name: '상태' }).selectOption('down');
      await page.getByRole('button', { name: '조건 초기화' }).click();
      await expect(page.getByRole('article')).toHaveCount(2);
      const add = page.getByRole('button', { name: '추가', exact: true });
      await add.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: '취소' }),
      ).toBeInViewport();
      await expectNoOverflow(page);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(add).toBeFocused();
    });
  });
}
