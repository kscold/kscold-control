import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PERMISSIONS } from '@/shared/config/permissions';
import { useAuthStore, useModalStore } from '@/shared/model';
import { Modal } from '@/shared/ui/Modal';
import { worktreeCleanupService } from '../api/worktree-cleanup.service';
import type {
  WorktreeCleanupPreview,
  WorktreeCleanupRun,
  WorktreeCleanupTargetStatus,
} from '../model/maintenance.types';
import { WorktreeCleanupView } from './WorktreeCleanupView';

const target: WorktreeCleanupTargetStatus = {
  id: 't1',
  name: 'projectbeta-review',
  description: 'ProjectBeta 작업 폴더',
  rootPath: '/home/example/Desktop/projectbeta-review/.worktrees',
  keepRecent: 3,
  protectUnmerged: true,
  baseRefs: ['origin/dev', 'origin/main'],
  scheduleTime: '04:30',
  enabled: true,
  createdAt: '2026-10-21T00:00:00.000Z',
  updatedAt: '2026-10-21T00:00:00.000Z',
  running: false,
  nextRunAt: '2026-10-21T19:30:00.000Z',
  lastRun: null,
};

const runRecord: WorktreeCleanupRun = {
  id: 'r1',
  targetId: target.id,
  targetName: target.name,
  trigger: 'schedule',
  status: 'success',
  message: '이전에 끝난 작업',
  removed: [],
  kept: [{ name: 'review', reasons: ['not-merged'] }],
  freedBytes: 0,
  diskReclaimedBytes: null,
  actorEmail: null,
  startedAt: target.createdAt,
  finishedAt: target.updatedAt,
};

const preview: WorktreeCleanupPreview = {
  staleRepositories: ['/example/repository'],
  items: [
    {
      name: 'broken',
      path: '/example/work/broken',
      branch: null,
      lastActivityAt: null,
      sizeBytes: 0,
      action: 'keep',
      reasons: ['inspection-failed'],
      detail: '폴더 접근 실패',
    },
    {
      name: 'work',
      path: '/example/work/active',
      branch: 'feature/catalog',
      lastActivityAt: target.createdAt,
      sizeBytes: 0,
      action: 'keep',
      reasons: ['uncommitted-changes'],
    },
    {
      name: 'unused',
      path: '/example/work/unused',
      branch: null,
      lastActivityAt: target.createdAt,
      sizeBytes: 1024 ** 3,
      action: 'remove',
      reasons: [],
    },
  ],
};

function signIn(permissions: string[]) {
  useAuthStore.setState({
    token: 'token',
    user: {
      id: 'u1',
      email: 'admin@example.com',
      roles: ['admin'],
      permissions,
    },
    impersonation: null,
    isValidating: false,
  });
}

describe('WorktreeCleanupView', () => {
  beforeEach(() => {
    signIn([PERMISSIONS.SYSTEM_READ, PERMISSIONS.SYSTEM_WRITE]);
    useModalStore.getState().close();
    vi.spyOn(worktreeCleanupService, 'getOverview').mockResolvedValue({
      timeZone: 'Asia/Seoul',
      items: [target],
    });
    vi.spyOn(worktreeCleanupService, 'listRuns').mockResolvedValue([]);
  });

  afterEach(() => vi.restoreAllMocks());

  it('미리보기로 지울 폴더와 남길 이유를 보여준다', async () => {
    const user = userEvent.setup();
    vi.spyOn(worktreeCleanupService, 'preview').mockResolvedValue({
      staleRepositories: [],
      items: [
        {
          name: 'recent',
          path: '/r/recent',
          branch: 'a',
          lastActivityAt: '2026-10-20T00:00:00.000Z',
          sizeBytes: 1024 ** 3,
          action: 'keep',
          reasons: ['recent'],
        },
        {
          name: 'wip',
          path: '/r/wip',
          branch: 'b',
          lastActivityAt: '2026-10-01T00:00:00.000Z',
          sizeBytes: 1024 ** 3,
          action: 'keep',
          reasons: ['unpushed-commits'],
        },
        {
          name: 'old',
          path: '/r/old',
          branch: 'c',
          lastActivityAt: '2026-09-01T00:00:00.000Z',
          sizeBytes: 2 * 1024 ** 3,
          action: 'remove',
          reasons: [],
        },
      ],
    });
    render(<WorktreeCleanupView />);

    await user.click(await screen.findByRole('button', { name: '미리보기' }));

    expect(await screen.findByText(/지울 폴더/)).toHaveTextContent(
      '지울 폴더 1개 · 폴더 크기 합 2.0 GiB',
    );
    const row = screen.getByRole('listitem', { name: 'wip' });
    expect(within(row).getByText('푸시 안 한 커밋')).toBeInTheDocument();
    expect(
      within(screen.getByRole('listitem', { name: 'old' })).getByText('정리'),
    ).toBeInTheDocument();
  });

  it('확인에 실패한 폴더는 실패 이유를 화면에 표시하고 실제 0과 구분한다', async () => {
    const user = userEvent.setup();
    vi.spyOn(worktreeCleanupService, 'preview').mockResolvedValue(preview);
    render(<WorktreeCleanupView />);
    await user.click(await screen.findByRole('button', { name: '미리보기' }));
    const failed = await screen.findByRole('listitem', { name: 'broken' });
    expect(failed).toHaveTextContent('폴더 접근 실패');
    expect(failed).toHaveTextContent('미측정');
    expect(failed).not.toHaveTextContent('0 B');
    expect(failed).not.toHaveTextContent('분리된 HEAD');
    expect(screen.getByRole('listitem', { name: 'work' })).toHaveTextContent(
      '0 B',
    );
    expect(screen.getByRole('listitem', { name: 'unused' })).toHaveTextContent(
      '분리된 HEAD',
    );
    expect(screen.getByText(/원격 상태/)).toHaveTextContent(
      '/example/repository',
    );
  });

  it('검색으로 감춰진 정리 대상도 확인창에 전체 건수로 표시하고 취소 시 실행하지 않는다', async () => {
    const user = userEvent.setup();
    vi.spyOn(worktreeCleanupService, 'preview').mockResolvedValue(preview);
    const run = vi
      .spyOn(worktreeCleanupService, 'run')
      .mockResolvedValue(runRecord);
    render(
      <>
        <WorktreeCleanupView />
        <Modal />
      </>,
    );
    await user.click(await screen.findByRole('button', { name: '미리보기' }));
    await user.type(
      await screen.findByRole('searchbox', { name: '폴더 검색' }),
      'CATALOG',
    );
    expect(screen.getByRole('listitem', { name: 'work' })).toBeVisible();
    expect(
      screen.queryByRole('listitem', { name: 'unused' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '지금 정리' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('전체 미리보기 기준 1개');
    expect(dialog).toHaveTextContent('원격 상태');
    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(run).not.toHaveBeenCalled();
  });

  it('오래 걸리는 미리보기를 취소하면 뒤늦게 도착한 응답을 표시하지 않는다', async () => {
    const user = userEvent.setup();
    let finish = (_preview: WorktreeCleanupPreview) => {};
    const first = new Promise<WorktreeCleanupPreview>((resolve) => {
      finish = resolve;
    });
    const request = vi
      .spyOn(worktreeCleanupService, 'preview')
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce({ items: [], staleRepositories: [] });
    render(<WorktreeCleanupView />);
    await user.click(await screen.findByRole('button', { name: '미리보기' }));
    expect(screen.getByRole('button', { name: '지금 정리' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '조회 취소' }));
    expect(request.mock.calls[0][1]?.aborted).toBe(true);
    const trigger = screen.getByRole('button', { name: '미리보기' });
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    await act(async () => {
      finish(preview);
      await first;
    });
    expect(
      await screen.findByText('조회된 작업 폴더가 없습니다.'),
    ).toBeVisible();
    expect(
      screen.queryByRole('listitem', { name: 'broken' }),
    ).not.toBeInTheDocument();
  });

  it('다시 살펴보기에 실패하면 예전 미리보기를 확정 결과로 사용하지 않는다', async () => {
    const user = userEvent.setup();
    vi.spyOn(worktreeCleanupService, 'preview')
      .mockResolvedValueOnce(preview)
      .mockRejectedValueOnce(new Error('저장소에 연결할 수 없습니다'));
    render(
      <>
        <WorktreeCleanupView />
        <Modal />
      </>,
    );
    await user.click(await screen.findByRole('button', { name: '미리보기' }));
    await screen.findByRole('listitem', { name: 'broken' });
    await user.click(screen.getByRole('button', { name: '다시 확인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '저장소에 연결할 수 없습니다',
    );
    expect(
      screen.queryByRole('listitem', { name: 'broken' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '지금 정리' })).toBeDisabled();
  });

  it('지금 정리는 확인을 받은 뒤 시작한다', async () => {
    const user = userEvent.setup();
    const run = vi.spyOn(worktreeCleanupService, 'run').mockResolvedValue({
      ...runRecord,
      id: 'r2',
      status: 'running',
      finishedAt: null,
    });
    render(
      <>
        <WorktreeCleanupView />
        <Modal />
      </>,
    );

    await user.click(await screen.findByRole('button', { name: '지금 정리' }));
    expect(run).not.toHaveBeenCalled();
    expect(
      screen.getByText(/로컬 파일과 복원 방법은 백업으로 남깁니다/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '확인' }));

    await waitFor(() => expect(run).toHaveBeenCalledWith('t1'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      '정리를 시작했습니다',
    );
  });

  it('이력만 실패해도 대상을 유지하고 이력을 따로 다시 읽는다', async () => {
    const user = userEvent.setup();
    vi.mocked(worktreeCleanupService.listRuns)
      .mockRejectedValueOnce(new Error('이력 확인 실패'))
      .mockResolvedValueOnce([runRecord]);
    render(<WorktreeCleanupView />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이력 확인 실패',
    );
    expect(screen.getByRole('heading', { name: target.name })).toBeVisible();
    expect(
      screen.queryByText('아직 실행 기록이 없습니다.'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '이력 다시 시도' }));
    expect(await screen.findByText(runRecord.message)).toBeVisible();
    expect(worktreeCleanupService.getOverview).toHaveBeenCalledTimes(1);
  });

  it('대상 목록 조회 실패를 빈 목록으로 표시하지 않고 보존 이유를 이력에서 보여준다', async () => {
    const user = userEvent.setup();
    vi.mocked(worktreeCleanupService.getOverview).mockRejectedValueOnce(
      new Error('대상 조회 실패'),
    );
    vi.mocked(worktreeCleanupService.listRuns).mockResolvedValueOnce([
      runRecord,
    ]);
    render(<WorktreeCleanupView />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '대상 조회 실패',
    );
    expect(
      screen.queryByText('등록된 정리 대상이 없습니다.'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByText(/남긴 폴더 1개/));
    expect(screen.getByText('미병합')).toBeVisible();
    expect(screen.getByText(/실제 여유 공간 미측정/)).toBeVisible();
  });

  it('다른 실행 기록으로 방금 시작한 정리의 성공을 알리지 않는다', async () => {
    const user = userEvent.setup();
    vi.mocked(worktreeCleanupService.getOverview).mockResolvedValue({
      timeZone: 'Asia/Seoul',
      items: [{ ...target, lastRun: runRecord }],
    });
    vi.spyOn(worktreeCleanupService, 'run').mockResolvedValue({
      ...runRecord,
      id: 'r2',
      status: 'running',
      finishedAt: null,
    });
    render(
      <>
        <WorktreeCleanupView />
        <Modal />
      </>,
    );
    await user.click(await screen.findByRole('button', { name: '지금 정리' }));
    await user.click(screen.getByRole('button', { name: '확인' }));
    await waitFor(() =>
      expect(worktreeCleanupService.getOverview).toHaveBeenCalledTimes(2),
    );
    expect(screen.getByRole('status')).not.toHaveTextContent(runRecord.message);
    expect(screen.getByRole('button', { name: '지금 정리' })).toBeDisabled();
    vi.mocked(worktreeCleanupService.getOverview).mockResolvedValue({
      timeZone: 'Asia/Seoul',
      items: [
        {
          ...target,
          lastRun: { ...runRecord, id: 'r2', message: '이번 정리 완료' },
        },
      ],
    });
    await user.click(screen.getByRole('button', { name: '새로고침' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('이번 정리 완료'),
    );
    expect(screen.getByRole('button', { name: '지금 정리' })).toBeEnabled();
  });

  it('설정이 달라지면 예전 미리보기와 확인창을 닫는다', async () => {
    const user = userEvent.setup();
    vi.spyOn(worktreeCleanupService, 'preview').mockResolvedValue(preview);
    const run = vi
      .spyOn(worktreeCleanupService, 'run')
      .mockResolvedValue(runRecord);
    render(<WorktreeCleanupView />);
    await user.click(await screen.findByRole('button', { name: '미리보기' }));
    await screen.findByRole('listitem', { name: 'broken' });
    await user.click(screen.getByRole('button', { name: '지금 정리' }));
    expect(screen.getByRole('alertdialog')).toBeVisible();
    vi.mocked(worktreeCleanupService.getOverview).mockResolvedValueOnce({
      timeZone: 'Asia/Seoul',
      items: [
        { ...target, keepRecent: 5, updatedAt: '2026-10-23T00:00:00.000Z' },
      ],
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('listitem', { name: 'broken' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/최근 5개/)).toBeVisible();
    expect(run).not.toHaveBeenCalled();
  });

  it('조회 권한만 있으면 미리보기만 보이고 변경 버튼은 없다', async () => {
    signIn([PERMISSIONS.SYSTEM_READ]);
    render(<WorktreeCleanupView />);

    expect(
      await screen.findByRole('button', { name: '미리보기' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '지금 정리' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '대상 추가' }),
    ).not.toBeInTheDocument();
  });

  it('남길 개수를 비우면 0개로 저장하지 않는다', async () => {
    const user = userEvent.setup();
    const update = vi
      .spyOn(worktreeCleanupService, 'updateTarget')
      .mockResolvedValue(target);
    render(<WorktreeCleanupView />);
    await user.click(await screen.findByRole('button', { name: '수정' }));
    const dialog = screen.getByRole('dialog');
    await user.clear(within(dialog).getByLabelText('최근 작업 남길 개수'));
    await user.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(update).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('남길 개수');
    await user.type(within(dialog).getByLabelText('최근 작업 남길 개수'), '0');
    await user.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(update).toHaveBeenCalledWith(
      target.id,
      expect.objectContaining({ keepRecent: 0 }),
    );
  });

  it('새 대상을 기본값으로 등록한다', async () => {
    const user = userEvent.setup();
    const create = vi
      .spyOn(worktreeCleanupService, 'createTarget')
      .mockResolvedValue(target);
    render(<WorktreeCleanupView />);

    await user.click(await screen.findByRole('button', { name: '대상 추가' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('이름'), 'other');
    await user.type(
      within(dialog).getByLabelText('정리 루트'),
      '/home/example/work/.worktrees',
    );
    await user.click(within(dialog).getByRole('button', { name: '대상 추가' }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        name: 'other',
        rootPath: '/home/example/work/.worktrees',
        description: '',
        keepRecent: 3,
        protectUnmerged: true,
        baseRefs: ['origin/dev', 'origin/main', 'origin/master'],
        scheduleTime: '04:30',
        enabled: true,
      }),
    );
  });
});
