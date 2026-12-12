import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const optionsPath = '/api/nginx/upstreams';
const existing = {
  name: 'docs',
  domain: 'docs.example.com',
  upstream: 'https://custom.example.com',
  enabled: true,
  ssl: true,
  sslCert: '',
  sslKey: '',
  websocket: false,
};
const longName = 'application-for-testing-a-long-hostname-in-a-small-dialog';
const choices = [
  longName,
  'edge',
  'archive',
  'reports',
  'images',
  'example',
].map((name) => ({
  name,
  status: 'running',
  image: 'example',
  upstreams: [{ label: name + ':8080', value: 'http://' + name + ':8080' }],
}));
async function setup(page: Page) {
  await preview(page, ['system:read', 'system:write']);
  await page.route('/api/nginx/sites', readOnly([existing]));
  await page.route('/api/nginx/certs', readOnly([]));
  await page.route(
    '/api/nginx/certs/renewal-status',
    readOnly({ success: null, message: '', lastRunAt: null }),
  );
  const writes: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/nginx/') && req.method() !== 'GET')
      writes.push(req.method());
  });
  return writes;
}

test('새 창의 조회 실패 때 지난 대상이 남지 않고 재시도 중 수동 주소를 보존한다', async ({
  page,
}) => {
  const writes = await setup(page);
  await page.route(optionsPath, readOnly(choices));
  await page.goto('/nginx');
  const create = page.getByRole('button', { name: '사이트 추가' });
  await create.click();
  const dialog = page.getByRole('dialog');
  const cached = dialog.getByText('edge:8080', { exact: true });
  await expect(cached).toBeVisible();
  await dialog.getByRole('button', { name: '취소' }).click();
  await page.route(optionsPath, (r) => r.fulfill({ status: 503, json: {} }));
  await page.getByRole('button', { name: '수정', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    '연결 대상을 불러오지 못했습니다',
  );
  await expect(cached).toHaveCount(0);
  const address = dialog.getByLabel('프록시 대상');
  await expect(address).toHaveValue(existing.upstream);
  const manual = 'https://manual.example.com';
  await address.fill(manual);
  await page.route(
    optionsPath,
    readOnly([{ name: 'invalid', upstreams: [null] }]),
  );
  const retry = dialog.getByRole('button', { name: '연결 대상 다시 조회' });
  await retry.click();
  await expect(retry).toBeEnabled();
  await expect(address).toHaveValue(manual);
  await page.route(optionsPath, readOnly([]));
  await retry.click();
  await expect(
    dialog.getByText('선택 가능한 연결 대상이 없습니다.'),
  ).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(address).toHaveValue(manual);
  await dialog.getByRole('button', { name: '취소' }).click();
  expect(writes).toEqual([]);
});

test('취소한 창의 조회가 늦게 끝나도 새 창의 후보를 바꾸지 않는다', async ({
  page,
}) => {
  const writes = await setup(page);
  let calls = 0;
  let release: (() => void) | undefined;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(optionsPath, async (route) => {
    calls += 1;
    if (calls === 1) {
      await waiting;
      await readOnly(choices.slice(0, 1))(route);
    } else {
      await readOnly(choices.slice(1))(route);
    }
  });
  await page.goto('/nginx');
  const create = page.getByRole('button', { name: '사이트 추가' });
  const dialog = page.getByRole('dialog');
  await create.click();
  await expect.poll(() => calls).toBe(1);
  await expect(dialog.getByText('연결 대상 조회 중')).toBeVisible();
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(dialog).toHaveCount(0);
  await create.click();
  const selected = dialog.getByRole('button', { name: 'edge:8080' });
  await expect(selected).toBeVisible();
  if (!release) throw new Error('첫 번째 응답이 준비되지 않았습니다.');
  release();
  await selected.click();
  await expect(dialog.getByText('후보 5 / 5')).toBeVisible();
  await expect(dialog.getByLabel('프록시 대상')).toHaveValue(
    'http://edge:8080',
  );
  await expect(dialog.getByText(longName + ':8080')).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const size of sizes) {
  test(`도커의 연결 주소를 유지하고 이름으로 대상을 골라 취소한다 (${size.width})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const writes = await setup(page);
    let calls = 0;
    await page.route(optionsPath, (r) => {
      calls += 1;
      return readOnly(choices)(r);
    });
    await page.goto(
      '/nginx?name=docs&upstream=' + encodeURIComponent(existing.upstream),
    );
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('설정 파일 이름')).toHaveValue(
      existing.name,
    );
    const address = dialog.getByLabel('프록시 대상');
    await expect(address).toHaveValue(existing.upstream);
    const search = dialog.getByRole('searchbox', { name: '연결 대상 검색' });
    await expect(dialog.getByText('후보 6 / 6')).toBeVisible();
    await search.fill('  APPLICATION  ');
    await expect(dialog.getByText('후보 1 / 6')).toBeVisible();
    const result = dialog.getByRole('button', { name: longName + ':8080' });
    await expect(result).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'edge:8080' })).toHaveCount(
      0,
    );
    await expectNoOverflow(page);
    await result.click();
    await expect(address).toHaveValue('http://' + longName + ':8080');
    await expect(result).toHaveAttribute('aria-pressed', 'true');
    await search.fill('not-found');
    await expect(dialog.getByText('검색 결과가 없습니다.')).toBeVisible();
    await search.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(search).toHaveValue('');
    await dialog.getByRole('button', { name: '취소' }).click();
    await expect(dialog).toHaveCount(0);
    expect(calls).toBe(1);
    expect(writes).toEqual([]);
  });
}
