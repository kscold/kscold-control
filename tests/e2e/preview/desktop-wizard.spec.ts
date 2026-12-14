import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test('설치 조건과 계정이 준비돼야 진행하고 실패하면 설정으로 복귀한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 680 });
  await page.addInitScript(() => {
    let checked = false;
    Object.assign(window, {
      installer: {
        onProgress() {},
        async check() {
          const state = checked ? 'ready' : 'stopped';
          checked = true;
          return {
            docker: { state, version: 'test' },
            defaults: { port: 8080, dataDir: 'example' },
          };
        },
        async install() {
          return { ok: false, error: '설치 실패 테스트' };
        },
      },
    });
  });
  await page.goto(
    pathToFileURL(resolve('apps/desktop/src/wizard/index.html')).href,
  );
  await expect(page.locator('#to-account')).toBeDisabled();
  await page.locator('#docker-recheck').click();
  await page.locator('#to-account').click();
  await page.locator('#to-settings').click();
  await expect(page.locator('#account-error')).toContainText('12자');
  await page.locator('#admin-email').fill('demo@example.com');
  for (const id of ['admin-password', 'admin-password-confirm']) {
    await page.locator('#' + id).fill('test-only-passphrase');
  }
  await page.locator('#to-settings').click();
  const install = page.locator('#install');
  await expect(install).toHaveCSS('background-color', 'rgb(255, 185, 0)');
  await install.click();
  await expect(page.locator('#install-error')).toHaveText('설치 실패 테스트');
  await expect(page.locator('#finish')).not.toBeVisible();
  await page.locator('#install-retry').click();
  await expect(install).toBeVisible();
});
