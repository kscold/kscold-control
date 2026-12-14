import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  preview,
  readOnly,
  expectNoOverflow,
} from '../support/control-preview';

async function openMenuPage(page: Page) {
  await preview(page);
  await page.route('/api/uptime/monitors', readOnly([]));
  await page.goto('/uptime');
  await expect(page.getByText('감시하는 주소가 없습니다.')).toBeVisible();
}

test('선택 메뉴와 연결 버튼은 운영 키와 같은 노란색이고 보조 버튼은 구분된다', async ({
  page,
}) => {
  await preview(page);
  await page.route(
    '/api/remote-desktop/targets',
    readOnly([{ id: 'local', name: '테스트', hasCredentials: true }]),
  );
  await page.goto('/remote-desktop');
  const connect = page.getByRole('button', { name: '연결', exact: true });
  await expect(connect).toBeVisible();
  const colors = await page.evaluate(() => {
    const sample = document.createElement('span');
    sample.style.backgroundColor = 'var(--color-amber-400)';
    sample.style.color = 'var(--color-gray-950)';
    document.body.append(sample);
    const { backgroundColor, color } = getComputedStyle(sample);
    sample.remove();
    return { backgroundColor, color };
  });
  async function highlighted(item: Locator) {
    await expect(item).toHaveCSS('background-color', colors.backgroundColor);
    await expect(item).toHaveCSS('color', colors.color);
  }
  const nav = page.getByRole('navigation', { name: '전체 메뉴' });
  await highlighted(nav.getByRole('link', { name: '원격 데스크톱' }));
  await expect(nav.getByRole('link', { name: '운영 키' })).not.toHaveCSS(
    'background-color',
    colors.backgroundColor,
  );
  await highlighted(connect);
  await highlighted(page.getByRole('button', { name: '화면 연결하기' }));
  await expect(
    page.getByRole('button', { name: '다른 컴퓨터 선택' }),
  ).not.toHaveCSS('background-color', colors.backgroundColor);
  await page.setViewportSize({ width: 375, height: 812 });
  const more = page.getByRole('button', { name: '더보기', exact: true });
  await highlighted(more);
  await more.click();
  await highlighted(
    page.getByRole('dialog').getByRole('link', { name: '원격 데스크톱' }),
  );
});

test('브라우저 저장이 막혀 있으면 메뉴를 바꾼 것처럼 표시하지 않는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMenuPage(page);
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('mobile-tabs:'))
        throw new DOMException('blocked', 'QuotaExceededError');
      return save.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: '더보기' }).click();
  await page.getByRole('button', { name: '하단 메뉴 편집' }).click();
  await page.getByRole('checkbox', { name: 'Docker 관리' }).uncheck();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('alert')).toContainText('저장하지 못했습니다');
  await expect(page.getByRole('alert')).toBeInViewport();
  await page.getByRole('button', { name: '취소' }).click();
  await page.keyboard.press('Escape');
  const tabs = page.getByRole('navigation', { name: '주요 화면' });
  await expect(tabs.getByRole('link', { name: 'Docker' })).toBeVisible();
});

test('하단 메뉴를 바꾸고 다시 열거나 기본값으로 되돌린다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openMenuPage(page);
  const tabs = page.getByRole('navigation', { name: '주요 화면' });
  const edit = async () => {
    await tabs.getByRole('button', { name: '더보기' }).click();
    await page.getByRole('button', { name: '하단 메뉴 편집' }).click();
  };
  await edit();
  const editor = page.getByRole('dialog', { name: '하단 메뉴 편집' });
  await expect(
    editor.getByRole('checkbox', { name: '서비스 감시' }),
  ).toBeDisabled();
  await editor.getByRole('checkbox', { name: 'Docker 관리' }).uncheck();
  await editor.getByRole('checkbox', { name: '서비스 감시' }).check();
  await expectNoOverflow(page);
  await editor.getByRole('button', { name: '저장' }).click();
  await expect(tabs.getByRole('link', { name: '감시' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(tabs.getByRole('link', { name: 'Docker' })).toHaveCount(0);
  await page.reload();
  await expect(tabs.getByRole('link', { name: '감시' })).toBeVisible();
  await edit();
  await editor.getByRole('button', { name: '기본값' }).click();
  await editor.getByRole('button', { name: '저장' }).click();
  await expect(tabs.getByRole('link', { name: 'Docker' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: '감시' })).toHaveCount(0);
});

test('더보기 안에서만 키보드가 이동하고 닫을 때 버튼으로 돌아온다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openMenuPage(page);
  const more = page.getByRole('button', { name: '더보기', exact: true });
  const dialog = page.getByRole('dialog', { name: '더보기' });
  await more.click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: '로그아웃' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: '닫기' })).toBeFocused();
  await expectNoOverflow(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(more).toBeFocused();
  await more.click();
  await dialog.getByRole('link', { name: '서비스 감시' }).click();
  await expect(dialog).toBeHidden();
});

test('폰에서 더보기를 연 채 폭을 바꿔도 메뉴가 다시 뜨지 않는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMenuPage(page);
  const more = page.getByRole('button', { name: '더보기', exact: true });
  await more.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('태블릿 메뉴를 펼치거나 접어도 현재 위치와 화면 내용은 유지한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openMenuPage(page);
  const sidebar = page.getByRole('complementary');
  const current = sidebar.getByRole('link', { name: '서비스 감시' });
  await expect(current).toHaveAttribute('aria-current', 'page');
  const content = page.getByRole('main');
  expect(await content.evaluate((el) => el.clientWidth)).toBeGreaterThan(660);
  await sidebar.getByRole('button', { name: '메뉴 펼치기' }).click();
  expect(await content.evaluate((el) => el.clientWidth)).toBeLessThan(660);
  await expect(current).toHaveAttribute('aria-current', 'page');
  await sidebar.getByRole('button', { name: '메뉴 접기' }).click();
  expect(await content.evaluate((el) => el.clientWidth)).toBeGreaterThan(660);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    sidebar.getByRole('button', { name: '메뉴 접기' }),
  ).toBeVisible();
  await expect(current).toHaveAttribute('aria-current', 'page');
});

test('제한된 계정은 허용된 기본 메뉴를 쓰되 직접 지정한 한 개만 남길 수 있다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await preview(page, ['dashboard:read', 'system:read']);
  await page.route('/api/uptime/monitors', readOnly([]));
  await page.goto('/uptime');
  const tabs = page.getByRole('navigation', { name: '주요 화면' });
  await expect(tabs.getByRole('link')).toHaveText([
    '홈',
    '감시',
    '로그',
    '기록',
  ]);
  await page.getByRole('button', { name: '더보기' }).click();
  await page.getByRole('button', { name: '하단 메뉴 편집' }).click();
  const editor = page.getByRole('dialog', { name: '하단 메뉴 편집' });
  for (const name of ['대시보드', '시스템 로그', '운영 기록']) {
    await editor.getByRole('checkbox', { name }).uncheck();
  }
  await editor.getByRole('button', { name: '저장' }).click();
  await page.reload();
  await expect(tabs.getByRole('link')).toHaveText(['감시']);
  await expectNoOverflow(page);
});

test('체크를 해제하지 않고 하단 탭 순서를 바꾸고 저장하거나 취소한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openMenuPage(page);
  const tabs = page.getByRole('navigation', { name: '주요 화면' });
  const more = tabs.getByRole('button', { name: '더보기' });
  const editor = page.getByRole('dialog', { name: '하단 메뉴 편집' });
  const edit = async () => {
    await more.click();
    await page.getByRole('button', { name: '하단 메뉴 편집' }).click();
  };
  await edit();
  await editor.getByRole('button', { name: 'Docker 관리 위로' }).press('Enter');
  await expect(editor.getByRole('checkbox', { checked: true })).toHaveCount(4);
  await expectNoOverflow(page);
  await editor.getByRole('button', { name: '저장' }).click();
  await expect(more).toBeFocused();
  await expect(tabs.getByRole('link')).toHaveText([
    '홈',
    'Docker',
    '터미널',
    '보안',
  ]);
  await page.reload();
  await expect(tabs.getByRole('link')).toHaveText([
    '홈',
    'Docker',
    '터미널',
    '보안',
  ]);
  await edit();
  await editor.getByRole('button', { name: 'Docker 관리 아래로' }).click();
  await editor.getByRole('button', { name: '취소' }).click();
  await page.keyboard.press('Escape');
  await expect(tabs.getByRole('link')).toHaveText([
    '홈',
    'Docker',
    '터미널',
    '보안',
  ]);
});
