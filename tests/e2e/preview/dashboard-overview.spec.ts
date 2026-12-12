import { test, expect, type Page } from '@playwright/test';
import type { SystemInfo } from '../../../apps/frontend/src/features/dashboard/model/dashboard.types';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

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

async function openDashboard(page: Page, data = info, permissions?: string[]) {
  await preview(page, permissions);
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

const inventory = [
  'running',
  'exited',
  'paused',
  'restarting',
  'unknown',
  'dead',
].map((liveStatus, i) => ({
  id: 'item-' + i,
  dockerId: 'container-' + i,
  name: 'sample-' + i,
  status: 'running',
  liveStatus,
  image: 'example.com/app:test',
  ports: {},
  resources: { memory: '128m', cpus: 1 },
  createdAt: new Date().toISOString(),
  isManaged: i % 2 === 0,
  isComposeManaged: true,
  composeProject: 'example',
}));

test('대시보드만 읽을 수 있으면 상세 메뉴와 조회 요청이 없다', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (req) => {
    if (/\/api\/(docker\/containers|maintenance\/storage)/.test(req.url()))
      requests.push(req.url());
  });
  await openDashboard(page, info, ['dashboard:read']);
  await expect(page.getByText('실행 32개')).toBeVisible();
  await expect(page.getByText('65.0% 사용')).toBeVisible();
  await expect(
    page.locator('main a[href^="/docker"],main a[href^="/maintenance"]'),
  ).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('수집 실패나 불가능한 합계로 상세 목록을 좁히지 않는다', async ({
  page,
}) => {
  await openDashboard(page, info, ['dashboard:read', 'docker:read']);
  const jump = page.getByRole('link', { name: /실행 중이 아닌 컨테이너 보기/ });
  const normal = page.getByRole('link', { name: /컨테이너 목록 보기/ });
  const refresh = page.getByRole('button', { name: '대시보드 새로고침' });
  const path = '/api/docker/dashboard/container-summary';
  await expect(jump).toHaveAttribute('href', '/docker?status=not-running');
  await page.route(path, readOnly({ total: 2, running: 4 }));
  await refresh.click();
  await expect(page.getByText(/컨테이너 조회 실패/)).toBeVisible();
  await expect(normal).toContainText('실행 32개');
  await expect(normal).toHaveAttribute('href', '/docker');
  await page.route(path, readOnly({ total: 3, running: 3 }));
  await refresh.click();
  await expect(normal).toContainText('실행 3개');
  await expect(normal).not.toContainText('그 외');
  await expect(page.getByText(/컨테이너 조회 실패/)).toHaveCount(0);
  await page.route(path, readOnly({ total: 0, running: 0 }));
  await refresh.click();
  await expect(normal).toContainText('실행 0개');
  await expect(normal).toHaveAttribute('href', '/docker');
});

test('추가 조건이 전체와 일치하더라도 해제하기 전에는 스택 작업을 숨긴다', async ({
  page,
}) => {
  await preview(page, ['docker:read', 'docker:update']);
  await page.route('/api/docker/containers', readOnly(inventory.slice(1)));
  await page.goto('/docker?status=not-running&view=grid');
  await expect(page.getByRole('article')).toHaveCount(5);
  await expect(page.getByRole('button', { name: /스택 재시작/ })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: '조회 조건 초기화' }).click();
  await expect(page.getByRole('button', { name: /스택 재시작/ })).toHaveCount(
    1,
  );
  expect(new URL(page.url()).search).toBe('?view=grid');
});

for (const viewport of sizes) {
  test.describe(`${viewport.width}px 대시보드`, () => {
    test.use({ viewport, hasTouch: viewport.width <= 768 });
    test('전체 수에서 실행 중이 아닌 컨테이너를 찾아 범위를 바꾸고 저장공간까지 이동한다', async ({
      page,
    }) => {
      await openDashboard(page);
      await page.route('/api/docker/containers', readOnly(inventory));
      const shortcut = page.getByRole('link', {
        name: /실행 중이 아닌 컨테이너 보기/,
      });
      await expect(shortcut).toContainText('그 외 5개');
      await expectNoOverflow(page);
      if (viewport.width <= 768) await shortcut.tap();
      else await shortcut.click();
      const state = page.getByRole('combobox', { name: '실행 상태' });
      await expect(state).toHaveValue('not-running');
      await expect(page.getByText('조회 가능 6개 중 5개')).toBeVisible();
      await expect(page.getByRole('article')).toHaveCount(5);
      await expect(page.getByRole('article', { name: 'sample-0' })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole('article', { name: 'sample-4' }),
      ).toContainText('확인 불가');
      await expect(
        page.getByRole('button', { name: /스택 재시작/ }),
      ).toHaveCount(0);
      await page
        .getByRole('button', { name: /관리 중/ })
        .first()
        .click();
      await expect(page.getByRole('article')).toHaveCount(2);
      await page
        .getByRole('searchbox', { name: '컨테이너 검색' })
        .fill('sample-4');
      await expect(page.getByRole('article')).toHaveCount(1);
      expect(page.url()).not.toContain('sample-4');
      await page.reload();
      await expect(state).toHaveValue('not-running');
      await expect(page.getByRole('article')).toHaveCount(2);
      await expectNoOverflow(page);
      await page.getByRole('button', { name: '조회 조건 초기화' }).click();
      await expect(page.getByRole('article')).toHaveCount(6);
      expect(new URL(page.url()).search).toBe('');
      await page.goBack();
      await expect(
        page.getByRole('heading', { name: 'Dashboard' }),
      ).toBeVisible();
      await page.getByRole('link', { name: '저장공간 상세' }).click();
      await expect(
        page.getByRole('tab', { name: '저장공간 현황' }),
      ).toHaveAttribute('aria-selected', 'true');
    });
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

for (const width of [320, 1440]) {
  test(`엔진 미수집, 이전 값과 재수집 결과를 구분한다 (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const data = structuredClone(info);
    const { dockerUsage } = data.disk.breakdown;
    Object.assign(dockerUsage, {
      collectionState: 'unavailable',
      lastCollectedAt: null,
      total: 0,
      reclaimable: 0,
      warning: 'Docker 엔진 사용량을 수집하지 못했습니다.',
    });
    await openDashboard(page, data);
    const table = page.getByRole('table', {
      name: 'Docker 저장소 항목별 사용량',
    });
    const refresh = page.getByRole('button', { name: '대시보드 새로고침' });
    await expect(page.getByText('65.0% 사용')).toBeVisible();
    await expect(
      page.getByText('Docker 엔진 사용량을 수집하지 못했습니다.'),
    ).toBeVisible();
    await expect(page.getByText('재확보 가능')).toHaveCount(0);
    await expect(page.getByText('저장 경로 기준 Docker')).toHaveCount(0);
    await expect(table).toHaveCount(0);
    await expectNoOverflow(page);

    Object.assign(dockerUsage, info.disk.breakdown.dockerUsage, {
      collectionState: 'stale',
      warning: '마지막 수집값을 표시합니다.',
    });
    await refresh.click();
    await expect(page.getByText('마지막 수집값을 표시합니다.')).toBeVisible();
    await expect(page.getByText('엔진 내부 Docker · 이전 값')).toBeVisible();
    await expect(table).toBeVisible();
    await expectNoOverflow(page);

    Object.assign(dockerUsage, info.disk.breakdown.dockerUsage);
    await refresh.click();
    await expect(
      page.getByText('엔진 내부 Docker', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('마지막 수집값을 표시합니다.')).toHaveCount(0);
    await expect(table).toBeVisible();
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
