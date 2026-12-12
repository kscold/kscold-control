import { test, expect, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const createdAt = new Date().toISOString();
const event = {
  id: 'event-1',
  domain: 'docker',
  action: 'example.update',
  summary: '예제 서비스의 상태 점검 주기를 바꿨습니다.',
  targetType: '서비스',
  targetId: 'example-catalog',
  createdAt,
  actorId: 'demo',
  actorEmail: 'long-example-name-for-layout-checks-without-spaces@example.com',
  metadata: {
    before: { frequency: 30 },
    after: { frequency: 90 },
    ['example'.repeat(10)]: 'sample'.repeat(60),
  },
};
const feed = {
  items: [
    { event, kind: 'human', attention: true, count: 1, firstAt: createdAt },
  ],
  counts: { human: 1, system: 0, attention: 1, all: 1 },
  hasMore: false,
};
async function open(page: Page) {
  await preview(page, ['system:read']);
  await page.route('/api/audit/feed?*', readOnly(feed));
  await page.goto('/audit');
  await expect(page.getByText(event.summary)).toBeVisible();
}

for (const viewport of sizes) {
  test.describe(`${viewport.width}px 운영 기록`, () => {
    test.use({ viewport, hasTouch: viewport.width <= 768 });
    test('첫 기록과 검색 조건이 잘리지 않고 키보드와 터치로 상세 내용을 볼 수 있다', async ({
      page,
    }) => {
      await open(page);
      await expect(
        page.getByRole('combobox', { name: '기록 분류' }),
      ).toBeInViewport();
      await expect(
        page.getByRole('combobox', { name: '조회 기간' }),
      ).toBeInViewport();
      const row = page.getByRole('button', { name: new RegExp(event.summary) });
      await expect(row).toBeInViewport({ ratio: 1 });
      await expectNoOverflow(page);
      await row.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('frequency')).toBeVisible();
      await dialog.getByRole('button', { name: '원본 기록 보기' }).click();
      await expect(dialog.locator('pre')).toContainText(event.id);
      await expectNoOverflow(page);
      await page.keyboard.press('Escape');
      await expect(row).toBeFocused();
      const current = page.getByRole('tab', { selected: true });
      await current.focus();
      await page.keyboard.press('ArrowRight');
      await expect(
        page.getByRole('tab', { name: /확인할 일/ }),
      ).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tab', { name: /확인할 일/ })).toBeFocused();
      await page
        .getByRole('combobox', { name: '조회 기간' })
        .selectOption('date');
      await page.getByLabel('조회 날짜').fill('2025-06-01');
      await page
        .getByRole('combobox', { name: '기록 분류' })
        .selectOption('docker');
      await expectNoOverflow(page);
      await page.getByRole('button', { name: '조회 조건 초기화' }).click();
      await expect(
        page.getByRole('combobox', { name: '조회 기간' }),
      ).toHaveValue('week');
      await expect(
        page.getByRole('combobox', { name: '기록 분류' }),
      ).toHaveValue('all');
    });
  });
}

test('조건을 바꾼 뒤 조회에 실패하면 이전 결과나 빈 결과를 보여주지 않고 다시 시도한다', async ({
  page,
}) => {
  await open(page);
  await page.route('/api/audit/feed?*', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.getByRole('searchbox', { name: '기록 검색' }).fill('예제');
  await expect(page.getByRole('button', { name: '내보내기' })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText(
    '기록을 불러오지 못했습니다',
  );
  await expect(page.getByText(event.summary)).toHaveCount(0);
  await expect(page.getByText(/기록이 없습니다/)).toHaveCount(0);
  await page.route('/api/audit/feed?*', readOnly(feed));
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByText(event.summary)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('기간, 분류, 검색어가 일치하는 전체 유형 파일을 내보내고 오류가 나면 같은 조건으로 다시 받는다', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('combobox', { name: '조회 기간' }).selectOption('date');
  await page.getByLabel('조회 날짜').fill('2025-06-01');
  await page
    .getByRole('combobox', { name: '기록 분류' })
    .selectOption('docker');
  const lookup = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get('search') === '점검',
  );
  await page.getByRole('searchbox', { name: '기록 검색' }).fill('점검');
  const filters = new URL((await lookup).url()).searchParams;
  await page.route('/api/audit/export?*', (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.getByRole('button', { name: '내보내기' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('전체 유형');
  await expect(dialog).toContainText('2025-06-01');
  await expect(dialog).toContainText('컨테이너');
  await expect(dialog).toContainText('점검');
  await dialog.getByRole('button', { name: /CSV/ }).click();
  await expect(dialog.getByRole('alert')).toContainText('내보내지 못했습니다');
  await page.route(
    '/api/audit/export?*',
    readOnly({ item: { exportedAt: createdAt, items: [event], total: 1 } }),
  );
  const file = page.waitForEvent('download');
  const exported = page.waitForRequest(/\/api\/audit\/export\?/);
  await dialog.getByRole('button', { name: /CSV/ }).click();
  const query = new URL((await exported).url()).searchParams;
  for (const key of ['domain', 'search', 'from', 'to']) {
    expect(query.get(key)).toBeTruthy();
    expect(query.get(key)).toBe(filters.get(key));
  }
  expect(query.get('domain')).toBe('docker');
  expect(query.get('search')).toBe('점검');
  const data = await (await file).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of data) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString('utf8')).toContain(event.summary);
  await expect(dialog).toHaveCount(0);
});

test('상세 창에서 긴 대상 이름을 다시 입력하지 않고 관련 기록을 찾는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await page.getByText(event.summary).click();
  const dialog = page.getByRole('dialog');
  const request = page.waitForRequest(
    (request) =>
      new URL(request.url()).searchParams.get('search') === event.targetId,
  );
  await dialog.getByRole('button', { name: '대상으로 검색' }).click();
  await request;
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('searchbox', { name: '기록 검색' })).toHaveValue(
    event.targetId,
  );
  await expect(
    page.getByRole('searchbox', { name: '기록 검색' }),
  ).toBeInViewport();
  await page.getByText(event.summary).click();
  await dialog.getByRole('button', { name: '작업자로 검색' }).click();
  await expect(page.getByRole('searchbox', { name: '기록 검색' })).toHaveValue(
    event.actorEmail,
  );
});

test('요약이 매우 길어도 작은 화면의 상세 본문을 스크롤할 수 있다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await preview(page);
  const record = { ...event, summary: '예제'.repeat(230) };
  await page.route(
    '/api/audit/feed?*',
    readOnly({ ...feed, items: [{ ...feed.items[0], event: record }] }),
  );
  await page.goto('/audit');
  await page.getByText(record.summary).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: '원본 기록 보기' })
    .click({ timeout: 3000 });
  await expect(dialog.locator('pre')).toBeInViewport();
  await expectNoOverflow(page);
});
