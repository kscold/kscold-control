import { expect, test, type Locator, type Page } from '@playwright/test';
import { preview, readOnly } from '../support/control-preview';

const snapshotPath = '/api/docker/topology/snapshot';
const layoutPath = '/api/docker/topology/layout/nodes';
const graph = {
  nodes: [
    {
      id: 'internet',
      type: 'internet',
      position: { x: 220, y: 20 },
      data: { label: 'Internet' },
      draggable: false,
    },
    {
      id: 'host',
      type: 'host',
      position: { x: 200, y: 280 },
      data: { label: 'Example (Host)', subtitle: '테스트' },
      draggable: true,
    },
  ],
  edges: [{ id: 'to-host', source: 'internet', target: 'host' }],
  summary: {
    generatedAt: Date.now(),
    containerCount: 0,
    siteCount: 0,
    serviceNodeCount: 0,
  },
};

const refresh = (page: Page) =>
  page.getByRole('button', { name: '토폴로지 새로고침' });
const reset = (page: Page) => page.getByRole('button', { name: '자동 정렬' });
const position = (node: Locator) =>
  node.evaluate((el) => getComputedStyle(el).transform);

async function openGraph(page: Page, editable = false) {
  await page.setViewportSize({ width: 1200, height: 840 });
  await preview(
    page,
    editable ? ['docker:read', 'docker:update'] : ['docker:read'],
  );
  await page.route(snapshotPath, readOnly(graph));
  await page.goto('/topology');
  await expect(page.getByText('Infrastructure Topology')).toBeVisible();
  const node = page.getByTestId('rf__node-host');
  await expect(node).toBeInViewport({ ratio: 1 });
  return node;
}

async function drag(page: Page, node: Locator) {
  await node.hover();
  const box = await node.boundingBox();
  if (!box) throw new Error('이동할 노드가 없습니다.');
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 48,
    box.y + box.height / 2 + 30,
    { steps: 12 },
  );
  await page.mouse.up();
}

test('조회 전용이면 개별 이동 표시가 있어도 배치를 바꾸거나 저장하지 않는다', async ({
  page,
}) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === layoutPath)
      writes.push(request.method());
  });
  const node = await openGraph(page);
  const before = await position(node);
  await expect(reset(page)).toHaveCount(0);
  await drag(page, node);
  await node.click();
  await node.press('ArrowRight');
  await node.press('Backspace');
  await expect(node).toBeVisible();
  expect(await position(node)).toBe(before);
  expect(writes).toEqual([]);
});

test('저장 중 재배치를 막고 거부되면 원래 좌표를 복원한 뒤 키보드 이동도 저장한다', async ({
  page,
}) => {
  const node = await openGraph(page, true);
  const before = await position(node);
  const writes: unknown[] = [];
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(layoutPath, async (route) => {
    if (route.request().method() !== 'PATCH')
      return route.fulfill({ status: 405 });
    writes.push(route.request().postDataJSON());
    if (writes.length === 1) {
      await gate;
      return route.fulfill({ status: 403, json: { message: '변경 불가' } });
    }
    return route.fulfill({ status: 204 });
  });
  await drag(page, node);
  try {
    await expect(page.getByText('배치 저장 중')).toBeVisible();
    expect(await position(node)).not.toBe(before);
    await expect(refresh(page)).toBeDisabled();
    await expect(reset(page)).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.getByRole('alert')).toContainText(
    '이전 위치로 되돌렸습니다. 변경 불가',
  );
  await expect.poll(() => position(node)).toBe(before);
  await node.click();
  await node.press('ArrowRight');
  await expect.poll(() => writes.length).toBe(2);
  await expect(refresh(page)).toBeEnabled();
  expect(writes[1]).toEqual({
    positions: [{ nodeId: 'host', x: expect.any(Number), y: 280 }],
  });
  expect(await position(node)).not.toBe(before);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('갱신 실패 시 기존 배치를 읽기 전용으로 유지하고 재시도하면 새 좌표를 반영한다', async ({
  page,
}) => {
  const node = await openGraph(page, true);
  const before = await position(node);
  await page.route(
    snapshotPath,
    (route) => route.fulfill({ status: 503, json: { message: '일시 중단' } }),
    { times: 1 },
  );
  await refresh(page).click();
  await expect(page.getByRole('alert')).toContainText(
    '갱신 실패. 이전 구조도입니다.',
  );
  await expect(reset(page)).toHaveCount(0);
  expect(await position(node)).toBe(before);
  await page.route(
    snapshotPath,
    readOnly({
      ...graph,
      nodes: [
        graph.nodes[0],
        { ...graph.nodes[1], position: { x: 240, y: 310 } },
      ],
    }),
  );
  await refresh(page).click();
  await expect(reset(page)).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => position(node)).not.toBe(before);
  await page.route(snapshotPath, readOnly({ ...graph, nodes: [], edges: [] }));
  await refresh(page).click();
  await expect(page.getByText('조회된 노드가 없습니다.')).toBeVisible();
  await expect(node).toHaveCount(0);
});

test('자동 정렬을 취소하면 저장된 배치를 유지한다', async ({ page }) => {
  const node = await openGraph(page, true);
  const writes: string[] = [];
  await page.route(layoutPath, (route) => {
    writes.push(route.request().method());
    return route.fulfill({ json: { removed: 1 } });
  });
  const before = await position(node);
  await reset(page).click();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByText(/옮겨 둔 노드 배치를/)).toHaveCount(0);
  expect(await position(node)).toBe(before);
  expect(writes).toEqual([]);
});
