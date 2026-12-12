import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { storageService } from '../api/storage.service';
import type { AutomationsOverview } from '../model/maintenance.types';
import { AutomationsView } from './AutomationsView';

const overview: AutomationsOverview = {
  generatedAt: '2026-10-29T03:00:00.000Z',
  jobs: [
    {
      key: 'worktree:t1',
      kind: 'control',
      name: '작업 폴더 정리 · projectbeta',
      description: '/home/example/projectbeta/.worktrees',
      schedule: '매일 04:30',
      health: 'ok',
      lastRunAt: '2026-10-28T19:30:00.000Z',
      lastMessage: '작업 폴더 2개를 정리했습니다.',
    },
    {
      key: 'launchd:com.example.watchdog',
      kind: 'launchd',
      name: '서비스 감시',
      description: '10분마다 확인하고 두 번 연속 장애면 복구',
      schedule: '10분마다',
      health: 'failed',
      lastRunAt: '2026-10-29T02:10:00.000Z',
      lastMessage: '마지막 종료 코드 1 · 복구 실패',
    },
    {
      key: 'release:app:/releases',
      kind: 'container',
      name: '배포 릴리스',
      description: 'app 안 /releases',
      schedule: '배포가 성공할 때마다',
      health: 'ok',
      lastRunAt: null,
      lastMessage: '지금 2개 · 1.7 GiB · 남기는 기준 2개',
    },
  ],
  trimRuns: [
    {
      id: 'r1',
      trigger: 'schedule',
      status: 'succeeded',
      message: '맥에 4.0 GiB를 돌려줬습니다.',
      allocatedBeforeBytes: 0,
      allocatedAfterBytes: 0,
      actorEmail: null,
      startedAt: '2026-10-28T20:00:00.000Z',
      finishedAt: '2026-10-28T20:00:05.000Z',
    },
  ],
  warnings: [],
};

describe('AutomationsView', () => {
  beforeEach(() => {
    vi.spyOn(storageService, 'getAutomations').mockResolvedValue(overview);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('1분 넘게 걸리는 작업 조회를 중복 요청하지 않고 첫 응답을 표시한다', async () => {
    vi.useFakeTimers();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    vi.mocked(storageService.getAutomations).mockImplementation(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(overview), 75_000)),
    );
    const view = render(<AutomationsView />);
    await act(() => vi.advanceTimersByTimeAsync(75_000));
    expect(storageService.getAutomations).toHaveBeenCalledTimes(1);
    expect(screen.getByText('서비스 감시')).toBeVisible();
    await act(() => vi.advanceTimersByTimeAsync(45_000));
    expect(storageService.getAutomations).toHaveBeenCalledTimes(2);
    view.unmount();
    expect(
      vi.mocked(storageService.getAutomations).mock.calls[1][0]?.aborted,
    ).toBe(true);
  });

  it('상태 미확인과 기록 없음을 구분하고 실행 중인 작업도 합계에 표시한다', async () => {
    vi.mocked(storageService.getAutomations).mockResolvedValue({
      ...overview,
      jobs: [
        { ...overview.jobs[0], health: 'running' },
        {
          ...overview.jobs[2],
          health: 'unknown',
          lastRunAt: overview.generatedAt,
        },
      ],
      warnings: ['공간 반환 기록: 응답 시간 초과'],
      trimRuns: [],
    });
    render(<AutomationsView />);
    const release = await screen.findByRole('listitem', {
      name: '배포 릴리스',
    });
    expect(within(release).getByText('상태 미확인')).toBeVisible();
    expect(screen.getByText(/실행 중 1개/)).toBeVisible();
    expect(screen.getByText('공간 반환 기록: 응답 시간 초과')).toBeVisible();
    expect(screen.queryByText('아직 기록이 없습니다.')).not.toBeInTheDocument();
    expect(screen.queryByText('기록 없음')).not.toBeInTheDocument();
  });

  it('상태와 마지막 메시지로 찾고 초기화하면 기존 순서로 되돌아간다', async () => {
    const user = userEvent.setup();
    render(<AutomationsView />);
    const search = await screen.findByRole('searchbox', {
      name: '자동 작업 검색',
    });
    await user.type(search, '복구 실패');
    expect(screen.getByText('서비스 감시')).toBeVisible();
    expect(screen.queryByText('배포 릴리스')).not.toBeInTheDocument();
    await user.selectOptions(
      screen.getByRole('combobox', { name: '작업 상태' }),
      'ok',
    );
    expect(screen.getByText('조건에 맞는 작업이 없습니다.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '조건 초기화' }));
    expect(screen.getByText('배포 릴리스')).toBeVisible();
    expect(search).toHaveFocus();
    await user.selectOptions(
      screen.getByRole('combobox', { name: '실행 위치' }),
      'container',
    );
    expect(screen.queryByText('서비스 감시')).not.toBeInTheDocument();
    expect(screen.getByText('배포 릴리스')).toBeVisible();
    expect(screen.getByText('맥에 4.0 GiB를 돌려줬습니다.')).toBeVisible();
    expect(storageService.getAutomations).toHaveBeenCalledTimes(1);
  });

  it('갱신 실패 뒤에도 조회 시각과 조건을 보존하고 다시 시도한다', async () => {
    const user = userEvent.setup();
    vi.mocked(storageService.getAutomations)
      .mockResolvedValueOnce(overview)
      .mockRejectedValueOnce(new Error('응답 지연'))
      .mockResolvedValueOnce({ ...overview, jobs: [] });
    render(<AutomationsView />);
    const search = await screen.findByRole('searchbox');
    await user.type(search, '감시');
    const refresh = screen.getByRole('button', { name: '새로고침' });
    await user.click(refresh);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이전 조회 결과',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('응답 지연');
    expect(screen.getByText('서비스 감시')).toBeVisible();
    expect(screen.getByText(/마지막 조회/)).toHaveAttribute(
      'datetime',
      overview.generatedAt,
    );
    await user.click(refresh);
    expect(
      await screen.findByText('조회된 자동 작업이 없습니다.'),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(search).toHaveValue('감시');
  });

  it('어디서 도는지에 따라 묶어 보여주고 실패한 작업을 눈에 띄게 알린다', async () => {
    render(<AutomationsView />);

    expect(await screen.findByText('전체 3개 · 정상 2개')).toBeInTheDocument();
    expect(screen.getByText('· 실패 1개')).toBeInTheDocument();

    const launchd = screen
      .getByRole('heading', { name: '맥 자동 실행 작업' })
      .closest('section')!;
    expect(within(launchd).getByText('서비스 감시')).toBeInTheDocument();
    expect(within(launchd).getByText('실패')).toBeInTheDocument();
    expect(
      within(launchd).getByText(/마지막 종료 코드 1 · 복구 실패/),
    ).toBeInTheDocument();

    // 맥 작업의 시각은 실행 시각이 아니라 출력 기록이 바뀐 시각이다
    expect(within(launchd).getByText(/^마지막 출력 /)).toBeInTheDocument();

    const container = screen
      .getByRole('heading', { name: '컨테이너 안 자동 정리' })
      .closest('section')!;
    expect(
      within(container).getByText(/지금 2개 · 1.7 GiB · 남기는 기준 2개/),
    ).toBeInTheDocument();
    expect(
      within(container).getByText('아직 실행 기록이 없습니다'),
    ).toBeInTheDocument();

    const trims = screen
      .getByRole('heading', { name: '공간 반환 기록' })
      .closest('section')!;
    expect(within(trims).getByText(/예약/)).toBeInTheDocument();
    expect(
      within(trims).getByText('맥에 4.0 GiB를 돌려줬습니다.'),
    ).toBeInTheDocument();
  });
});
