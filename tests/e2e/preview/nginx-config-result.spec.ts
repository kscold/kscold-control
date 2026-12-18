import { expect, test, type Page } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
} from '../support/control-preview';

const testPath = '/api/nginx/test';
const reloadPath = '/api/nginx/reload';

async function setup(page: Page, canWrite = false) {
  await preview(
    page,
    canWrite ? ['system:read', 'system:write'] : ['system:read'],
  );
  await page.route('/api/nginx/sites', readOnly([]));
  await page.route('/api/nginx/certs', readOnly([]));
  await page.route(
    '/api/nginx/certs/renewal-status',
    readOnly({ success: null, message: '', lastRunAt: null }),
  );
  const commands: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().includes('/api/nginx/'))
      commands.push(request.method() + ' ' + new URL(request.url()).pathname);
  });
  await page.goto('/nginx');
  return commands;
}

for (const width of [320, 1440]) {
  test(`설정 테스트 중에는 이전 성공을 지우고 조회 실패와 검사 실패를 구분한다 (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 720 });
    const calls = await setup(page);
    const button = page.getByRole('button', { name: '테스트', exact: true });
    await page.route(testPath, (r) =>
      r.fulfill({ json: { success: true, output: 'valid' } }),
    );
    await button.click();
    const success = page.getByText('nginx -t 성공');
    await expect(success).toBeVisible();
    let release: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(testPath, async (r) => {
      await pending;
      await r.fulfill({ status: 503, json: {} });
    });
    await button.click();
    await expect(button).toBeDisabled({ timeout: 2500 });
    await expect(success).toHaveCount(0);
    if (!release) throw new Error('대기 중인 요청이 없습니다.');
    release();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(
      '설정 테스트 결과를 확인하지 못했습니다.',
    );
    await page.route(testPath, (r) =>
      r.fulfill({ json: { success: 'false', output: 'unexpected' } }),
    );
    await button.click();
    await expect(button).toBeEnabled();
    await expect(success).toHaveCount(0);
    await expect(alert).toContainText(
      '설정 테스트 결과를 확인하지 못했습니다.',
    );
    const output = 'invalid-' + 'x'.repeat(112);
    await page.route(testPath, (r) =>
      r.fulfill({ json: { success: false, output } }),
    );
    await button.click();
    await expect(alert).toContainText('nginx -t 실패');
    await expect(alert).toContainText(output);
    await expectNoOverflow(page);
    await page.getByRole('button', { name: '테스트 결과 닫기' }).click();
    await expect(alert).toHaveCount(0);
    expect(calls).toEqual(Array(4).fill('POST ' + testPath));
  });
}

test('리로드 요청의 응답 오류, 명령 실패, 성공을 구분하고 자동 재시도하지 않는다', async ({
  page,
}) => {
  const commands = await setup(page, true);
  const reload = page.getByRole('button', { name: '리로드', exact: true });
  const dialog = page.getByRole('alertdialog');
  for (const [status, json, label] of [
    [503, {}, '리로드 요청 결과를 확인하지 못했습니다.'],
    [
      200,
      { success: 'false', output: 'bad response' },
      '리로드 요청 결과를 확인하지 못했습니다.',
    ],
    [
      200,
      { success: false, output: 'command failed' },
      '리로드 실패: command failed',
    ],
    [200, { success: true, output: '' }, '리로드 요청 성공'],
  ] as const) {
    await page.route(reloadPath, (r) => r.fulfill({ status, json }));
    await reload.click();
    await expect(dialog).toContainText(label);
    await dialog.getByRole('button', { name: '확인' }).click();
    await expect(reload).toBeEnabled();
  }
  expect(commands).toEqual(Array(4).fill('POST ' + reloadPath));
});
