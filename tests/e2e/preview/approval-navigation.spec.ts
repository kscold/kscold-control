import { test, expect } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
} from '../support/control-preview';

test('승인 대기 중 15초 자동 확인으로 받은 권한을 적용한다', async ({
  page,
}) => {
  await page.clock.install();
  await preview(page, []);
  const waiting = {
    id: 'demo',
    email: 'demo@example.com',
    roles: ['pending_approval'],
    permissions: [],
  };
  await page.route('/api/auth/me', readOnly(waiting));
  await page.route('/api/uptime/monitors', readOnly([]));
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: '관리자 승인 대기 중' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '승인 상태 확인' }),
  ).toBeEnabled();
  await page.route(
    '/api/auth/me',
    readOnly({
      ...waiting,
      roles: ['read_only'],
      permissions: ['system:read'],
    }),
  );
  await page.clock.fastForward(15_000);
  await expect(page).toHaveURL(/\/uptime$/);
  await expect(page.getByText('감시하는 주소가 없습니다.')).toBeVisible();
});

test('시스템 조회 사용자는 첫 화면에서 승인 대기로 돌아가지 않는다', async ({
  page,
}) => {
  await preview(page, ['system:read']);
  await page.route('/api/uptime/monitors', readOnly([]));
  await page.goto('/');
  await expect(page).toHaveURL(/\/uptime$/);
  await expect(page.getByText('감시하는 주소가 없습니다.')).toBeVisible();
  await expect(page.getByRole('button', { name: '추가' })).toHaveCount(0);
});

test('승인 대기 화면에서 관리자가 부여한 첫 조회 화면으로 이동한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await preview(page, []);
  const waiting = {
    id: 'waiting',
    email: 'pending-account-with-a-long-name@example.com',
    roles: ['pending_approval'],
    permissions: [],
  };
  await page.route('/api/auth/me', readOnly(waiting));
  await page.route('/api/uptime/monitors', readOnly([]));
  await page.goto('/pending');
  const check = page.getByRole('button', { name: '승인 상태 확인' });
  await expect(
    page.getByRole('main').getByText(waiting.email, { exact: true }),
  ).toBeVisible();
  await expect(check).toBeInViewport();
  await expectNoOverflow(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(check).toBeInViewport();
  await expectNoOverflow(page);
  await page.route(
    '/api/auth/me',
    readOnly({
      ...waiting,
      roles: ['read_only'],
      permissions: ['system:read'],
    }),
  );
  await check.click();
  await expect(page).toHaveURL(/\/uptime$/);
  await expect(page.getByText('감시하는 주소가 없습니다.')).toBeVisible();
});
