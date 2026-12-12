import { test, expect, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const domain = 'internal-dashboard-for-operations-and-release.example.com';
const certificates = [
  { domain, exists: true, daysLeft: -2, issuer: 'Example Issuer' },
  { domain: 'today.example.com', exists: true, daysLeft: 0 },
  { domain: 'other.example.com', exists: true, daysLeft: 65 },
  { domain: 'unknown.example.com', exists: true },
  { domain: 'empty.example.com', exists: false },
];
const status = {
  success: true,
  lastRunAt: '2026-01-02T01:00:00Z',
  trigger: 'schedule',
  renewedDomains: [],
  certs: [],
  message: '이번 갱신 확인을 완료했습니다.',
};
const listPath = '/api/nginx/certs';
const statusPath = '/api/nginx/certs/renewal-status';

for (const edit of [false, true]) {
  test(`프록시와 인증서 탭의 변경 권한이 일치한다 (${edit ? '관리' : '조회'})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await preview(
      page,
      edit ? ['system:read', 'system:write'] : ['system:read'],
    );
    await page.route(listPath, readOnly(certificates));
    await page.route(statusPath, readOnly(status));
    await page.route(
      '/api/nginx/sites',
      readOnly([
        {
          name: 'app',
          domain,
          upstream: 'http://app.example.com',
          ssl: true,
          sslCert: '',
          sslKey: '',
          websocket: true,
          enabled: true,
        },
      ]),
    );
    await page.goto(
      edit ? '/nginx' : '/nginx?name=app&upstream=app.example.com',
    );
    await expect(page.getByText(domain)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const name of ['사이트 추가', '리로드', '수정', '삭제', '비활성화']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(
        edit ? 1 : 0,
      );
    }
    await expectNoOverflow(page);
    await page.getByRole('button', { name: /SSL 인증서/ }).click();
    await expect(page.getByText(status.message)).toBeVisible();
    await expect(page.getByRole('button', { name: '전체 갱신' })).toHaveCount(
      edit ? 1 : 0,
    );
    await expectNoOverflow(page);
  });
}

async function openCerts(page: Page) {
  const writes: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/nginx/') && req.method() !== 'GET')
      writes.push(req.method());
  });
  await page.route('/api/nginx/sites', readOnly([]));
  await page.goto('/nginx');
  await page.getByRole('button', { name: /SSL 인증서/ }).click();
  return writes;
}

for (const size of sizes) {
  test(`읽기 전용 인증서 검색과 만료 상태 구분 (${size.width})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await preview(page, ['system:read']);
    await page.route(listPath, readOnly(certificates));
    await page.route(statusPath, readOnly(status));
    const writes = await openCerts(page);
    await expect(page.getByText(domain)).toBeVisible();
    const list = page.getByRole('list', { name: '인증서 목록' });
    await expect(list.getByText('만료됨', { exact: true })).toBeVisible();
    await expect(page.getByText('24시간 미만', { exact: true })).toBeVisible();
    await expect(
      list.getByText('만료일 미확인', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /발급|전체 갱신|리로드/ }),
    ).toHaveCount(0);
    await expectNoOverflow(page);
    const search = page.getByRole('searchbox', { name: '인증서 검색' });
    await search.fill('EXAMPLE ISSUER');
    await expect(page.getByText(domain)).toBeVisible();
    await expect(page.getByText('other.example.com')).toHaveCount(0);
    await search.press('Escape');
    const filter = page.getByRole('combobox', { name: '인증서 상태' });
    await filter.selectOption({ label: '만료 임박' });
    await expect(page.getByText('today.example.com')).toBeVisible();
    await expect(page.getByText(domain)).toHaveCount(0);
    await search.fill('not-present');
    await expect(
      page.getByText('조건에 맞는 인증서가 없습니다.'),
    ).toBeVisible();
    await page.getByRole('button', { name: '필터 초기화' }).click();
    await expect(page.getByText(domain)).toBeVisible();
    await expect(search).toBeFocused();
    expect(writes).toEqual([]);
  });
}

test('목록과 갱신 상태 각각의 실패를 구분하고 재조회한다', async ({ page }) => {
  await preview(page, ['system:read']);
  await page.route(listPath, (r) => r.fulfill({ status: 503, json: {} }));
  await page.route(statusPath, readOnly(status));
  const writes = await openCerts(page);
  await expect(page.getByText(status.message)).toBeVisible();
  await expect(
    page.getByText(/인증서 목록을 불러오지 못했습니다/),
  ).toBeVisible();
  await expect(page.getByText('등록된 인증서가 없습니다.')).toHaveCount(0);
  await page.route(listPath, readOnly(certificates));
  await page.route(statusPath, (r) => r.fulfill({ status: 503, json: {} }));
  const refresh = page.getByRole('button', { name: '인증서 새로고침' });
  await refresh.click();
  await expect(
    page.getByText(/자동 갱신 상태를 불러오지 못했습니다/),
  ).toBeVisible();
  await expect(page.getByText(domain)).toBeVisible();
  await expect(page.getByText(/이전 결과/)).toBeVisible();
  await page.route(statusPath, readOnly(status));
  await page.route(listPath, readOnly([]));
  await refresh.click();
  await expect(page.getByText('등록된 인증서가 없습니다.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('목록 응답이 깨졌을 때 정상 목록을 보존하고 잘못된 갱신 상태를 표시하지 않는다', async ({
  page,
}) => {
  await preview(page, ['system:read']);
  await page.route(listPath, readOnly(certificates));
  await page.route(statusPath, readOnly(status));
  const writes = await openCerts(page);
  await expect(page.getByText(domain)).toBeVisible();
  await page.route(listPath, readOnly([null]));
  await page.route(statusPath, readOnly({ success: true, message: {} }));
  await page.getByRole('button', { name: '인증서 새로고침' }).click();
  await expect(
    page.getByText(/인증서 목록을 불러오지 못했습니다/),
  ).toBeVisible();
  await expect(
    page.getByText(/자동 갱신 상태를 불러오지 못했습니다/),
  ).toBeVisible();
  await expect(page.getByText(domain)).toBeVisible();
  expect(writes).toEqual([]);
});

test('인증서 목록 조회에 실패하면 지난 개수와 재발급 동작을 구분한다', async ({
  page,
}) => {
  await preview(page, ['system:read', 'system:write']);
  await page.route(listPath, readOnly(certificates));
  await page.route(statusPath, readOnly(status));
  const writes = await openCerts(page);
  const tab = page.getByRole('button', { name: /^SSL 인증서/ });
  const action = page.getByRole('button', { name: domain + ' 재발급' });
  const refresh = page.getByRole('button', { name: '인증서 새로고침' });
  await expect(action).toBeEnabled();
  await expect(tab).toContainText('(5)');
  const search = page.getByRole('searchbox', { name: '인증서 검색' });
  await search.fill('internal-dashboard');
  await page.route(listPath, (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await refresh.click();
  await expect(page.getByRole('alert')).toContainText('이전 결과');
  await expect(action).toBeDisabled({ timeout: 2000 });
  await expect(tab).not.toContainText('(5)');
  await expect(page.getByText('1 / 5')).toHaveCount(0);
  await page.route(listPath, readOnly(certificates));
  await refresh.click();
  await expect(action).toBeEnabled();
  await expect(search).toHaveValue('internal-dashboard');
  await expect(page.getByText('1 / 5')).toBeVisible();
  expect(writes).toEqual([]);
});

test('관리자가 재발급 대상 확인 후 취소하면 발급 요청이 없다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await preview(page, ['system:read', 'system:write']);
  await page.route(listPath, readOnly(certificates));
  await page.route(statusPath, readOnly(status));
  const writes = await openCerts(page);
  const action = page.getByRole('button', { name: domain + ' 재발급' });
  await action.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('도메인')).toHaveValue(domain);
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(action).toBeFocused();
  expect(writes).toEqual([]);
});
