import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { PERMISSIONS } from '@/shared/config/permissions';
import { useAuthStore, useModalStore } from '@/shared/model';
import { Modal } from '@/shared/ui/Modal';
import { storageService } from '../api/storage.service';
import type { StorageOverview } from '../model/maintenance.types';
import { StorageOverviewView } from './StorageOverviewView';

const GiB = 1024 ** 3;

const overview: StorageOverview = {
  measuredAt: '2026-10-29T01:00:00.000Z',
  host: { totalBytes: 228 * GiB, usedBytes: 214 * GiB, freeBytes: 14 * GiB },
  externalVolumes: [
    {
      name: 'Backup',
      mountPath: '/Volumes/Backup',
      fileSystem: 'apfs',
      readOnly: false,
      totalBytes: 114 * GiB,
      usedBytes: 24 * GiB,
      freeBytes: 90 * GiB,
    },
  ],
  dockerVm: {
    path: '/home/example/vm/datadisk',
    allocatedBytes: 62 * GiB,
    usedBytes: 47 * GiB,
    reclaimableBytes: 15 * GiB,
    heldDeletedBytes: 3 * GiB,
    heldDeletedFiles: 2,
  },
  docker: {
    containers: [
      {
        name: 'app-large',
        image: 'app:2',
        state: 'running',
        writableBytes: 10 * GiB,
        oversized: true,
      },
      {
        name: 'app-small',
        image: 'app:1',
        state: 'running',
        writableBytes: GiB / 4,
        oversized: false,
      },
    ],
    unusedImages: [
      { id: 'cdac329d9115', reference: null, sizeBytes: GiB, uniqueBytes: GiB },
    ],
    unreferencedVolumes: [
      { name: 'old-db', sizeBytes: GiB / 2, project: 'infra' },
    ],
    buildCacheBytes: 0,
  },
  folders: [
    {
      key: 'trash',
      label: '휴지통',
      description: '비우기 전까지 공간을 그대로 차지함',
      path: '/home/example/.Trash',
      sizeBytes: GiB,
    },
    {
      key: 'codex-sessions',
      label: 'Codex 대화 기록',
      description: '',
      path: '/home/example/.codex/sessions',
      sizeBytes: 4 * GiB,
    },
  ],
  warnings: ['VM이 열어 둔 파일: lsof 시간 초과'],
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

function renderView() {
  return render(
    <MemoryRouter>
      <StorageOverviewView />
      <Modal />
    </MemoryRouter>,
  );
}

describe('StorageOverviewView', () => {
  beforeEach(() => {
    signIn([PERMISSIONS.SYSTEM_READ, PERMISSIONS.SYSTEM_WRITE]);
    useModalStore.getState().close();
    vi.spyOn(storageService, 'getOverview').mockResolvedValue(overview);
  });

  afterEach(() => vi.restoreAllMocks());

  it('맥 여유 공간, 돌려줄 수 있는 공간, 커진 컨테이너와 큰 폴더를 보여준다', async () => {
    renderView();

    expect(await screen.findByText('14.0 GiB 남음')).toBeInTheDocument();
    expect(screen.getByText('15.0 GiB')).toBeInTheDocument();
    expect(screen.getByText('3.0 GiB')).toBeInTheDocument();
    expect(screen.getByText('5 GiB 이상 1개')).toBeInTheDocument();
    expect(
      screen.getByText('이름 없는 이미지 cdac329d9115'),
    ).toBeInTheDocument();
    expect(screen.getByText('infra 프로젝트')).toBeInTheDocument();
    expect(
      screen.getByText('VM이 열어 둔 파일: lsof 시간 초과'),
    ).toBeInTheDocument();
    const folders = screen.getAllByText(/Codex 대화 기록|휴지통/);
    expect(folders.map((node) => node.textContent)).toEqual([
      'Codex 대화 기록',
      '휴지통',
    ]);
  });

  it('공간 반환을 확인받은 뒤 실행하고 돌려준 크기를 알려준다', async () => {
    const user = userEvent.setup();
    const trim = vi.spyOn(storageService, 'trimDockerDisk').mockResolvedValue({
      trimmedBytes: 63 * GiB,
      allocatedBeforeBytes: 62 * GiB,
      allocatedAfterBytes: 28 * GiB,
    });
    renderView();

    await user.click(await screen.findByRole('button', { name: '공간 반환' }));
    expect(trim).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '확인' }));

    await waitFor(() => expect(trim).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(/맥에 34.0 GiB를 돌려줬습니다/),
    ).toBeInTheDocument();
  });

  it('실제 디스크 점유량이 줄지 않았다면 반환 성공으로 알리지 않는다', async () => {
    const user = userEvent.setup();
    vi.spyOn(storageService, 'trimDockerDisk').mockResolvedValue({
      trimmedBytes: 30 * GiB,
      allocatedBeforeBytes: 62 * GiB,
      allocatedAfterBytes: 63 * GiB,
    });
    renderView();
    await user.click(await screen.findByRole('button', { name: '공간 반환' }));
    await user.click(screen.getByRole('button', { name: '확인' }));
    expect(
      await screen.findByText(/디스크 사용량이 줄지 않았습니다/),
    ).toHaveTextContent('63.0 GiB');
    expect(screen.queryByText(/돌려줬습니다/)).not.toBeInTheDocument();
  });

  it('조회 권한만 있으면 공간 반환 버튼을 보여주지 않는다', async () => {
    signIn([PERMISSIONS.SYSTEM_READ]);
    renderView();

    await screen.findByText('14.0 GiB 남음');
    expect(
      screen.queryByRole('button', { name: '공간 반환' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Docker 관리' }),
    ).not.toBeInTheDocument();
  });

  it('연결된 USB·외장 디스크와 여유 공간을 보여주고 없거나 못 읽으면 구분해 알린다', async () => {
    const { unmount } = renderView();
    const section = await screen.findByRole('region', {
      name: '연결된 디스크',
    });
    expect(section).toHaveTextContent('Backup');
    expect(section).toHaveTextContent('90.0 GiB 남음');
    expect(section).toHaveTextContent('/Volumes/Backup · apfs');
    unmount();

    vi.mocked(storageService.getOverview).mockResolvedValue({
      ...overview,
      externalVolumes: [],
    });
    const empty = renderView();
    expect(
      await screen.findByText('연결된 USB·외장 디스크 없음'),
    ).toBeInTheDocument();
    empty.unmount();

    vi.mocked(storageService.getOverview).mockResolvedValue({
      ...overview,
      externalVolumes: null,
    });
    renderView();
    expect(
      await screen.findByText('연결된 디스크 확인 불가'),
    ).toBeInTheDocument();
  });

  it('측정 실패와 0을 구분하고 일부 측정값이 빠져도 나머지 결과는 볼 수 있다', async () => {
    vi.mocked(storageService.getOverview).mockResolvedValue({
      ...overview,
      docker: null,
      dockerVm: null,
      folders: [
        { ...overview.folders[0], sizeBytes: null },
        { ...overview.folders[1], sizeBytes: 0 },
      ],
    });
    renderView();

    expect(await screen.findByText('14.0 GiB 남음')).toBeVisible();
    expect(screen.getByText('도커 사용량을 확인할 수 없습니다.')).toBeVisible();
    expect(screen.getByText('0 B')).toBeVisible();
    expect(screen.getByText('미측정')).toBeVisible();
    expect(screen.queryByText('없음')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '공간 반환' }),
    ).not.toBeInTheDocument();
  });

  it('열린 파일 측정 실패를 파일이 없는 것으로 표시하지 않는다', async () => {
    vi.mocked(storageService.getOverview).mockResolvedValue({
      ...overview,
      dockerVm: overview.dockerVm && {
        ...overview.dockerVm,
        heldDeletedBytes: null,
        heldDeletedFiles: 0,
      },
    });
    renderView();
    expect(await screen.findByText('열린 파일 확인 불가')).toBeVisible();
    expect(screen.queryByText('없음')).not.toBeInTheDocument();
  });

  it('경로, 프로젝트, 이미지 ID로 검색하고 항목을 정렬해도 다시 측정하지 않는다', async () => {
    signIn([PERMISSIONS.SYSTEM_READ, PERMISSIONS.DOCKER_READ]);
    const user = userEvent.setup();
    renderView();
    const search = await screen.findByRole('searchbox', {
      name: '사용량 검색',
    });
    expect(screen.getByRole('link', { name: 'Docker 관리' })).toHaveAttribute(
      'href',
      '/docker',
    );
    await user.type(search, '/.CODEx');
    expect(screen.getByText('Codex 대화 기록')).toBeVisible();
    expect(screen.queryByText('휴지통')).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'infra');
    expect(screen.getByText('old-db')).toBeVisible();
    await user.clear(search);
    await user.type(search, 'cdac');
    expect(screen.getByText(/이름 없는 이미지/)).toBeVisible();
    await user.selectOptions(
      screen.getByRole('combobox', { name: '사용량 종류' }),
      '컨테이너',
    );
    expect(screen.getByText('조건에 맞는 항목이 없습니다.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '조건 초기화' }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: '사용량 정렬' }),
      '작은 순',
    );
    expect(screen.getAllByText(/^app-/).map((el) => el.textContent)).toEqual([
      'app-small',
      'app-large',
    ]);
    expect(storageService.getOverview).toHaveBeenCalledTimes(1);
  });

  it('재측정이 실패하면 이전 측정 시각과 검색 조건을 유지하고 재시도로 복구한다', async () => {
    const user = userEvent.setup();
    vi.mocked(storageService.getOverview)
      .mockResolvedValueOnce(overview)
      .mockRejectedValueOnce(new Error('측정 시간 초과'))
      .mockResolvedValueOnce({ ...overview, folders: [] });
    renderView();
    const search = await screen.findByRole('searchbox');
    await user.type(search, '휴지통');
    const reload = screen.getByRole('button', { name: '다시 재기' });
    await user.click(reload);
    expect(await screen.findByRole('alert')).toHaveTextContent('이전 측정값');
    expect(screen.getByRole('alert')).toHaveTextContent('측정 시간 초과');
    expect(screen.getByText('휴지통')).toBeVisible();
    expect(screen.getByText(/마지막 측정/)).toHaveAttribute(
      'datetime',
      overview.measuredAt,
    );
    expect(screen.getByRole('button', { name: '공간 반환' })).toBeDisabled();
    await user.click(reload);
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
    expect(storageService.getOverview).toHaveBeenLastCalledWith(true);
    expect(search).toHaveValue('휴지통');
    expect(screen.queryByText('휴지통')).not.toBeInTheDocument();
  });
});
