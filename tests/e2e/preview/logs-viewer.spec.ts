import { test, expect, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

async function downloadText(page: Page, label: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: label, exact: true }).click();
  const stream = await (await pending).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

for (const viewport of sizes) {
  test.describe(`${viewport.width}px 시스템 로그`, () => {
    test.use({ viewport, hasTouch: viewport.width <= 768 });
    test('컨테이너와 보관 파일이 많아도 첫 로그를 읽고 검색할 수 있다', async ({
      page,
    }) => {
      await preview(page);
      await page.route(
        '/api/logs/docker/containers',
        readOnly(
          Array.from({ length: 20 }, (_, i) => ({
            id: String(i),
            name: 'example-catalog-long-container-' + i,
            status: 'Up 1 day',
          })),
        ),
      );
      await page.route(
        '/api/logs/docker/archive/sources*',
        readOnly({
          items: Array.from({ length: 10 }, (_, i) => ({
            id: 'file-' + i,
            label: 'example-archive-' + i,
            type: 'rotated',
            path: '/logs/example.json',
            size: 500,
            modifiedAt: new Date().toISOString(),
            compressed: false,
          })),
        }),
      );
      await page.route(
        '/api/logs?*',
        readOnly({
          logs: [
            'INFO 시작',
            'ERROR 연결 실패',
            'WARN 재시도',
            'a'.repeat(300),
          ],
        }),
      );
      await page.route(
        '/api/logs/docker/archive?*',
        readOnly({ logs: ['INFO 보관 기록'] }),
      );
      await page.goto('/logs');
      await page
        .getByRole('combobox', { name: '로그 종류' })
        .selectOption('docker');
      const output = page.getByRole('region', { name: '로그 본문' });
      await expect(output.getByText('INFO 시작')).toBeInViewport();
      expect(await output.evaluate((el) => el.clientHeight)).toBeGreaterThan(
        140,
      );
      await expectNoOverflow(page);
      const search = page.getByRole('searchbox', { name: '로그 검색' });
      await search.fill('error');
      await expect(output).toContainText('ERROR 연결 실패');
      await expect(output).not.toContainText('INFO 시작');
      await search.fill('없는 내용');
      await expect(output).toContainText('검색 결과가 없습니다.');
      await search.clear();
      if (viewport.width < 1024)
        await page.getByRole('button', { name: '로그 조회 조건' }).click();
      await page
        .getByRole('combobox', { name: '로그 원본' })
        .selectOption('file-2');
      await expectNoOverflow(page);
      if (viewport.width < 1024)
        await page.getByRole('button', { name: '닫기' }).click();
      await expect(output.getByText('INFO 보관 기록')).toBeInViewport();
      await expect(
        page.getByRole('button', { name: '자동 갱신' }),
      ).toBeDisabled();
    });
  });
}

test('실패한 조회를 빈 목록이나 다운로드 가능한 로그처럼 표시하지 않는다', async ({
  page,
}) => {
  await preview(page, ['system:read']);
  await page.route('/api/logs?*', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto('/logs');
  await expect(page.getByRole('alert')).toContainText(
    '로그를 불러오지 못했습니다.',
  );
  await expect(
    page.getByRole('button', { name: '로그 다운로드' }),
  ).toBeDisabled();
  await expect(page.locator('option[value="docker"]')).toHaveCount(0);
  await page.route('/api/logs?*', readOnly({ logs: ['INFO 복구'] }));
  await page.getByRole('button', { name: '로그 새로고침' }).click();
  await expect(page.getByRole('region', { name: '로그 본문' })).toHaveText(
    'INFO 복구',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Docker 조회 요청과 내려받은 파일의 첫 로그 줄을 검증한다', async ({
  page,
}) => {
  await preview(page);
  await page.route(
    '/api/logs/docker/containers',
    readOnly([{ id: 'first', name: 'example', status: 'Up 1 day' }]),
  );
  await page.route(
    '/api/logs/docker/archive/sources*',
    readOnly({ items: [] }),
  );
  await page.route('/api/logs?*', (route) => {
    const type = new URL(route.request().url()).searchParams.get('type');
    return route.fulfill({
      json: {
        logs: type === 'docker' ? ['첫 번째 줄', '두 번째 줄'] : ['다른 로그'],
      },
    });
  });
  await page.goto('/logs');
  const dockerRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).searchParams.has('containerId') &&
      new URL(request.url()).pathname === '/api/logs',
  );
  await page.getByRole('combobox').first().selectOption('docker');
  const url = new URL((await dockerRequest).url());
  expect(url.searchParams.get('type')).toBe('docker');
  expect(url.searchParams.get('containerId')).toBe('first');
  await expect(page.getByText('첫 번째 줄')).toBeVisible();
  const output = await downloadText(page, '로그 다운로드');
  expect(output).toContain('# totalLines: 2\n\n첫 번째 줄\n두 번째 줄');
  await page.getByRole('searchbox', { name: '로그 검색' }).fill('두 번째');
  const filtered = await downloadText(page, '검색 결과 다운로드');
  expect(filtered).toContain('# totalLines: 1\n\n두 번째 줄');
  expect(filtered).not.toContain('첫 번째 줄');
});

test('직접 입력한 기간과 오류 필터만 요청하고 잘못된 날짜는 보내지 않는다', async ({
  page,
}) => {
  await preview(page);
  await page.route(
    '/api/logs/docker/containers',
    readOnly([{ id: 'first', name: 'example', status: 'Up' }]),
  );
  await page.route(
    '/api/logs/docker/archive/sources*',
    readOnly({ items: [] }),
  );
  const queries: URLSearchParams[] = [];
  await page.route('/api/logs?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    queries.push(params);
    return route.fulfill({ json: { logs: [params.get('filter') ?? 'all'] } });
  });
  await page.goto('/logs');
  await page
    .getByRole('combobox', { name: '로그 종류' })
    .selectOption('docker');
  await page
    .getByRole('combobox', { name: '조회 기간' })
    .selectOption('custom');
  await expect(page.getByRole('button', { name: '자동 갱신' })).toBeDisabled();
  await page.getByLabel('시작 시각').fill('2025-02-03T12:00');
  await page.getByLabel('끝 시각').fill('2025-02-03T11:00');
  await expect(page.getByRole('alert')).toContainText('시작 시각보다');
  await expect(
    page.getByRole('button', { name: '로그 새로고침' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '에러만' }).click();
  await page.getByLabel('끝 시각').fill('2025-02-03T13:00');
  await expect(page.getByRole('region', { name: '로그 본문' })).toHaveText(
    'errors',
  );
  const filtered = queries.filter(
    (params) => params.get('filter') === 'errors',
  );
  expect(filtered).toHaveLength(1);
  expect(
    Date.parse(filtered[0].get('until') ?? '') -
      Date.parse(filtered[0].get('since') ?? ''),
  ).toBe(3600000);
});

test('자동 갱신 중 지난 로그를 읽다가 맨 아래로 돌아오면 최신 줄을 다시 따라간다', async ({
  page,
}) => {
  await preview(page);
  let count = 0;
  await page.route('/api/logs?*', (route) => {
    count += 10;
    return route.fulfill({
      json: {
        logs: Array.from({ length: 100 + count }, (_, i) => '기록 ' + (i + 1)),
      },
    });
  });
  await page.goto('/logs');
  const output = page.getByRole('region', { name: '로그 본문' });
  const last = output.locator('div > div').last();
  const refresh = page.getByRole('button', { name: '로그 새로고침' });
  await expect(output.getByText('기록 1', { exact: true })).toBeInViewport();
  await page.getByRole('button', { name: '자동 갱신' }).click();
  await expect(last).toBeInViewport();
  await output.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(output.getByText('기록 1', { exact: true })).toBeInViewport();
  const current = await last.textContent();
  await refresh.click();
  await expect(last).not.toHaveText(current ?? '');
  await expect(output.getByText('기록 1', { exact: true })).toBeInViewport();
  await page.getByRole('button', { name: '맨 아래로' }).click();
  await expect(last).toBeInViewport();
  const next = await last.textContent();
  await refresh.click();
  await expect(last).not.toHaveText(next ?? '');
  await expect(last).toBeInViewport();
});
