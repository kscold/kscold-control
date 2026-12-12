import { expect, test } from '@playwright/test';
import {
  expectNoOverflow,
  preview,
  readOnly,
  sizes,
} from '../support/control-preview';

const longName = 'example.' + 'service'.repeat(14);
const generatedAt = '2026-10-13T12:00:00.000Z';
const snapshot = {
  generatedAt,
  jobs: [
    {
      key: 'daily',
      name: '예약 작업',
      kind: 'control',
      description: '빌드 파일 점검',
      health: 'running',
      schedule: '매일 14:00',
      lastRunAt: generatedAt,
      lastMessage: null,
    },
    {
      key: 'sample',
      name: longName,
      kind: 'launchd',
      description: '/example/' + longName,
      health: 'failed',
      schedule:
        '매주 월요일 11:10, 매주 수요일 12:30, 매주 목요일 13:00, 매주 금요일 12:10',
      lastRunAt: generatedAt,
      lastMessage: '연결 지연',
    },
    {
      key: 'release',
      name: '릴리스',
      kind: 'container',
      description: '배포 폴더',
      health: 'unknown',
      schedule: '배포 시',
      lastRunAt: generatedAt,
      lastMessage: '현재 4개',
    },
  ],
  trimRuns: [
    {
      id: 'r1',
      trigger: 'manual',
      status: 'failed',
      message: '용량 확인 실패',
      actorEmail: longName + '@example.com',
      startedAt: generatedAt,
      finishedAt: generatedAt,
      allocatedBeforeBytes: null,
      allocatedAfterBytes: null,
    },
  ],
  warnings: ['일부 작업 확인 실패: ' + longName],
};

for (const size of sizes) {
  test(`자동 작업 ${size.width}px: 긴 일정과 부분 실패, 새로고침 복구`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await preview(page, ['system:read']);
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/maintenance/'))
        requests.push(request.method());
    });
    const url = '/api/maintenance/automations';
    await page.route(url, readOnly(snapshot));
    await page.goto('/maintenance?tab=automations');
    const tasks = page.getByRole('region', { name: '작업 목록' });
    const target = tasks.getByRole('listitem', { name: longName });
    await expect(target).toContainText('마지막 출력');
    await expect(tasks.getByRole('listitem')).toHaveCount(3);
    await expectNoOverflow(page);
    const search = tasks.getByRole('searchbox');
    await search.fill('연결 지연');
    await expect(tasks.getByRole('listitem')).toHaveCount(1);
    await tasks
      .getByRole('combobox', { name: '실행 위치' })
      .selectOption('launchd');
    await tasks
      .getByRole('combobox', { name: '작업 상태' })
      .selectOption('failed');
    await expect(target).toBeVisible();
    await page.route(
      url,
      (route) =>
        route.fulfill({ status: 503, json: { message: '응답 시간 초과' } }),
      { times: 1 },
    );
    const refresh = page.getByRole('button', { name: '새로고침' });
    await refresh.click();
    await expect(page.getByRole('alert')).toContainText('이전 조회 결과');
    await expect(page.getByRole('alert')).toContainText('응답 시간 초과');
    await expect(target).toBeVisible();
    await expectNoOverflow(page);
    await refresh.click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(search).toHaveValue('연결 지연');
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await tasks
      .getByRole('combobox', { name: '작업 상태' })
      .selectOption('running');
    await expect(tasks.getByText('조건에 맞는 작업이 없습니다.')).toBeVisible();
    await tasks.getByRole('button', { name: '조건 초기화' }).click();
    await expect(search).toBeFocused();
    await expect(tasks.getByRole('listitem')).toHaveCount(3);
    await expect(
      page.getByRole('region', { name: '공간 반환 기록' }),
    ).toContainText('용량 확인 실패');
    expect(requests).toEqual(['GET', 'GET', 'GET']);
  });
}
