import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const largeName = 'catalog' + 'backup'.repeat(14);
const GiB = 1024 ** 3;
const overview = {
  measuredAt: '2026-10-13T12:00:00.000Z',
  host: { totalBytes: 80 * GiB, freeBytes: 17 * GiB, usedBytes: 63 * GiB },
  externalVolumes: [
    {
      name: 'Backup',
      mountPath: '/Volumes/Backup',
      fileSystem: 'apfs',
      readOnly: false,
      totalBytes: 114 * GiB,
      usedBytes: 24 * GiB,
      freeBytes: 90 * GiB,
    },
  ],
  dockerVm: {
    path: '/example/vm',
    allocatedBytes: 35 * GiB,
    usedBytes: 22 * GiB,
    reclaimableBytes: 13 * GiB,
    heldDeletedBytes: null,
    heldDeletedFiles: 0,
  },
  docker: {
    containers: [
      {
        name: largeName,
        image: 'sample:latest',
        state: 'running',
        writableBytes: 5 * GiB,
        oversized: true,
      },
    ],
    unusedImages: [
      {
        id: 'img1',
        reference: 'example.com/' + largeName,
        sizeBytes: GiB,
        uniqueBytes: GiB / 2,
      },
    ],
    unreferencedVolumes: [
      { name: 'tmp-data', project: largeName, sizeBytes: 20 * GiB },
    ],
    buildCacheBytes: 0,
  },
  folders: [
    {
      key: 'a',
      label: '문서',
      description: largeName,
      path: '/example/docs',
      sizeBytes: null,
    },
    {
      key: 'b',
      label: '모듈',
      description: '의존성',
      path: '/example/modules',
      sizeBytes: 10,
    },
  ],
  warnings: ['파일 수집 실패: ' + largeName],
};

async function load(page: Page, manage = false) {
  await preview(
    page,
    manage ? ['system:read', 'system:write', 'docker:read'] : ['system:read'],
  );
  const changes: string[] = [];
  page.on('request', (request) => {
    if (
      request.url().includes('/api/maintenance/') &&
      request.method() !== 'GET'
    )
      changes.push(request.method());
  });
  await page.route('**/api/maintenance/storage*', readOnly(overview));
  await page.route(
    '/api/maintenance/automations',
    readOnly({
      generatedAt: overview.measuredAt,
      jobs: [],
      trimRuns: [],
      warnings: [],
    }),
  );
  await page.route(
    '**/api/maintenance/worktree-cleanup/**',
    readOnly({ timeZone: 'Asia/Seoul', items: [] }),
  );
  await page.goto('/maintenance?view=overview');
  await expect(page.getByText('17.0 GiB 남음')).toBeVisible();
  return changes;
}

for (const size of sizes) {
  test(`저장공간 ${size.width}px: 목록 검색과 탭 전환 중에 화면을 벗어나지 않는다`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const changes = await load(page);
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    for (const tab of await tabs.all()) {
      await expect(tab).toBeInViewport({ ratio: 1 });
      expect((await tab.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole('button', { name: '공간 반환' })).toHaveCount(
      0,
    );
    const list = page.getByRole('region', { name: '항목별 사용량' });
    const rows = list.getByRole('listitem');
    for (const filter of await list.getByRole('combobox').all()) {
      expect((await filter.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await expect(rows.first()).toContainText('tmp-data');
    await expect(rows.last()).toContainText('미측정');
    await expectNoOverflow(page);
    await list
      .getByRole('combobox', { name: '사용량 정렬' })
      .selectOption('small');
    await expect(rows.first()).toContainText('10 B');
    await expect(rows.last()).toContainText('미측정');
    const search = list.getByRole('searchbox');
    await search.fill('CATALOG');
    await expect(rows).toHaveCount(4);
    await list
      .getByRole('combobox', { name: '사용량 종류' })
      .selectOption('image');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('512 MiB');
    await expectNoOverflow(page);
    await search.fill('no-match');
    await list.getByRole('button', { name: '조건 초기화' }).click();
    await expect(search).toBeFocused();
    await expect(rows).toHaveCount(5);

    const storage = page.getByRole('tab', { name: '저장공간 현황' });
    const automations = page.getByRole('tab', { name: '자동 작업' });
    const worktrees = page.getByRole('tab', { name: '작업 폴더 정리' });
    await storage.press('ArrowLeft');
    await expect(worktrees).toBeFocused();
    await expect(storage).toHaveAttribute('aria-selected', 'true');
    await worktrees.press('Home');
    await storage.press('ArrowRight');
    await expect(automations).toBeFocused();
    await automations.press('Enter');
    await expect(
      page.getByRole('tabpanel', { name: '자동 작업' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/view=overview&tab=automations$/);
    await worktrees.click();
    await expect(
      page.getByRole('tabpanel', { name: '작업 폴더 정리' }),
    ).toBeVisible();
    await page.goBack();
    await expect(automations).toHaveAttribute('aria-selected', 'true');
    await page.goBack();
    await expect(page).toHaveURL(/maintenance\?view=overview$/);
    await expect(search).toBeVisible();
    expect(changes).toEqual([]);
  });
}

test('재측정 실패 후 이전 수치를 알리고 복구한 뒤 반환을 취소할 수 있다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[0]);
  const changes = await load(page, true);
  const trim = page.getByRole('button', { name: '공간 반환' });
  const refresh = page.getByRole('button', { name: '다시 재기' });
  await page.route(
    '**/api/maintenance/storage?refresh=true',
    (route) => route.fulfill({ status: 503, json: { message: '측정 중단' } }),
    { times: 1 },
  );
  await refresh.click();
  await expect(page.getByRole('alert')).toContainText('이전 측정값');
  await expect(trim).toBeDisabled();
  await refresh.click();
  await expect(trim).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await trim.click();
  await expect(page.getByRole('alertdialog')).toContainText('13.0 GiB');
  await expectNoOverflow(page);
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(changes).toEqual([]);
});
