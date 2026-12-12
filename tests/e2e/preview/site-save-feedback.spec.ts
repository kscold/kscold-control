import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
} from '../support/control-preview';

const path = '/api/nginx/sites';
const site = {
  name: 'demo',
  domain: 'demo.example.com',
  upstream: 'https://service.example.com',
  enabled: true,
  ssl: false,
  sslCert: '',
  sslKey: '',
  websocket: false,
};
const passed = { success: true, output: 'ok' };

async function openList(page: Page, response: unknown, status = 200) {
  await page.setViewportSize({ width: 320, height: 650 });
  await preview(page, ['system:read', 'system:write']);
  const writes: string[] = [];
  await page.route('/api/nginx/upstreams', readOnly([]));
  await page.route(/\/api\/nginx\/sites(?:\/.*)?$/, (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: [site] });
    writes.push(request.method() + ' ' + new URL(request.url()).pathname);
    return route.fulfill({ status, json: response });
  });
  await page.goto('/nginx');
  await expect(page.getByText(site.domain, { exact: true })).toBeVisible();
  return writes;
}

for (const { result, label } of [
  {
    result: { testResult: passed, reloadSucceeded: false },
    label: '리로드 실패',
  },
  {
    result: {
      testResult: { success: false, output: 'invalid directive' },
      reloadSucceeded: null,
    },
    label: '설정 검사 실패',
  },
  { result: { testResult: passed }, label: '리로드 결과 미확인' },
  {
    result: { testResult: passed, reloadSucceeded: true },
    label: '리로드 요청 성공',
  },
]) {
  test(`사이트 수정 후 ${label} 표시`, async ({ page }) => {
    const writes = await openList(page, { ...site, ...result });
    await page.getByRole('button', { name: '수정', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const message = page.getByRole('alertdialog');
    await expect(message).toContainText(label);
    if (result.testResult.success === false) {
      await expect(message).toContainText('invalid directive');
      await expect(message).not.toContainText('리로드 실패');
    }
    await expectNoOverflow(page);
    expect(writes).toEqual(['PUT ' + path + '/demo']);
  });
}

for (const action of ['비활성화', '삭제']) {
  test(`${action} 후 리로드 실패를 알리고 변경 요청을 반복하지 않는다`, async ({
    page,
  }) => {
    const writes = await openList(page, {
      enabled: false,
      success: true,
      testResult: passed,
      reloadSucceeded: false,
    });
    await page.getByRole('button', { name: action, exact: true }).click();
    const alert = page.getByRole('alertdialog');
    if (action === '삭제')
      await alert.getByRole('button', { name: '확인' }).click();
    await expect(alert).toContainText('리로드 실패');
    expect(writes).toEqual([
      action === '삭제'
        ? 'DELETE ' + path + '/demo'
        : 'POST ' + path + '/demo/toggle',
    ]);
  });
}

test('비활성화 요청 거절을 알려주고 작업을 다시 보내지 않는다', async ({
  page,
}) => {
  const writes = await openList(
    page,
    { message: '변경 요청이 거부되었습니다.' },
    403,
  );
  await page.getByRole('button', { name: '비활성화', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText(
    '변경 요청이 거부되었습니다.',
  );
  expect(writes).toEqual(['POST ' + path + '/demo/toggle']);
});
