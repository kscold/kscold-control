import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const endpoint = '**/api/repository/projects';
const projects = ['store', 'mobile', 'preview-' + 'service-'.repeat(6)].map(
  (name, i) => ({
    id: 'project-' + i,
    name,
    description: i === 1 ? '주문 목록' : null,
    fileCount: 2,
    totalSize: 4340,
    updatedAt: '2025-01-20T01:02:03Z',
  }),
);
const filePath = 'src/orders/index.ts';
const tree = {
  name: '',
  path: '',
  type: 'directory',
  children: [
    {
      type: 'directory',
      name: 'src',
      path: 'src',
      children: [
        {
          type: 'directory',
          name: 'orders',
          path: 'src/orders',
          children: [
            { type: 'file', name: 'index.ts', path: filePath, size: 1200 },
          ],
        },
      ],
    },
    { type: 'file', name: 'index.ts', path: 'index.ts', size: 22 },
  ],
};
const versions = ['new', 'before', 'first'].map((id, i) => ({
  id,
  createdAt: '2025-01-1' + (9 - i) + 'T01:02:03Z',
  filename: 'archive-'.repeat(7) + id + '.tar.gz',
  compressedSize: 512,
}));
const file = {
  path: filePath,
  content: 'const total = 42;\n// ' + 'long line '.repeat(10),
  encoding: 'utf8',
  truncated: false,
  size: 1200,
};

async function setup(page: Page, extra: string[] = []) {
  await preview(page, ['repository:read', ...extra]);
  await page.route(endpoint, readOnly({ items: projects }));
  await page.route(endpoint + '/*/tree', readOnly(tree));
  await page.route(endpoint + '/*/versions', readOnly({ items: versions }));
  await page.route(endpoint + '/*/file?*', readOnly(file));
  await page.route(endpoint + '/*/file-at-version?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill({
      json: {
        ...file,
        found: true,
        content:
          'const total = ' +
          (params.get('versionId') === 'first' ? '10' : '41') +
          ';',
      },
    });
  });
}

for (const size of sizes) {
  test(`저장소 ${size.width}px: 검색, 파일 비교, 목록 복귀`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await setup(page);
    await page.goto('/repository');
    await expect(page.getByText('mobile', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /새 프로젝트|삭제/ }),
    ).toHaveCount(0);
    await expectNoOverflow(page);
    const projectsSearch = page.getByRole('searchbox', {
      name: '프로젝트 검색',
    });
    await projectsSearch.fill('주문');
    await expect(page.getByText('store', { exact: true })).toBeHidden();
    await page.getByRole('button', { name: 'mobile 열기' }).press('Enter');
    await expect(page.getByRole('button', { name: '업로드' })).toHaveCount(0);
    const paths = page.getByRole('searchbox', { name: '파일 경로 검색' });
    await paths.fill('ORDERS/index');
    const selected = page.getByRole('button', { name: filePath, exact: true });
    await expect(selected).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'index.ts', exact: true }),
    ).toBeHidden();
    await selected.click();
    await expect(page.locator('pre code')).toContainText('const total = 42;');
    await expectNoOverflow(page);
    await page.getByRole('button', { name: '버전 비교' }).click();
    const version = page.getByRole('combobox', { name: '비교할 버전' });
    await expect(version).toHaveValue('before');
    await expect(page.locator('pre')).toContainText('const total = 41;');
    await version.selectOption('first');
    await expect(page.locator('pre')).toContainText('const total = 10;');
    await expect(page.locator('pre')).not.toContainText('const total = 41;');
    await expectNoOverflow(page);
    if (size.width <= 768)
      await page.getByRole('button', { name: '파일 목록' }).click();
    await expect(paths).toHaveValue('ORDERS/index');
    await page.getByRole('button', { name: '버전', exact: true }).click();
    await expect(page.getByText(versions[1].filename)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /삭제|되돌리기/ }),
    ).toHaveCount(0);
    await expectNoOverflow(page);
    await page.getByRole('button', { name: '프로젝트 목록' }).click();
    await expect(projectsSearch).toHaveValue('주문');
    await expect(
      page.getByRole('button', { name: 'mobile 열기' }),
    ).toBeFocused();
  });
}

test('목록과 파일 조회 실패는 빈 상태가 아니며 현재 위치에서 다시 읽는다', async ({
  page,
}) => {
  await setup(page);
  const failed = { status: 503, json: { message: '잠시 후 다시 시도하세요' } };
  let failList = true;
  await page.route(endpoint, (route) =>
    failList ? route.fulfill(failed) : route.fallback(),
  );
  await page.goto('/repository');
  await expect(page.getByRole('alert')).toContainText('프로젝트 목록');
  await expect(page.getByText('아직 프로젝트가 없습니다')).toHaveCount(0);
  failList = false;
  const retry = page.getByRole('button', { name: '다시 시도' });
  await retry.click();
  await page.route(endpoint + '/*/tree', (route) => route.fulfill(failed), {
    times: 1,
  });
  await page.getByRole('button', { name: 'store 열기' }).click();
  await expect(page.getByRole('alert')).toContainText('파일 목록');
  await expect(page.getByText('아직 올린 파일이 없습니다')).toHaveCount(0);
  await retry.click();
  await page.route(endpoint + '/*/file?*', (route) => route.fulfill(failed), {
    times: 1,
  });
  await page.getByRole('button', { name: 'orders', exact: true }).click();
  await page.getByRole('button', { name: filePath }).click();
  await expect(page.getByRole('alert')).toContainText('파일 내용');
  await retry.click();
  await expect(page.locator('pre code')).toContainText('const total = 42;');
});

test('프로젝트 내려받기는 실패가 보이고 재시도 시 실제 응답과 파일명이 일치한다', async ({
  page,
}) => {
  await setup(page);
  const body = gzipSync('archive example');
  await page.route(endpoint + '/project-0/download', (route) =>
    route.fulfill({
      body,
      contentType: 'application/gzip',
      headers: { 'Content-Disposition': 'attachment; filename="store.tar.gz"' },
    }),
  );
  await page.route(
    endpoint + '/project-0/download',
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 1 },
  );
  await page.goto('/repository');
  const download = page.getByRole('button', { name: 'store 다운로드' });
  await download.click();
  await expect(page.getByRole('alert')).toContainText('다운로드');
  const ready = page.waitForEvent('download');
  await download.click();
  const result = await ready;
  expect(result.suggestedFilename()).toBe('store.tar.gz');
  expect(await readFile(await result.path())).toEqual(body);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'store 열기' }).click();
  await page.route(endpoint + '/project-0/download', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<html>로그인</html>',
    }),
  );
  let invalidDownload = false;
  page.on('download', () => {
    invalidDownload = true;
  });
  await page.getByRole('button', { name: '현재 프로젝트 다운로드' }).click();
  await expect(page.getByRole('alert')).toContainText('다운로드');
  expect(invalidDownload).toBe(false);
});

test('모바일에서 쓰기 권한은 복원과 폴더 선택만 허용하고 조회 실패를 알려 준다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[0]);
  await setup(page, ['repository:write']);
  const session = endpoint + '/*/upload-sessions/latest?*';
  await page.route(session, readOnly({ item: null }));
  await page.route(
    session,
    (route) => route.fulfill({ status: 403, json: {} }),
    { times: 1 },
  );
  await page.goto('/repository');
  await expect(page.getByRole('button', { name: '새 프로젝트' })).toBeVisible();
  await expect(page.getByRole('button', { name: /삭제/ })).toHaveCount(0);
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'store 열기' }).click();
  await page.getByRole('button', { name: '업로드', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('최근 업로드 상태');
  const retry = page.getByRole('button', { name: '다시 시도' });
  await retry.click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expectNoOverflow(page);
  const selection = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '업로드 폴더 선택' }).press('Enter');
  await selection;
  await page.getByRole('button', { name: '버전', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '이 버전으로 되돌리기' }),
  ).toHaveCount(2);
  await expect(page.getByRole('button', { name: /삭제/ })).toHaveCount(0);
  await expectNoOverflow(page);
});

test('삭제 권한은 업로드와 별도이며 삭제 요청이 실패하면 목록을 보존한다', async ({
  page,
}) => {
  await setup(page, ['repository:delete']);
  await page.route(endpoint + '/project-0', (route) =>
    route.fulfill({ status: 403, json: {} }),
  );
  await page.goto('/repository');
  await expect(page.getByRole('button', { name: '새 프로젝트' })).toHaveCount(
    0,
  );
  page.once('dialog', async (dialog) => {
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'store 삭제' }).click();
  await expect(page.getByRole('alert')).toContainText('삭제');
  await page.getByRole('button', { name: 'store 열기' }).click();
  await expect(
    page.getByRole('button', { name: '업로드', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: '버전', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '이전 버전 모두 삭제' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '이 버전으로 되돌리기' }),
  ).toHaveCount(0);
});

test('이전 프로젝트의 지연된 응답을 취소하고 새 프로젝트의 선택 상태를 유지한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setup(page);
  const url = endpoint + '/project-0/tree';
  let finish!: () => void;
  const delay = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route(url, async (route) => {
    await delay;
    await route.fulfill({
      json: {
        ...tree,
        children: [{ type: 'file', path: 'old.md', name: 'old.md' }],
      },
    });
  });
  await page.goto('/repository');
  const started = page.waitForRequest(url);
  await page.getByRole('button', { name: 'store 열기' }).click();
  await started;
  const aborted = page.waitForEvent('requestfailed', (request) =>
    request.url().endsWith('project-0/tree'),
  );
  try {
    await page.getByRole('button', { name: 'mobile 열기' }).click();
    await page.getByRole('button', { name: 'index.ts', exact: true }).click();
    await expect(page.locator('pre code')).toContainText('const total = 42;');
    await aborted;
  } finally {
    finish();
  }
  await expect(page.getByRole('button', { name: 'old.md' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'mobile' })).toBeVisible();
});

test('부분 응답과 바이너리를 전체 파일로 복사하거나 비교할 수 없다', async ({
  page,
}) => {
  await setup(page);
  await page.route(endpoint + '/*/file?*', (route) => {
    const path = new URL(route.request().url()).searchParams.get('path');
    return route.fulfill({
      json:
        path === filePath
          ? { ...file, truncated: true }
          : { ...file, path, truncated: true, encoding: 'base64', content: '' },
    });
  });
  await page.goto('/repository');
  await page.getByRole('button', { name: 'store 열기' }).click();
  await page.getByRole('button', { name: 'orders', exact: true }).click();
  await page.getByRole('button', { name: filePath }).click();
  await expect(page.getByText('파일 앞부분만 표시됩니다.')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /내용 복사|버전 비교/ }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'index.ts', exact: true }).click();
  await expect(page.getByText(/바이너리 파일/)).toBeVisible();
  await expect(page.locator('pre')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /내용 복사|버전 비교/ }),
  ).toHaveCount(0);
});

test('버전 조회 오류와 비교할 수 없는 저장본을 변경 없음으로 표시하지 않는다', async ({
  page,
}) => {
  await setup(page);
  await page.route(
    endpoint + '/*/versions',
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 1 },
  );
  await page.route(
    endpoint + '/*/file-at-version?*',
    readOnly({ ...file, found: true, truncated: true }),
  );
  await page.goto('/repository');
  await page.getByRole('button', { name: 'store 열기' }).click();
  await page.getByRole('button', { name: 'index.ts', exact: true }).click();
  await page.getByRole('button', { name: '버전 비교' }).click();
  await expect(page.getByRole('alert')).toContainText('버전 목록');
  await expect(page.getByText('저장된 버전이 없습니다')).toHaveCount(0);
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByText(/비교할 수 없습니다/)).toBeVisible();
  await expect(page.getByText('변경 없음')).toHaveCount(0);
  await page.getByRole('button', { name: '현재 내용' }).click();
  await expect(page.locator('pre code')).toContainText('const total = 42;');
});
