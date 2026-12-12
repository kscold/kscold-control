import { expect, test, type Locator, type Page } from '@playwright/test';
import { preview, readOnly, sizes } from '../support/control-preview';

const labels = [
  'orders',
  'reports',
  'billing',
  'media',
  'web',
  'catalog',
  'support',
  'analytics',
  'worker',
  'testing',
  'export',
  'demo',
];
const nodes = labels.map((label, index) => ({
  id: label,
  type: 'container',
  draggable: true,
  position: { x: index * 360, y: (index % 2) * 400 },
  data: {
    label,
    image: 'example.com/' + label + ':v2',
    status: index === 0 ? 'restarting' : index === 1 ? 'unknown' : 'running',
    domains: [label + '.example.com'],
    ports: {},
    processes: { pm2: [], services: [] },
    meta: {
      label: index === 0 ? '주문' : '서비스 ' + index,
      type: 'app',
      stacks: [],
      knownServices: [],
      color: 'border-emerald-500',
      shadowColor: '',
      headerBg: 'bg-emerald-950',
    },
  },
}));
const graph = {
  nodes: [
    ...nodes,
    {
      id: 'hidden',
      type: 'service',
      position: { x: 0, y: 0 },
      data: { label: '보조 서비스' },
    },
  ],
  edges: [],
  summary: {
    generatedAt: Date.now(),
    containerCount: nodes.length,
    siteCount: 0,
    serviceNodeCount: 1,
  },
};

const first = (page: Page) => page.getByTestId('rf__node-orders');
const last = (page: Page) => page.getByTestId('rf__node-demo');
async function load(page: Page) {
  await preview(page, ['docker:read']);
  await page.route('/api/docker/topology/snapshot', readOnly(graph));
  await page.goto('/topology');
  await expect(first(page)).toBeVisible();
}
async function centered(page: Page, node: Locator) {
  await expect
    .poll(async () => {
      const area = await page.locator('.react-flow').boundingBox();
      const box = await node.boundingBox();
      return (
        !!area &&
        !!box &&
        box.width > 190 &&
        box.x >= area.x &&
        box.y >= area.y &&
        box.x + box.width <= area.x + area.width &&
        box.y + box.height <= area.y + area.height &&
        Math.abs(box.x + box.width / 2 - area.x - area.width / 2) < 1 &&
        Math.abs(box.y + box.height / 2 - area.y - area.height / 2) < 1
      );
    })
    .toBe(true);
}

async function overview(page: Page) {
  const toolbar = page.getByRole('group', { name: '구조도 보기' });
  await expect
    .poll(async () => {
      const area = await toolbar.boundingBox();
      const a = await first(page).boundingBox();
      const b = await last(page).boundingBox();
      return (
        !!area &&
        !!a &&
        !!b &&
        a.x >= area.x - 1 &&
        b.x + b.width <= area.x + area.width + 1 &&
        b.y + b.height <= area.y &&
        a.y >= 0
      );
    })
    .toBe(true);
}

for (const size of sizes) {
  test(
    '가려진 노드 없이 전체 보기, 검색과 확대: ' + size.width,
    async ({ page }) => {
      await page.setViewportSize(size);
      await load(page);
      await overview(page);
      const search = page.getByRole('button', { name: '노드 찾기' });
      await search.click();
      const sheet = page.getByRole('dialog', { name: '노드 찾기' });
      const input = sheet.getByRole('searchbox');
      await expect(sheet.getByText('보조 서비스')).toHaveCount(0);
      await input.fill('없는이름');
      await expect(sheet.getByText('검색 결과가 없습니다.')).toBeVisible();
      await input.fill('주문 V2');
      await expect(sheet.getByRole('listitem')).toHaveCount(1);
      await expect(sheet.getByText('재시작 중')).toBeVisible();
      await sheet.getByRole('button', { name: /orders/ }).click();
      await expect(sheet).toHaveCount(0);
      await centered(page, first(page));
      await expect(first(page)).toContainText('재시작 중');
      await expect(page.getByTestId('rf__node-reports')).toContainText(
        '확인 불가',
      );
      await page.getByRole('button', { name: '전체 맞춤' }).click();
      await overview(page);
      await last(page).click();
      await centered(page, last(page));
      await page.getByRole('button', { name: '전체 맞춤' }).click();
      await overview(page);
      const excess = await page
        .locator('main, [aria-label="구조도 보기"]')
        .evaluateAll((els) => els.map((el) => el.scrollWidth - el.clientWidth));
      expect(Math.max(...excess)).toBeLessThanOrEqual(1);
    },
  );
}
test('화면 폭이 달라져도 전체 보기와 검색 초점을 유지한다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[3]);
  await load(page);
  await overview(page);
  await page.setViewportSize(sizes[0]);
  await overview(page);
  const trigger = page.getByRole('button', { name: '노드 찾기' });
  await trigger.click();
  const input = page.getByRole('searchbox');
  await input.fill('demo.example.com');
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(input).toHaveValue('demo.example.com');
  await input.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await centered(page, last(page));
  await page.setViewportSize(sizes[2]);
  await centered(page, last(page));
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('수동 배율과 미니맵을 각각 바꾸고 원래 전체 보기로 돌아간다', async ({
  page,
}) => {
  await page.setViewportSize(sizes[3]);
  await load(page);
  await overview(page);
  const map = page.getByRole('button', { name: '미니맵' });
  await expect(map).toHaveAttribute('aria-pressed', 'false');
  await map.click();
  await expect(page.locator('.react-flow__minimap')).toBeVisible();
  await map.click();
  await expect(page.locator('.react-flow__minimap')).toHaveCount(0);
  const width = async () => (await first(page).boundingBox())?.width ?? 0;
  const initial = await width();
  await page.getByRole('button', { name: '확대', exact: true }).click();
  await expect.poll(width).toBeGreaterThan(initial);
  const updated = await width();
  await page.getByRole('button', { name: '축소', exact: true }).click();
  await expect.poll(width).toBeLessThan(updated);
  await page.getByRole('button', { name: '전체 맞춤' }).click();
  await overview(page);
});
