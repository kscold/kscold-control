import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const ts = (minutes: number) =>
  new Date(Date.UTC(2026, 8, 10) - minutes * 60_000).toISOString();
const treeLong = 'payments-ledger-reconciliation-and-delayed-exports-review';
const treeName = treeLong;
const wRun = {
  id: 'r1',
  targetId: 't1',
  targetName: treeName,
  trigger: 'manual',
  status: 'success',
  message: '작업 폴더 1개를 정리했습니다. 2개는 남겼습니다.',
  removed: [
    {
      name: 'search',
      branch: 'feature/search',
      headSha: 'ae12c08d561',
      repositoryPath: '/example/store',
      sizeBytes: 2 * 1024 ** 3,
      backupPath: '/example/backups/' + treeLong + '/search/previous-version',
    },
  ],
  kept: [
    { name: 'live', reasons: ['active-process'] },
    {
      name: 'work-in-progress',
      reasons: ['uncommitted-changes', 'unpushed-commits'],
    },
  ],
  freedBytes: 2 * 1024 ** 3,
  diskReclaimedBytes: 1024 ** 3,
  actorEmail: 'qa@example.com',
  startedAt: ts(480),
  finishedAt: ts(478),
};
const wOverview = {
  timeZone: 'Asia/Seoul',
  items: [treeName, 'catalog-site', 'inventory-ui'].map((name, i) => ({
    id: 't' + (i + 1),
    name,
    rootPath: '/example/projects/' + name + '/.worktrees',
    description: ['결제 내역', '상품 검색', '재고 현황'][i],
    keepRecent: 3,
    protectUnmerged: true,
    baseRefs: ['origin/main', 'origin/dev'],
    scheduleTime: '04:30',
    enabled: i !== 1,
    createdAt: ts(5000),
    updatedAt: ts(3600),
    running: false,
    nextRunAt: i === 1 ? null : ts(-460 + i * 30),
    lastRun: i === 0 ? wRun : null,
  })),
};
const wPreview = {
  staleRepositories: ['/example/data/' + treeLong + '/catalog'],
  items: ['live', treeLong, 'updates', 'backup-old', 'held', 'missing'].map(
    (name, i) => ({
      name,
      path: '/example/worktrees/' + name,
      branch: i === 5 ? null : 'feature/' + name,
      lastActivityAt: i === 5 ? null : ts(430 * i),
      sizeBytes: i === 5 ? 0 : Math.floor((5 - i) * 0.7 * 1024 ** 3),
      action: i === 2 || i === 3 ? 'remove' : 'keep',
      reasons: [
        ['active-process', 'recent'],
        ['recent', 'unpushed-commits'],
        [],
        [],
        ['uncommitted-changes', 'not-merged'],
        ['inspection-failed'],
      ][i],
      detail: i === 5 ? '작업 폴더의 상태를 확인할 수 없습니다.' : undefined,
    }),
  ),
};
const wRuns = [
  wRun,
  {
    ...wRun,
    id: 'r2',
    trigger: 'schedule',
    actorEmail: null,
    status: 'failed',
    message: '저장소 상태 조회 실패',
    removed: [],
    kept: [],
    diskReclaimedBytes: null,
    freedBytes: 0,
    startedAt: ts(2460),
    finishedAt: ts(2458),
  },
];
const path = '/api/maintenance/worktree-cleanup';

async function load(page: Page, write = false) {
  const changes: string[] = [];
  await preview(
    page,
    write ? ['system:read', 'system:write'] : ['system:read'],
  );
  page.on('request', (request) => {
    if (request.url().includes(path) && request.method() !== 'GET')
      changes.push(request.method());
  });
  await page.route(path + '/targets', readOnly(wOverview));
  await page.route(path + '/targets/*/preview', readOnly(wPreview));
  await page.route('**' + path + '/runs?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('targetId');
    return readOnly({
      items: wRuns.filter((run) => !id || run.targetId === id),
    })(route);
  });
  await page.goto('/maintenance?tab=worktrees');
  const first = page.getByRole('article', { name: treeName, exact: true });
  await expect(first).toBeVisible();
  return { changes, first };
}

for (const size of sizes) {
  test(`작업 폴더 ${size.width}px: 미리보기와 보존 이유, 정리 취소, 백업 경로 확인`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const { changes, first } = await load(page, true);
    const before = first.getByRole('button', { name: '미리보기' });
    const run = first.getByRole('button', { name: '지금 정리' });
    const positions = [];
    for (const button of await first.getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      positions.push(box?.y);
    }
    expect(new Set(positions).size).toBe(1);
    await before.click();
    const results = first.getByRole('region', { name: '폴더 판단 결과' });
    const rows = results.getByRole('listitem');
    await expect(rows).toHaveCount(6);
    await expect(results).toContainText('원격 상태');
    await expect(
      results.getByRole('listitem', { name: 'missing' }),
    ).toContainText('미측정');
    await expectNoOverflow(page);
    const width = await results.evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    );
    expect(width).toBe(0);
    await results
      .getByRole('combobox', { name: '폴더 판단' })
      .selectOption('keep');
    await expect(rows).toHaveCount(4);
    await results.getByRole('searchbox').fill('미병합');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('held');
    await run.click();
    const confirmation = page.getByRole('alertdialog');
    await expect(confirmation).toContainText('전체 미리보기 기준 2개');
    await expect(confirmation).toContainText('원격 상태');
    await expectNoOverflow(page);
    await confirmation.getByRole('button', { name: '취소' }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(run).toBeFocused();
    await results.getByRole('searchbox').fill('no-match');
    await results.getByRole('button', { name: '조건 초기화' }).click();
    await expect(rows).toHaveCount(6);
    await results
      .getByRole('combobox', { name: '폴더 판단' })
      .selectOption('remove');
    await results
      .getByRole('combobox', { name: '폴더 정렬' })
      .selectOption('name');
    await expect(rows.first()).toContainText('backup-old');
    await expect(rows).toHaveCount(2);
    await first.getByRole('button', { name: '미리보기 닫기' }).click();
    await expect(before).toBeFocused();
    await expect(before).toBeInViewport();
    const history = page.getByRole('region', { name: '실행 이력' });
    await history.getByText('지운 폴더와 백업 위치').click();
    await expect(history.getByText(/previous-version/)).toBeVisible();
    await history.getByText('남긴 폴더 2개').click();
    await expect(history.getByText('푸시 안 한 커밋')).toBeVisible();
    await expectNoOverflow(page);
    const filter = history.getByRole('combobox', { name: '이력 대상' });
    await filter.selectOption('t2');
    await expect(
      history.getByText('조회된 실행 기록이 없습니다.'),
    ).toBeVisible();
    await expect(history.getByRole('listitem')).toHaveCount(0);
    await filter.selectOption('t1');
    await expect(history.getByText('저장소 상태 조회 실패')).toBeVisible();
    await expectNoOverflow(page);
    expect(changes).toEqual([]);
  });
}

test('첫 대상의 미리보기가 늦어도 다른 대상의 결과와 호출 상태를 구분한다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[0]);
  const { changes, first } = await load(page);
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(path + '/targets/t1/preview', async (route) => {
    await delayed;
    await readOnly(wPreview)(route);
  });
  const second = page.getByRole('article', { name: 'catalog-site' });
  await page.route(
    path + '/targets/t2/preview',
    readOnly({ staleRepositories: [], items: [] }),
  );
  try {
    await first.getByRole('button', { name: '미리보기' }).click();
    await second.getByRole('button', { name: '미리보기' }).click();
    await expect(
      second.getByText('조회된 작업 폴더가 없습니다.'),
    ).toBeVisible();
    await expect(
      first.getByRole('button', { name: '조회 취소' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '지금 정리' })).toHaveCount(
      0,
    );
    await expect(first.getByRole('button', { name: '수정' })).toHaveCount(0);
  } finally {
    release();
  }
  await expect(first.getByRole('listitem', { name: 'missing' })).toBeVisible();
  await expect(
    second.getByText('조회된 작업 폴더가 없습니다.'),
  ).toBeInViewport();
  await expect(second.getByText('조회된 작업 폴더가 없습니다.')).toBeVisible();
  expect(changes).toEqual([]);
});

test('작은 화면에서 수정과 삭제를 취소하고, 이력 실패에서 예전 대상의 이력을 표시하지 않는다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[0]);
  const { changes, first } = await load(page, true);
  await first.getByRole('button', { name: '수정' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expectNoOverflow(page);
  await dialog.getByRole('button', { name: '취소' }).click();
  await first.getByRole('button', { name: treeName + ' 삭제' }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation).toContainText('작업 폴더와 백업은 그대로');
  await expectNoOverflow(page);
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  const history = page.getByRole('region', { name: '실행 이력' });
  await page.route(
    '**' + path + '/runs?*',
    (route) =>
      route.fulfill({ status: 503, json: { message: '기록 조회 오류' } }),
    { times: 1 },
  );
  await history.getByRole('combobox').selectOption('t2');
  await expect(history.getByRole('alert')).toContainText('기록 조회 오류');
  await expect(history.getByRole('listitem')).toHaveCount(0);
  await expect(first).toBeVisible();
  await history.getByRole('button', { name: '이력 다시 시도' }).click();
  await expect(history.getByText('조회된 실행 기록이 없습니다.')).toBeVisible();
  expect(changes).toEqual([]);
});
