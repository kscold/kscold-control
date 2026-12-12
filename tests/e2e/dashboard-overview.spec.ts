import { test, expect, type Page } from '@playwright/test';
import type { SystemInfo } from '../../apps/frontend/src/features/dashboard/model/dashboard.types';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from './support/control-preview';

const gb = 1024 ** 3;
const stats = {
  cpu: { usage: 100, count: 12, model: 'CPU' },
  memory: { total: 32 * gb, used: 24 * gb, free: 8 * gb, usedPercent: 75 },
  uptime: 800000,
};
const metric = { size: 10 * gb, reclaimable: gb, active: 9, totalCount: 18 };
const info: SystemInfo = {
  ...stats,
  platform: 'test',
  hostname: 'demo',
  disk: {
    total: 500 * gb,
    used: 325 * gb,
    available: 175 * gb,
    usedPercent: 65,
    breakdown: {
      applications: 60 * gb,
      docker: 40 * gb,
      other: 225 * gb,
      dockerUsage: {
        total: 40 * gb,
        reclaimable: 4 * gb,
        storageLabel: '저장 경로',
        storagePath: null,
        storagePathSize: 0,
        lastCollectedAt: Date.now(),
        collectionState: 'fresh',
        warning: null,
        images: metric,
        containers: metric,
        volumes: metric,
        buildCache: metric,
      },
    },
  },
};

async function openDashboard(page: Page, data = info) {
  await preview(page);
  await page.route('/api/system/dashboard/info', readOnly(data));
  await page.route('/api/system/dashboard/stats', readOnly(stats));
  await page.route(
    '/api/docker/dashboard/container-summary',
    readOnly({ total: 37, running: 32 }),
  );
  await page.route(
    '/api/system/dashboard/remote-access',
    readOnly([
      {
        id: 'orca-relay',
        label: '원격 연결',
        state: 'unknown',
        detail: '연결 상태 확인 중',
      },
    ]),
  );
  await page.route(
    '/api/system/dashboard/history*',
    readOnly({
      points: [
        { at: '2026-01-01T00:00:00Z', cpu: 0, disk: null, memory: 0 },
        { at: '2026-01-01T00:10:00Z', cpu: 75.3333333333, disk: 10, memory: 5 },
        { at: '2026-01-01T00:20:00Z', cpu: 100, disk: 56, memory: 80 },
      ],
    }),
  );
  await page.route('/api/uptime/monitors', readOnly([]));
  await page.goto('/');
}

for (const viewport of sizes) {
  test.describe(`${viewport.width}px 대시보드`, () => {
    test.use({ viewport, hasTouch: viewport.width <= 768 });
    test('사용률 그래프에서 시각을 선택하고 최신 기록으로 돌아온다', async ({
      page,
    }) => {
      await openDashboard(page);
      const graph = page.getByRole('slider', { name: '기록 시각' });
      await expect(graph).toHaveAttribute('aria-valuetext', /CPU 100%/);
      await expect(page.getByText('Docker 저장소 세부 내역')).toBeVisible();
      await expectNoOverflow(page);
      if (viewport.width <= 768) await graph.tap();
      else await graph.click();
      await expect(graph).toHaveAttribute('aria-valuetext', /CPU 75\.3%/);
      await graph.press('ArrowLeft');
      await expect(graph).toHaveAttribute(
        'aria-valuetext',
        /CPU 0%.*디스크 미수집/,
      );
      await page.getByRole('button', { name: '최신 기록' }).click();
      await expect(graph).toHaveAttribute('aria-valuetext', /CPU 100%/);
      await expectNoOverflow(page);
    });
  });
}

test('디스크 용량을 수집하지 못했을 때 0% 사용으로 안내하지 않는다', async ({
  page,
}) => {
  await openDashboard(page, {
    ...info,
    disk: { ...info.disk, total: 0, used: 0, available: 0, usedPercent: 0 },
  });
  await expect(page.getByRole('alert')).toContainText(
    '디스크 용량을 확인하지 못했습니다.',
  );
  await expect(page.getByText('0.0% 사용', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Docker 저장소 세부 내역')).toHaveCount(0);
});
