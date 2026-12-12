import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const longName = 'archive' + '-catalog'.repeat(7);
const runs = Array.from({ length: 21 }, (_, index) => {
  const target = index % 3;
  const failed = target === 0 && index % 2 === 0;
  return {
    id: 'run-' + index,
    targetId: 'target-' + target,
    targetName: [longName, 'orders', 'billing'][target],
    status: failed ? 'failed' : 'success',
    trigger: target === 0 ? 'manual' : 'schedule',
    actorEmail: target === 0 ? 'example-'.repeat(7) + 'user@example.com' : null,
    startedAt: '2026-10-05T18:30:00.000Z',
    finishedAt: '2026-10-05T18:30:12.000Z',
    message: failed ? '저장소 응답 지연: ' + longName : '백업 완료',
    archiveSizeBytes: failed ? null : 3123204,
    archivePath: null,
    pruned: [],
  };
});
const targets = [longName, 'orders', 'billing'].map((name, index) => ({
  id: 'target-' + index,
  name,
  description: ['장기 보관', '주문 내역', '정산 내역'][index],
  engine: 'mongodb',
  connectionSummary: 'mongodb://db.example.com/' + name,
  dumpImage: 'mongo:7',
  networkContainer: null,
  enabled: index !== 2,
  retentionDays: 14,
  scheduleTime: '03:30',
  nextRunAt: index !== 2 ? '2026-10-06T18:30:00.000Z' : null,
  lastRun: runs[index],
  running: false,
  archives: [
    {
      name: 'sample',
      path: '/example/' + name + '/sample',
      sizeBytes: 12030,
      takenAt: '2026-10-04T18:30:00Z',
    },
  ],
}));

async function load(page: Page, canManage = false) {
  const mutations: string[] = [];
  await preview(
    page,
    canManage ? ['backup:read', 'backup:manage'] : ['backup:read'],
  );
  await page.route(
    '/api/backups/targets',
    readOnly({ timeZone: 'Asia/Seoul', items: targets }),
  );
  await page.route('**/api/backups/runs?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const target = params.get('targetId');
    return readOnly({
      items: runs
        .filter((r) => !target || r.targetId === target)
        .slice(0, Number(params.get('limit'))),
    })(route);
  });
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().includes('/api/backups/'))
      mutations.push(request.method());
  });
  await page.goto('/backups');
  await expect(page.getByRole('heading', { name: longName })).toBeVisible();
  return mutations;
}

for (const size of sizes) {
  test(`백업 ${size.width}px: 실패한 대상에서 실행 이력으로 이동하고 검색 위치로 되돌아온다`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const changes = await load(page);
    await expectNoOverflow(page);
    await expect(
      page.getByRole('button', { name: /지금 실행|대상 추가|수정|삭제/ }),
    ).toHaveCount(0);
    const search = page.getByRole('searchbox', { name: '백업 대상 검색' });
    await search.fill('CATALOG');
    await page
      .getByRole('combobox', { name: '대상 상태' })
      .selectOption('failed');
    await expect(page.getByRole('article')).toHaveCount(1);
    const target = page.getByRole('article', { name: longName });
    await expect(
      target.getByText('최근 실패', { exact: true }),
    ).toBeInViewport();
    await target.getByRole('button', { name: /보관 중인 백업/ }).click();
    await expect(
      target.getByText(targets[0].archives[0].path, { exact: true }),
    ).toBeVisible();
    await expectNoOverflow(page);

    const jump = target.getByRole('button', { name: /이력 보기/ });
    await jump.click();
    const history = page.getByRole('region', { name: '실행 이력' });
    const results = history.getByRole('listitem');
    await expect(history).toBeFocused();
    await expect(history.getByRole('combobox', { name: '대상' })).toHaveValue(
      'target-0',
    );
    await expect(results).toHaveCount(7);
    await expect(results.first()).toBeInViewport();
    await expect(results.first()).toContainText('03:30');
    await expect(results.first()).toContainText('저장소 응답 지연');
    await history
      .getByRole('combobox', { name: '결과' })
      .selectOption('failed');
    await expect(results).toHaveCount(4);
    const larger = page.waitForRequest(
      (request) => new URL(request.url()).searchParams.get('limit') === '100',
    );
    await history
      .getByRole('combobox', { name: '조회 범위' })
      .selectOption('100');
    const params = new URL((await larger).url()).searchParams;
    expect(params.get('targetId')).toBe('target-0');
    await expect(results).toHaveCount(4);
    await expectNoOverflow(page);
    await history.getByRole('button', { name: '대상 목록' }).click();
    await expect(jump).toBeFocused();
    await expect(jump).toBeInViewport();
    await expect(search).toHaveValue('CATALOG');
    await expect(
      target.getByRole('button', { name: /보관 중인 백업/ }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(changes).toEqual([]);
  });
}

test('이전 이력을 새 대상 아래에 보여주지 않고 조회를 다시 시도한다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[0]);
  const changes = await load(page);
  const history = page.getByRole('region', { name: '실행 이력' });
  await page.getByRole('button', { name: '전체 이력' }).click();
  await expect(history.getByRole('listitem')).toHaveCount(21);
  await page.route(
    '**/api/backups/runs?*',
    (route) =>
      route.fulfill({ status: 503, json: { message: '이력 조회 중단' } }),
    { times: 1 },
  );
  await history
    .getByRole('combobox', { name: '대상' })
    .selectOption('target-1');
  await expect(history.getByRole('alert')).toContainText('이력 조회 중단');
  await expect(history.getByRole('listitem')).toHaveCount(0);
  await expect(history.getByText('아직 실행 기록이 없습니다.')).toHaveCount(0);
  await history.getByRole('button', { name: '이력 다시 시도' }).click();
  await expect(history.getByRole('listitem')).toHaveCount(7);
  await expect(history.getByRole('listitem').first()).toContainText('orders');
  expect(changes).toEqual([]);
});

test('작은 화면에서 관리 작업을 취소해도 서버로 변경 요청을 보내지 않는다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[0]);
  const changes = await load(page, true);
  const target = page.getByRole('article', { name: longName });
  for (const button of await target.getByRole('button').all()) {
    const box = await button.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await expectNoOverflow(page);
  await target.getByRole('button', { name: '수정' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: '취소' }).click();
  await target.getByRole('button', { name: longName + ' 삭제' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('백업 대상 삭제');
  await expectNoOverflow(page);
  await page.getByRole('button', { name: '취소' }).click();
  await expect(target).toBeVisible();
  expect(changes).toEqual([]);
});
