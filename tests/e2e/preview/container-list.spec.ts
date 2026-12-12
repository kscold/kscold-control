import { test, expect, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const first = 'catalog-demo-preview-long-name-for-small-phones';
const list = Array.from({ length: 24 }, (_, i) => ({
  id: 'id-' + i,
  dockerId: 'engine-' + i,
  name: i === 0 ? first : 'worker-' + i,
  image:
    'registry.example.com/catalog/' +
    (i === 2 ? 'worker-canary' : 'application') +
    ':1.2.3',
  status: 'running',
  liveStatus: [
    'running',
    'exited',
    'restarting',
    'paused',
    'unknown',
    'running',
  ][i % 6],
  ports: i === 0 ? { 8080: 3210 } : {},
  resources: { cpus: 1, memory: '512m' },
  createdAt: new Date().toISOString(),
  isManaged: i % 2 === 0,
  isComposeManaged: true,
  composeProject:
    i < 3 ? 'catalog-example-with-very-long-project-name' : 'other',
  mongoBackup: i === 0,
}));

async function prepare(page: Page, permissions?: string[]) {
  await preview(page, permissions);
  const writes: string[] = [];
  page.on('request', (req) => {
    if (
      new URL(req.url()).pathname.startsWith('/api/') &&
      req.method() !== 'GET'
    )
      writes.push(req.method());
  });
  await page.route('/api/docker/containers', readOnly(list));
  await page.route('/api/docker/cleanup/candidates', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.route(
    '/api/docker/containers/engine-0/logs?*',
    readOnly({ text: 'INFO ' + 'line'.repeat(130) + '\n마지막 줄' }),
  );
  return writes;
}

for (const viewport of sizes) {
  test.describe(`${viewport.width}px 컨테이너`, () => {
    test.use({ viewport, hasTouch: viewport.width <= 768 });
    test('목록이 길어도 검색과 상태 선택, 로그 조회가 가능하다', async ({
      page,
    }) => {
      const writes = await prepare(page);
      await page.goto('/docker');
      const filter = page.getByRole('button', { name: /관리 중/ }).first();
      await expect(filter).toBeInViewport({ ratio: 1 });
      expect(
        await filter.evaluate((el) => el.clientHeight),
      ).toBeGreaterThanOrEqual(40);
      const search = page.getByRole('searchbox', { name: '컨테이너 검색' });
      await expect(search).toBeInViewport();
      const status = page.getByRole('combobox', { name: '실행 상태' });
      await expect(status).toBeInViewport();
      await expect(page.getByRole('heading', { name: first })).toBeInViewport();
      await expectNoOverflow(page);
      await search.fill('3210');
      await expect(page.getByRole('article')).toHaveCount(1);
      await expect(page.getByRole('article')).toContainText(first);
      const clear = page.getByRole('button', { name: '검색어 지우기' });
      await expect(clear).toBeInViewport();
      expect(
        await clear.evaluate((el) => el.clientHeight),
      ).toBeGreaterThanOrEqual(40);
      await clear.click();
      await expect(search).toHaveValue('');
      await expect(search).toBeFocused();
      await search.fill('3210');
      await expect(page.getByRole('article')).toHaveCount(1);
      await expect(
        page.getByRole('button', { name: /스택 재시작/ }),
      ).toHaveCount(0);
      const logs = page.getByRole('button', { name: first + ' 로그 보기' });
      await logs.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText(/마지막 줄/)).toBeInViewport();
      await expectNoOverflow(page);
      await page.keyboard.press('Escape');
      await expect(logs).toBeFocused();
      await search.fill('WORKER-CANARY');
      await expect(page.getByRole('article')).toHaveCount(1);
      await expect(page.getByRole('article')).toContainText('재시작 중');
      await search.fill('catalog-example');
      await expect(page.getByRole('article')).toHaveCount(3);
      await status.selectOption('stopped');
      await expect(page.getByRole('article')).toHaveCount(1);
      await expect(page.getByRole('article')).toContainText('worker-1');
      await filter.click();
      await expect(
        page.getByText('조건에 맞는 컨테이너가 없습니다.'),
      ).toBeVisible();
      await page.getByRole('button', { name: '조회 조건 초기화' }).click();
      await expect(page.getByRole('article')).toHaveCount(list.length);
      expect(writes).toEqual([]);
    });
  });
}

test('조회 권한만 있으면 생성과 변경 버튼 없이 상태와 로그를 확인한다', async ({
  page,
}) => {
  const writes = await prepare(page, ['docker:read']);
  await page.goto('/docker');
  const firstRow = page.getByRole('article').first();
  await expect(firstRow).toBeVisible();
  await expect(page.getByRole('button', { name: '인스턴스 생성' })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: /스택 재시작/ })).toHaveCount(
    0,
  );
  await expect(firstRow.getByRole('button')).toHaveCount(1);
  await expect(
    firstRow.getByRole('button', { name: /로그 보기/ }),
  ).toBeEnabled();
  expect(writes).toEqual([]);
});

test('통신 실패와 실제 빈 목록을 구분하고 수동 갱신 뒤 복구한다', async ({
  page,
}) => {
  await prepare(page);
  await page.route('/api/docker/containers', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto('/docker');
  await expect(page.getByRole('alert')).toContainText(
    '컨테이너 목록을 불러오지 못했습니다.',
  );
  await expect(page.getByText(/컨테이너가 없습니다/)).toHaveCount(0);
  await page.route('/api/docker/containers', readOnly(list));
  const reload = page.getByRole('button', { name: '컨테이너 새로고침' });
  await reload.click();
  await expect(page.getByRole('article')).toHaveCount(list.length);
  await page.route('/api/docker/containers', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await reload.click();
  await expect(page.getByRole('alert')).toContainText('이전');
  await expect(page.getByRole('article')).toHaveCount(list.length);
  await page.route('/api/docker/containers', readOnly([]));
  await reload.click();
  await expect(page.getByText('등록된 컨테이너가 없습니다.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('작업 메뉴를 열어 재시작 범위를 확인한 뒤 취소하면 변경 요청이 나가지 않는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const writes = await prepare(page);
  await page.goto('/docker');
  const row = page.getByRole('article', { name: first, exact: true });
  await expect(row.getByRole('button', { name: '삭제' })).toHaveCount(0);
  await row.getByRole('button', { name: first + ' 작업' }).click();
  await expect(row.getByRole('button', { name: '삭제' })).toBeVisible();
  await expectNoOverflow(page);
  await row.getByRole('button', { name: first + ' 재시작' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText(first);
  await confirm.getByRole('button', { name: '취소' }).click();
  await expect(confirm).toHaveCount(0);
  await page
    .getByRole('button', { name: /catalog-example.*스택 재시작/ })
    .click();
  await expect(confirm).toContainText('컨테이너 3개');
  await confirm.getByRole('button', { name: '취소' }).click();
  await expect(confirm).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('현재 상태로 시도할 수 있는 작업이 없으면 빈 메뉴를 보여주지 않는다', async ({
  page,
}) => {
  await prepare(page, ['docker:read', 'docker:update']);
  await page.goto('/docker');
  const row = page.getByRole('article', { name: 'worker-2', exact: true });
  await expect(row).toContainText('재시작 중');
  await expect(row.getByRole('button', { name: /작업/ })).toHaveCount(0);
});
