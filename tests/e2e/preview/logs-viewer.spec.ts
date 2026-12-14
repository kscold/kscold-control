import { test, expect, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const controlService = {
  id: 'control',
  name: 'Control',
  sources: [
    { id: 'control:out', label: '실행 기록', kind: 'control-out' },
    { id: 'control:err', label: '오류 기록', kind: 'control-err' },
  ],
};
const exampleService = {
  id: 'example',
  name: '예시 서비스',
  sources: [
    { id: 'example:app', label: '전체 출력', kind: 'docker' },
    { id: 'example:access', label: '접속 기록', kind: 'container-file' },
  ],
};

function serviceRead(sourceId: string, logs: string[], error?: string) {
  return {
    sourceId,
    lines: 200,
    logs,
    error: error ?? null,
    readAt: '2026-01-02T03:04:05.000Z',
  };
}

async function serviceRoutes(page: Page, services = [controlService]) {
  await page.route('/api/logs/services', readOnly({ services, problems: [] }));
  await page.route('/api/logs/services/read?*', (route) => {
    const sourceId =
      new URL(route.request().url()).searchParams.get('sourceId') ?? '';
    return route.fulfill({ json: serviceRead(sourceId, ['INFO ' + sourceId]) });
  });
}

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

    test('로그 종류가 많고 줄이 길어도 화면을 넘지 않고 최신 줄을 보여 준다', async ({
      page,
    }) => {
      await preview(page);
      const manySources = {
        id: 'many',
        name: '로그 종류가 많은 서비스',
        sources: Array.from({ length: 8 }, (_, i) => ({
          id: 'many:' + i,
          label: '아주 긴 이름의 로그 종류 ' + i,
          kind: 'container-file',
        })),
      };
      await page.route(
        '/api/logs/services',
        readOnly({ services: [controlService, manySources], problems: [] }),
      );
      await page.route('/api/logs/services/read?*', (route) => {
        const sourceId =
          new URL(route.request().url()).searchParams.get('sourceId') ?? '';
        return route.fulfill({
          json: serviceRead(sourceId, [
            'INFO 시작',
            'a'.repeat(300),
            'INFO 마지막 ' + sourceId,
          ]),
        });
      });
      await page.goto('/logs');
      const output = page.getByRole('region', { name: '로그 본문' });
      // 작은 화면에서는 조작 장치 아래로 페이지를 내려야 로그 칸 전체가 보인다
      await output.scrollIntoViewIfNeeded();
      await expect(
        output.getByText('INFO 마지막 control:out', { exact: true }),
      ).toBeInViewport();
      expect(await output.evaluate((el) => el.clientHeight)).toBeGreaterThan(
        140,
      );
      await expectNoOverflow(page);
      await page.getByRole('tab', { name: '로그 종류가 많은 서비스' }).click();
      await page
        .getByRole('button', { name: '아주 긴 이름의 로그 종류 7' })
        .click();
      await output.scrollIntoViewIfNeeded();
      await expect(
        output.getByText('INFO 마지막 many:7', { exact: true }),
      ).toBeInViewport();
      await expectNoOverflow(page);
    });

    test('컨테이너와 보관 파일이 많아도 첫 로그를 읽고 검색할 수 있다', async ({
      page,
    }) => {
      await preview(page);
      await serviceRoutes(page);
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
            'a'.repeat(300),
            'WARN 재시도',
          ],
        }),
      );
      await page.route(
        '/api/logs/docker/archive?*',
        readOnly({ logs: ['INFO 보관 기록'] }),
      );
      await page.goto('/logs');
      await page.getByRole('tab', { name: 'Docker 컨테이너' }).click();
      const output = page.getByRole('region', { name: '로그 본문' });
      await expect(output).toContainText('INFO 시작');
      await output.scrollIntoViewIfNeeded();
      await expect(
        output.getByText('WARN 재시도', { exact: true }),
      ).toBeInViewport();
      expect(await output.evaluate((el) => el.clientHeight)).toBeGreaterThan(
        140,
      );
      await expectNoOverflow(page);
      const search = page.getByRole('searchbox', { name: '로그 검색' });
      await search.fill('error');
      await expect(output).toContainText('ERROR 연결 실패');
      await expect(output).not.toContainText('INFO 시작');
      await search.fill('없는 내용');
      await expect(output).toContainText('조건에 맞는 줄이 없습니다.');
      await search.clear();
      if (viewport.width < 1024)
        await page.getByRole('button', { name: '로그 조회 조건' }).click();
      await page
        .getByRole('combobox', { name: '로그 원본' })
        .selectOption('file-2');
      await expectNoOverflow(page);
      if (viewport.width < 1024)
        await page.getByRole('button', { name: '닫기' }).click();
      await output.scrollIntoViewIfNeeded();
      await expect(
        output.getByText('INFO 보관 기록', { exact: true }),
      ).toBeInViewport();
      await expect(page.getByRole('button', { name: '실시간' })).toBeDisabled();
    });
  });
}

test('서비스와 로그 종류를 골라 읽고 다시 열면 마지막 선택을 보여 준다', async ({
  page,
}) => {
  await preview(page);
  const reads: URLSearchParams[] = [];
  await page.route(
    '/api/logs/services',
    readOnly({
      services: [controlService, exampleService],
      problems: ['example 서비스의 web: path 는 / 로 시작해야 합니다.'],
    }),
  );
  await page.route('/api/logs/services/read?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    reads.push(params);
    const sourceId = params.get('sourceId') ?? '';
    return route.fulfill({
      json:
        sourceId === 'example:app'
          ? serviceRead(sourceId, [], '컨테이너가 꺼져 있습니다.')
          : serviceRead(sourceId, ['INFO ' + sourceId]),
    });
  });
  await page.goto('/logs');
  const output = page.getByRole('region', { name: '로그 본문' });
  await expect(page.getByRole('tab', { name: 'Control' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(
    output.getByText('INFO control:out', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: /1개 항목을 건너뛰었습니다/ }).click();
  await expect(
    page.getByText('example 서비스의 web: path 는 / 로 시작해야 합니다.'),
  ).toBeVisible();

  await page.getByRole('tab', { name: '예시 서비스' }).click();
  await expect(output.getByRole('alert')).toContainText(
    '컨테이너가 꺼져 있습니다.',
  );
  await expect(
    page.getByRole('button', { name: '로그 다운로드' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '접속 기록' }).click();
  await expect(
    output.getByText('INFO example:access', { exact: true }),
  ).toBeVisible();
  await page.getByRole('combobox', { name: '읽을 줄 수' }).selectOption('1000');
  await expect.poll(() => reads.at(-1)?.get('lines')).toBe('1000');
  expect(reads.at(-1)?.get('sourceId')).toBe('example:access');

  await page.reload();
  await expect(page.getByRole('tab', { name: '예시 서비스' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: '접속 기록' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('tab', { name: '예시 서비스' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Control' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Control' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('End');
  await expect(
    page.getByRole('tab', { name: 'Docker 컨테이너' }),
  ).toHaveAttribute('aria-selected', 'true');
});

test('수준을 골라 보고 화면에 보이는 줄만 다운로드한다', async ({ page }) => {
  await preview(page);
  await page.route(
    '/api/logs/services',
    readOnly({ services: [exampleService], problems: [] }),
  );
  await page.route(
    '/api/logs/services/read?*',
    readOnly(
      serviceRead('example:app', [
        'INFO 시작',
        '2026-01-02 03:04:05 WARN 느린 응답',
        'ERROR 연결 실패',
        '203.0.113.5 - - [02/Jan/2026:03:04:05 +0000] "GET /api/errors HTTP/1.1" 200 12 "-" "-"',
        '203.0.113.5 - - [02/Jan/2026:03:04:06 +0000] "GET /api/orders HTTP/1.1" 502 0 "-" "-"',
      ]),
    ),
  );
  await page.goto('/logs');
  const output = page.getByRole('region', { name: '로그 본문' });
  const levels = page.getByRole('group', { name: '로그 수준' });
  await expect(levels.getByRole('button', { name: /경고 이상/ })).toContainText(
    '3',
  );
  await expect(levels.getByRole('button', { name: /^오류/ })).toContainText(
    '2',
  );
  await levels.getByRole('button', { name: /^오류/ }).click();
  await expect(output).toContainText('ERROR 연결 실패');
  await expect(output).toContainText('/api/orders');
  await expect(output).not.toContainText('INFO 시작');
  await expect(output).not.toContainText('/api/errors');
  const filtered = await downloadText(page, '거른 로그 다운로드');
  expect(filtered).toContain('# filtered: true');
  expect(filtered).toContain('# totalLines: 2\n\nERROR 연결 실패\n');
  expect(filtered).not.toContain('INFO 시작');

  await levels.getByRole('button', { name: '전체', exact: true }).click();
  await page.getByRole('searchbox', { name: '로그 검색' }).fill('연결');
  await expect(output.locator('mark')).toHaveText(['연결']);
  const searched = await downloadText(page, '검색 결과 다운로드');
  expect(searched).toContain('# totalLines: 1\n\nERROR 연결 실패');
});

test('실패한 조회를 빈 목록이나 다운로드 가능한 로그처럼 표시하지 않는다', async ({
  page,
}) => {
  await preview(page, ['system:read']);
  await page.goto('/logs');
  await expect(page.getByRole('alert')).toContainText(
    '로그 목록을 불러오지 못했습니다.',
  );
  await expect(page.getByRole('tab', { name: 'Docker 컨테이너' })).toHaveCount(
    0,
  );

  await page.route(
    '/api/logs/services',
    readOnly({ services: [controlService], problems: [] }),
  );
  await page.route('/api/logs/services/read?*', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.getByRole('button', { name: '다시 불러오기' }).click();
  await expect(page.getByRole('alert')).toContainText(
    '로그를 불러오지 못했습니다.',
  );
  await expect(
    page.getByRole('button', { name: '로그 다운로드' }),
  ).toBeDisabled();

  await page.route(
    '/api/logs/services/read?*',
    readOnly(serviceRead('control:out', ['INFO 복구'])),
  );
  await page.getByRole('button', { name: '로그 새로고침' }).click();
  await expect(
    page
      .getByRole('region', { name: '로그 본문' })
      .getByText('INFO 복구', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '로그 다운로드' }),
  ).toBeEnabled();
});

test('Docker 조회 요청과 내려받은 파일의 첫 로그 줄을 검증한다', async ({
  page,
}) => {
  await preview(page);
  await serviceRoutes(page);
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
  await page.getByRole('tab', { name: 'Docker 컨테이너' }).click();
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
  await serviceRoutes(page);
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
  await page.getByRole('tab', { name: 'Docker 컨테이너' }).click();
  await page
    .getByRole('combobox', { name: '조회 기간' })
    .selectOption('custom');
  await expect(page.getByRole('button', { name: '실시간' })).toBeDisabled();
  await page.getByLabel('시작 시각').fill('2025-02-03T12:00');
  await page.getByLabel('끝 시각').fill('2025-02-03T11:00');
  await expect(page.getByRole('alert')).toContainText('시작 시각보다');
  await expect(
    page.getByRole('button', { name: '로그 새로고침' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '오류 줄만' }).click();
  await page.getByLabel('끝 시각').fill('2025-02-03T13:00');
  await expect(
    page
      .getByRole('region', { name: '로그 본문' })
      .getByText('errors', { exact: true }),
  ).toBeVisible();
  const filtered = queries.filter(
    (params) => params.get('filter') === 'errors',
  );
  expect(filtered).toHaveLength(1);
  expect(
    Date.parse(filtered[0].get('until') ?? '') -
      Date.parse(filtered[0].get('since') ?? ''),
  ).toBe(3600000);
});

test('실시간 중 지난 로그를 읽다가 최신 로그로 돌아오면 새 줄을 다시 따라간다', async ({
  page,
}) => {
  await preview(page);
  let count = 0;
  await page.route(
    '/api/logs/services',
    readOnly({ services: [controlService], problems: [] }),
  );
  await page.route('/api/logs/services/read?*', (route) => {
    count += 10;
    return route.fulfill({
      json: serviceRead(
        'control:out',
        Array.from({ length: 100 + count }, (_, i) => '기록 ' + (i + 1)),
      ),
    });
  });
  await page.goto('/logs');
  const output = page.getByRole('region', { name: '로그 본문' });
  const first = output.getByText('기록 1', { exact: true });
  const last = output.locator('div > div').last();
  const refresh = page.getByRole('button', { name: '로그 새로고침' });
  // 처음에는 가장 최근 줄을 보여 준다
  await expect(last).toBeInViewport();
  await expect(first).not.toBeInViewport();
  const live = page.getByRole('button', { name: '실시간' });
  await live.click();
  await expect(live).toHaveAttribute('aria-pressed', 'true');
  await output.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(first).toBeInViewport();
  const current = await last.textContent();
  await refresh.click();
  await expect(last).not.toHaveText(current ?? '');
  await expect(first).toBeInViewport();
  await page.getByRole('button', { name: '최신 로그로' }).click();
  await expect(last).toBeInViewport();
  const next = await last.textContent();
  await refresh.click();
  await expect(last).not.toHaveText(next ?? '');
  await expect(last).toBeInViewport();
});
