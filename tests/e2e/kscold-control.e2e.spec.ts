import { test, expect } from '@playwright/test';
import {
  createPersistedAdminAuthState,
  revokePersistedAdminAuthState,
} from './support/control-auth';

let authStorageValue = '';
const apiBaseUrl = 'http://127.0.0.1:4410';

test.beforeAll(async () => {
  authStorageValue = await createPersistedAdminAuthState(apiBaseUrl);
});

test.afterAll(async () => {
  if (authStorageValue) {
    await revokePersistedAdminAuthState(apiBaseUrl, authStorageValue);
  }
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript((value) => {
    window.localStorage.setItem('auth-storage', value);
  }, authStorageValue);
});

test('대시보드에서 Docker 상세 수치를 확인할 수 있다', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Docker 저장소 세부 내역' }),
  ).toBeVisible();
  await expect(page.getByText('엔진 내부 Docker')).toBeVisible();
  await expect(page.getByText('재확보 가능')).toBeVisible();
});

test('Docker 관리 화면에서 정리 후보를 미리보기로 확인할 수 있다', async ({
  page,
}) => {
  await page.goto('/docker');

  await expect(
    page.getByRole('heading', { name: '정리 후보와 안전 정리' }),
  ).toBeVisible();

  await page.getByRole('button', { name: '예상 절감량 보기' }).first().click();

  await expect(page.getByRole('heading', { name: /정리/ })).toBeVisible();
  await expect(page.getByText('예상 절감 용량')).toBeVisible();
  await page.getByRole('button', { name: '확인' }).click();
});

test('토폴로지 화면에서 서버 스냅샷 기반 구조도를 렌더링한다', async ({
  page,
}) => {
  await page.goto('/topology');

  await expect(page.getByText('Infrastructure Topology')).toBeVisible();
  await expect(
    page.getByRole('button', { name: '토폴로지 새로고침' }),
  ).toBeVisible();
  await expect(page.getByTestId('rf__node-internet')).toContainText('Internet');
  await expect(page.getByText('Mac Mini (Host)')).toBeVisible();
});

test('터미널 화면에서 Claude Code 워크스페이스를 렌더링한다', async ({
  page,
}) => {
  await page.goto('/terminal');

  await expect(
    page.getByRole('heading', { name: 'Claude Code Workspace' }),
  ).toBeVisible();
  await expect(page.getByTestId('claude-code-terminal')).toBeVisible();

  await page.getByRole('button', { name: '런타임 패널 열기' }).click();
  await expect(page.getByTestId('claude-runtime-check')).toBeVisible();

  await page.getByRole('button', { name: '파일 패널 열기' }).click();
  await expect(page.getByTestId('claude-workspace-files')).toBeVisible();
  await expect(page.getByTestId('claude-workspace-tree')).toBeVisible();
  await expect(page.getByTestId('claude-workspace-recent')).toBeVisible();
  await expect(page.getByTestId('claude-ship-controls')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Create Branch' }),
  ).toBeVisible();
  await expect(page.getByTestId('claude-pr-draft')).toBeVisible();
});

test('로그 화면에서 Docker live와 archive 소스 패널을 렌더링한다', async ({
  page,
}) => {
  await page.goto('/logs');

  await expect(
    page.getByRole('heading', { name: '시스템 로그' }),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: '로그 종류' })
    .selectOption('docker');

  await expect(page.getByRole('combobox', { name: '로그 원본' })).toHaveValue(
    'live',
  );
  await expect(
    page.getByRole('button', { name: '보관 목록 새로고침' }),
  ).toBeVisible();
  const errors = page.getByRole('button', { name: '에러만' });
  await errors.click();
  await expect(errors).toHaveAttribute('aria-pressed', 'true');

  await page
    .getByRole('combobox', { name: '조회 기간' })
    .selectOption('custom');
  await expect(page.getByLabel('시작 시각')).toBeVisible();
  await expect(page.getByLabel('끝 시각')).toBeVisible();
  await expect(page.getByRole('button', { name: '자동 갱신' })).toBeDisabled();
});

test('운영 기록 화면에서 보기와 기간, 분류의 선택을 바꾼다', async ({
  page,
}) => {
  await page.goto('/audit');
  await expect(page.getByRole('heading', { name: '운영 기록' })).toBeVisible();
  const tabs = page.getByRole('tablist', { name: '기록 보기' });
  await expect(tabs.getByRole('tab')).toHaveCount(4);
  await expect(tabs.getByRole('tab', { name: /사람이 한 일/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await tabs.getByRole('tab', { name: /확인할 일/ }).click();
  await expect(page.getByRole('tabpanel', { name: /확인할 일/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '내보내기' })).toBeVisible();
  const period = page.getByRole('combobox', { name: '조회 기간' });
  const domain = page.getByRole('combobox', { name: '기록 분류' });
  const search = page.getByRole('searchbox', { name: '기록 검색' });
  await period.selectOption('date');
  await expect(page.getByLabel('조회 날짜')).toBeVisible();
  await domain.selectOption('repository');
  await search.fill('example');
  await page.getByRole('button', { name: '조회 조건 초기화' }).click();
  await expect(period).toHaveValue('week');
  await expect(domain).toHaveValue('all');
  await expect(search).toHaveValue('');
  await expect(
    page.getByRole('tabpanel', { name: /사람이 한 일/ }),
  ).toBeVisible();
  await expect(page.getByRole('tabpanel')).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('운영 키 화면에서 DB 대상과 ProjectBeta 환경을 전환한다', async ({
  page,
}) => {
  await page.goto('/keys');

  await expect(
    page.getByRole('heading', {
      name: 'ProjectAlpha Production 환경 변수 운영실',
    }),
  ).toBeVisible();
  await expect(page.getByText('PostgreSQL registry · 2 targets')).toBeVisible();

  await page.getByRole('button', { name: /ProjectBeta Production/ }).click();

  await expect(
    page.getByRole('heading', {
      name: 'ProjectBeta Production 환경 변수 운영실',
    }),
  ).toBeVisible();
  await expect(
    page.getByText('.env.production', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/\d+ keys/)).toBeVisible();
  await expect(page.getByText('NODE_ENV')).toBeVisible();
});
