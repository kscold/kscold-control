import { test, expect, type Page } from '@playwright/test';
import {
  preview,
  readOnly,
  expectNoOverflow,
} from '../support/control-preview';

const ip = '192.0.2.1';
const domain = 'status.example.com';
const ipPath = '/api/nginx/dns/ip';
const recordsPath = '/api/nginx/dns/verify-all';
const response = {
  domain,
  publicIp: ip,
  allOk: false,
  records: [
    {
      type: 'CNAME',
      host: 'status',
      value: 'expected-service-for-example.example.com',
      actual: 'previous-service-for-availability-checks.example.com',
      status: 'mismatch',
    },
  ],
};

async function prepare(page: Page) {
  await preview(page, ['system:read']);
  await page.route(
    '/api/nginx/sites',
    readOnly([
      {
        name: 'example',
        domain,
        upstream: 'http://app.example.com',
        ssl: true,
        enabled: true,
        websocket: false,
        sslCert: '',
        sslKey: '',
      },
    ]),
  );
  await page.route('/api/nginx/certs', readOnly([]));
  await page.route(
    '/api/nginx/certs/renewal-status',
    readOnly({ success: null, lastRunAt: null, message: '' }),
  );
}

test('공인 IP를 확인하지 못했을 때 대체 문자열을 주소나 복사 대상으로 보여주지 않는다', async ({
  page,
}) => {
  await prepare(page);
  await page.route(ipPath, readOnly({ ip: 'unknown' }));
  await page.route(
    recordsPath,
    readOnly([
      {
        ...response,
        publicIp: 'unknown',
        records: [
          { type: 'A', host: '@', value: 'unknown', status: 'missing' },
        ],
      },
    ]),
  );
  await page.goto('/nginx');
  await page.getByRole('button', { name: 'DNS 관리' }).click();
  await expect(page.getByText(/공인 IP를 불러오지 못했습니다/)).toBeVisible();
  await expect(page.getByText('DNS 미확인')).toBeVisible();
  await expect(page.getByRole('button', { name: /복사/ })).toHaveCount(0);
  await expect(page.getByText('unknown')).toHaveCount(0);
});

test('프록시의 DNS 재조회 실패는 이전 정상 표시를 지우고 복구할 수 있다', async ({
  page,
}) => {
  await prepare(page);
  await page.route(
    recordsPath,
    readOnly([
      {
        ...response,
        allOk: true,
        records: [
          { type: 'A', host: '@', value: ip, actual: ip, status: 'ok' },
        ],
      },
    ]),
  );
  await page.goto('/nginx');
  const check = page.getByRole('button', { name: 'DNS 상태 확인' });
  await check.click();
  await expect(page.getByText('DNS', { exact: true })).toBeVisible();
  await page.route(recordsPath, (r) => r.fulfill({ status: 503, json: {} }));
  await check.click();
  await expect(page.getByRole('alert')).toContainText(
    'DNS 상태를 불러오지 못했습니다',
  );
  await expect(page.getByText('DNS', { exact: true })).toHaveCount(0);
  await page.route(recordsPath, readOnly([response]));
  await check.click();
  await expect(page.getByText('DNS 미전파')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const width of [320, 768, 1440]) {
  test(`공인 IP와 사이트 상태의 부분 실패와 복구 (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await prepare(page);
    await page.route(ipPath, (r) => r.fulfill({ status: 503, json: {} }));
    await page.route(recordsPath, readOnly([response]));
    await page.goto('/nginx');
    await page.getByRole('button', { name: 'DNS 관리' }).click();
    await expect(page.getByText(domain, { exact: true })).toBeVisible();
    await expect(page.getByText(/공인 IP를 불러오지 못했습니다/)).toBeVisible();
    await expectNoOverflow(page);
    await page.route(ipPath, readOnly({ ip }));
    await page.route(recordsPath, (r) => r.fulfill({ status: 503, json: {} }));
    const refresh = page.getByRole('button', { name: '전체 검증' });
    await refresh.click();
    await expect(page.getByText(ip, { exact: true })).toBeVisible();
    await expect(
      page.getByText(/사이트 DNS 상태를 불러오지 못했습니다.*이전 결과/),
    ).toBeVisible();
    await expect(page.getByText(domain, { exact: true })).toBeVisible();
    await page.route(recordsPath, readOnly([]));
    await refresh.click();
    await expect(
      page.getByText(/등록된 프록시 사이트가 없습니다/),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('프록시에서 이동하면 한 번만 조회하고 이전 도메인 응답을 버린다', async ({
  page,
}) => {
  await prepare(page);
  await page.setViewportSize({ width: 320, height: 820 });
  let checks = 0;
  await page.route(ipPath, readOnly({ ip }));
  await page.route(recordsPath, (r) => {
    checks += 1;
    return readOnly([response])(r);
  });
  await page.goto('/nginx');
  await page.getByRole('button', { name: 'DNS 상태 확인' }).click();
  await page.getByText('DNS 미전파').click();
  await expect(page.getByText('DNS 설정 필요')).toBeVisible();
  expect(checks).toBe(2);
  const input = page.getByRole('textbox', { name: '개별 도메인 DNS 확인' });
  await expect(input).toHaveValue(domain);
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const received: string[] = [];
  await page.route('/api/nginx/dns/verify', async (r) => {
    const selected = r.request().postDataJSON().domain;
    received.push(selected);
    if (selected === domain) await pending;
    await r.fulfill({ json: { ...response, domain: selected } });
  });
  await input.press('Enter');
  await expect.poll(() => received.length).toBe(1);
  await input.fill('other.example.com');
  await input.press('Enter');
  await expect(
    page.getByText('other.example.com', { exact: true }),
  ).toBeVisible();
  release();
  await expectNoOverflow(page);
  expect(received).toEqual([domain, 'other.example.com']);
  await input.fill('new.example.com');
  await expect(
    page.getByText('other.example.com', { exact: true }),
  ).toHaveCount(0);
});
