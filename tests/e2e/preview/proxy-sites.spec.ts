import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const path = '/api/nginx/sites';
const app = {
  name: 'release',
  domain: 'internal-dashboard-for-operations-and-release.example.com',
  upstream: 'https://long-backend-host-name-from-the-local-network.example.com',
  enabled: true,
  ssl: true,
  sslCert: '',
  sslKey: '',
  websocket: true,
};
const archive = {
  ...app,
  name: 'historical-data',
  domain: 'archive.example.com',
  upstream: '',
  enabled: false,
  ssl: false,
  websocket: false,
};

async function start(page: Page, canWrite = false) {
  await preview(
    page,
    canWrite ? ['system:read', 'system:write'] : ['system:read'],
  );
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/nginx/') && request.method() !== 'GET')
      writes.push(request.method());
  });
  return writes;
}

test('첫 조회 실패와 빈 목록, 잘못된 응답을 구분하고 다시 조회한다', async ({
  page,
}) => {
  const writes = await start(page);
  await page.route(path, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto('/nginx');
  const error = page.getByRole('alert');
  const empty = page.getByText('등록된 사이트가 없습니다.');
  const reload = page.getByRole('button', { name: '사이트 새로고침' });
  await expect(error).toContainText('사이트 목록을 불러오지 못했습니다');
  await expect(empty).toHaveCount(0);
  await page.route(path, readOnly([]));
  await reload.click();
  await expect(error).toHaveCount(0);
  await expect(empty).toBeVisible();
  const tab = page.getByRole('button', { name: /^프록시/ });
  await expect(tab).toContainText('(0)');
  await page.route(path, readOnly([{ ...app, enabled: 'false' }]));
  await reload.click();
  await expect(error).toBeVisible();
  await expect(empty).toHaveCount(0);
  await expect(tab).not.toContainText('(0)');
  await page.route(path, readOnly([archive]));
  await reload.click();
  await expect(page.getByText(archive.domain)).toBeVisible();
  await expect(error).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('새로고침 실패 시 이전 사이트임을 알리고 복구할 때까지 변경을 막는다', async ({
  page,
}) => {
  const writes = await start(page, true);
  await page.route(path, readOnly([app]));
  await page.goto('/nginx');
  await expect(page.getByText(app.domain)).toBeVisible();
  const reload = page.getByRole('button', { name: '사이트 새로고침' });
  await page.route(path, (r) => r.fulfill({ status: 503, json: {} }));
  await reload.click();
  await expect(page.getByRole('alert')).toContainText('이전 결과');
  await expect(page.getByText(app.domain)).toBeVisible();
  await expect(
    page.getByRole('button', { name: '비활성화', exact: true }),
  ).toBeDisabled();
  await page.route(path, readOnly([archive]));
  await reload.click();
  await expect(page.getByText(archive.domain)).toBeVisible();
  await expect(page.getByText(app.domain)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '활성화', exact: true }),
  ).toBeEnabled();
  expect(writes).toEqual([]);
});

test('목록을 다시 조회한 뒤에는 이전 사이트의 DNS 결과로 발급 버튼을 보여주지 않는다', async ({
  page,
}) => {
  const writes = await start(page, true);
  await page.route(path, readOnly([app]));
  await page.route(
    '/api/nginx/dns/verify-all',
    readOnly([
      {
        domain: app.domain,
        allOk: true,
        publicIp: '192.0.2.1',
        records: [
          {
            type: 'A',
            host: '@',
            value: '192.0.2.1',
            actual: '192.0.2.1',
            status: 'ok',
          },
        ],
      },
    ]),
  );
  await page.goto('/nginx');
  await expect(page.getByText(app.domain)).toBeVisible();
  await page.getByRole('button', { name: 'DNS 상태 확인' }).click();
  const issue = page.getByRole('button', { name: 'SSL 인증서 발급' });
  await expect(issue).toBeVisible();
  await page.route(
    path,
    readOnly([
      { ...app, name: 'replacement', upstream: 'https://new.example.com' },
    ]),
  );
  await page.getByRole('button', { name: '사이트 새로고침' }).click();
  await expect(page.getByText('https://new.example.com')).toBeVisible();
  await expect(issue).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const size of sizes) {
  test(`프록시 주소 전체와 작업 버튼, 검색과 상태 필터를 확인한다 (${size.width})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const writes = await start(page, true);
    await page.route(path, readOnly([app, archive]));
    await page.goto('/nginx');
    await expect(page.getByText(app.domain, { exact: true })).toBeVisible();
    for (const value of [app.domain, app.upstream]) {
      const text = page.getByText(value, { exact: true });
      const withinColumn = await text.evaluate((el) => {
        const parent = el.parentElement?.getBoundingClientRect();
        const bounds = el.getBoundingClientRect();
        return (
          parent &&
          bounds.right <= parent.right + 1 &&
          bounds.right <= window.innerWidth &&
          el.scrollWidth <= el.clientWidth + 1
        );
      });
      expect(withinColumn).toBe(true);
    }
    const list = page.getByRole('list', { name: '프록시 사이트' });
    const actions = list.getByRole('button');
    await expect(actions).toHaveCount(6);
    for (const action of await actions.all()) {
      const box = await action.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoOverflow(page);
    const search = page.getByRole('searchbox', { name: '사이트 검색' });
    await search.fill('  LONG-BACKEND  ');
    await expect(list.getByText(app.domain)).toBeVisible();
    await expect(list.getByText(archive.domain)).toHaveCount(0);
    await search.fill(archive.name);
    await expect(list.getByText(archive.domain)).toBeVisible();
    await search.press('Escape');
    const filter = page.getByRole('combobox', { name: '사이트 상태' });
    await filter.selectOption({ label: '비활성' });
    await expect(list.getByText(archive.domain)).toBeVisible();
    await expect(list.getByText(app.domain)).toHaveCount(0);
    await search.fill('dashboard');
    await expect(
      page.getByText('조건에 맞는 사이트가 없습니다.'),
    ).toBeVisible();
    await page.getByRole('button', { name: '필터 초기화' }).click();
    await expect(search).toBeFocused();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expectNoOverflow(page);
    expect(writes).toEqual([]);
  });
}
