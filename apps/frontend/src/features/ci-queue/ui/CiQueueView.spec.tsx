import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PERMISSIONS } from '@/shared/config/permissions';
import { useAuthStore } from '@/shared/model';
import { ciQueueService } from '../api/ci-queue.service';
import type { CiQueueJob, CiQueueSnapshot } from '../model/ci-queue.types';
import { CiQueueView } from './CiQueueView';

function job(overrides: Partial<CiQueueJob>): CiQueueJob {
  return {
    id: 'job',
    kind: 'cd',
    service: 'web',
    status: 'waiting',
    queuedAt: '2026-12-18T01:00:00.000Z',
    startedAt: null,
    finishedAt: null,
    exitCode: null,
    lostContact: false,
    canResolve: false,
    ...overrides,
  };
}

function snapshot(overrides: Partial<CiQueueSnapshot> = {}): CiQueueSnapshot {
  return {
    paused: false,
    running: job({ id: 'run-1', service: 'api', status: 'running' }),
    waiting: [job({ id: 'wait-1', service: 'web', kind: 'ci', position: 1 })],
    history: [
      job({
        id: 'done-1',
        service: 'admin',
        status: 'failed',
        exitCode: 2,
        finishedAt: '2026-12-18T00:50:00.000Z',
      }),
    ],
    ...overrides,
  };
}

function signIn(permissions: string[]) {
  useAuthStore.setState({
    token: 'token',
    user: {
      id: 'user-1',
      email: 'admin@example.com',
      roles: ['admin'],
      permissions,
    },
    impersonation: null,
    isValidating: false,
  });
}

describe('CiQueueView', () => {
  beforeEach(() => {
    signIn([PERMISSIONS.SYSTEM_READ, PERMISSIONS.SYSTEM_WRITE]);
  });
  afterEach(() => vi.restoreAllMocks());

  it('실행 중·기다리는 순서·최근 기록을 보여준다', async () => {
    vi.spyOn(ciQueueService, 'getStatus').mockResolvedValue(snapshot());
    render(<CiQueueView />);

    const running = await screen.findByRole('list', { name: '실행 중인 작업' });
    expect(within(running).getByText(/api/)).toBeInTheDocument();
    expect(
      within(running).queryByRole('button', { name: '중단으로 정리' }),
    ).not.toBeInTheDocument();
    const waiting = screen.getByRole('list', { name: '기다리는 작업' });
    expect(within(waiting).getByText(/1번째/)).toBeInTheDocument();
    const history = screen.getByRole('list', { name: '최근 기록' });
    expect(within(history).getByText('실패')).toBeInTheDocument();
    expect(within(history).getByText(/종료 코드 2/)).toBeInTheDocument();
  });

  it('대기 취소는 확인 창을 거친 뒤에만 요청한다', async () => {
    const user = userEvent.setup();
    vi.spyOn(ciQueueService, 'getStatus').mockResolvedValue(snapshot());
    const cancel = vi
      .spyOn(ciQueueService, 'cancel')
      .mockResolvedValue(snapshot({ waiting: [] }));
    render(<CiQueueView />);

    await user.click(await screen.findByRole('button', { name: '대기 취소' }));
    expect(cancel).not.toHaveBeenCalled();
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '대기 취소' }));
    await waitFor(() => expect(cancel).toHaveBeenCalledWith('wait-1'));
  });

  it('프로세스가 사라진 작업만 정리 버튼을 보여주고, 멈춤 상태면 다시 시작을 제안한다', async () => {
    vi.spyOn(ciQueueService, 'getStatus').mockResolvedValue(
      snapshot({
        paused: true,
        running: job({
          id: 'lost',
          status: 'running',
          lostContact: true,
          canResolve: true,
        }),
      }),
    );
    render(<CiQueueView />);
    expect(
      await screen.findByRole('button', { name: '중단으로 정리' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '다시 시작' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/일시 정지됨/)).toBeInTheDocument();
  });

  it('조회 권한만 있으면 바꾸는 버튼을 숨긴다', async () => {
    signIn([PERMISSIONS.SYSTEM_READ]);
    vi.spyOn(ciQueueService, 'getStatus').mockResolvedValue(snapshot());
    render(<CiQueueView />);
    await screen.findByRole('list', { name: '기다리는 작업' });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
