import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { dashboardService } from '@/features/dashboard/api/dashboard.service';
import { uptimeService } from '@/features/uptime/api/uptime.service';
import { useAuthStore } from '@/shared/model';
import { PERMISSIONS } from '@/shared/config/permissions';
import { DashboardPage } from './DashboardPage';

function openDashboard(systemRead: boolean) {
  useAuthStore.setState({
    user: {
      id: 'read',
      email: 'reader@example.com',
      roles: [],
      permissions: systemRead
        ? [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.SYSTEM_READ]
        : [PERMISSIONS.DASHBOARD_READ],
    },
  });
  const offline = new Error('offline');
  const info = vi
    .spyOn(dashboardService, 'getSystemInfo')
    .mockRejectedValue(offline);
  const live = vi
    .spyOn(dashboardService, 'getLiveStats')
    .mockRejectedValue(offline);
  const containers = vi
    .spyOn(dashboardService, 'getContainerSummary')
    .mockRejectedValue(offline);
  const history = vi
    .spyOn(dashboardService, 'getHistory')
    .mockResolvedValue([]);
  const paths = vi
    .spyOn(dashboardService, 'getRemoteAccess')
    .mockResolvedValue([]);
  const monitors = vi.spyOn(uptimeService, 'list').mockResolvedValue([]);
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
  return { info, live, containers, history, paths, monitors };
}

describe('대시보드', () => {
  afterEach(() => vi.restoreAllMocks());

  it('선택한 기간을 유지하면서 모든 영역을 함께 새로고침한다', async () => {
    const user = userEvent.setup();
    const services = openDashboard(true);
    await user.click(await screen.findByRole('button', { name: '6시간' }));
    await waitFor(() => expect(services.history).toHaveBeenCalledTimes(2));
    vi.clearAllMocks();
    await user.click(screen.getByRole('button', { name: '대시보드 새로고침' }));
    await waitFor(() => {
      for (const service of Object.values(services))
        expect(service).toHaveBeenCalledTimes(1);
    });
    expect(services.history.mock.calls[0][0]).toBe(6);
  });

  it('시스템 읽기 권한 없이는 감시 목록을 요청하지 않으며 통계 실패를 표시한다', async () => {
    const { monitors } = openDashboard(false);
    expect(
      await screen.findByText(/시스템 정보를 불러오지 못했습니다/),
    ).toBeVisible();
    expect(monitors).not.toHaveBeenCalled();
    expect(screen.queryByText('확인 중')).not.toBeInTheDocument();
    expect(screen.getByText(/CPU·메모리/)).toBeVisible();
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument();
  });
});
