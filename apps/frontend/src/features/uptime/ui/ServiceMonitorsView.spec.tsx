import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { useAuthStore } from '@/shared/model';
import { PERMISSIONS } from '@/shared/config/permissions';
import { uptimeService } from '../api/uptime.service';
import type { ServiceMonitor } from '../model/uptime.types';
import { ServiceMonitorsView } from './ServiceMonitorsView';
import { UptimeSummaryCard } from './UptimeSummaryCard';

function monitor(
  id: string,
  fields: Partial<ServiceMonitor> = {},
): ServiceMonitor {
  return {
    id,
    name: id,
    url: `https://${id}.example.com`,
    intervalSeconds: 60,
    enabled: true,
    state: 'up',
    stateChangedAt: new Date().toISOString(),
    lastCheckedAt: new Date().toISOString(),
    uptime24hPercent: 100,
    averageLatencyMs: 120,
    lastError: null,
    recent: [],
    ...fields,
  };
}

function openMonitors(path = '/uptime') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ServiceMonitorsView />
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe('ServiceMonitorsView', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    useAuthStore.setState({
      token: 't',
      user: {
        id: 'u',
        email: 'a@example.com',
        roles: ['admin'],
        permissions: [PERMISSIONS.SYSTEM_READ, PERMISSIONS.SYSTEM_WRITE],
      },
      impersonation: null,
    });
  });

  it('끊긴 곳 수와 주소별 가동률·응답 시간을 보여 준다', async () => {
    vi.spyOn(uptimeService, 'list').mockResolvedValue([
      monitor('blog', {
        name: '블로그',
        state: 'down',
        uptime24hPercent: 98.5,
        lastError: 'HTTP 502',
      }),
    ]);
    openMonitors();
    expect(await screen.findByText('1곳 중 1곳 끊김')).toBeInTheDocument();
    expect(screen.getByText('98.5%')).toBeInTheDocument();
    expect(screen.getByText('120ms')).toBeInTheDocument();
    expect(screen.getByText('마지막 실패: HTTP 502')).toBeInTheDocument();
  });

  it('끊김과 재확인을 먼저 제시하고 감시 중지와 미확인을 정상과 구분한다', async () => {
    vi.spyOn(uptimeService, 'list').mockResolvedValue([
      monitor('shop'),
      monitor('paused', { enabled: false, state: 'down' }),
      monitor('new', { state: 'unknown', lastCheckedAt: null }),
      monitor('api', {
        recent: [{ at: new Date().toISOString(), ok: false, latencyMs: null }],
      }),
      monitor('blog', { state: 'down' }),
    ]);
    openMonitors();
    const rows = await screen.findAllByRole('article');
    expect(
      rows.map((row) => within(row).getByRole('heading').textContent),
    ).toEqual(['blog', 'api', 'new', 'shop', 'paused']);
    for (const [index, label] of [
      '끊김',
      '재확인 중',
      '확인 중',
      '정상',
      '감시 중지',
    ].entries()) {
      expect(within(rows[index]).getByText(label)).toBeInTheDocument();
    }
  });

  it('확인 필요 바로가기에서 이름과 주소를 검색하고 전체 보기로 돌아간다', async () => {
    vi.spyOn(uptimeService, 'list').mockResolvedValue([
      monitor('shop'),
      monitor('new', { state: 'unknown' }),
      monitor('api', { name: '결제', state: 'down' }),
    ]);
    const user = openMonitors('/uptime?status=attention');
    expect(await screen.findAllByRole('article')).toHaveLength(2);
    const input = screen.getByRole('searchbox');
    await user.type(input, 'API.Example');
    expect(screen.getByRole('article')).toHaveTextContent('결제');
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
    expect(screen.getAllByRole('article')).toHaveLength(2);
    await user.type(input, '결제');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await user.type(input, 'x');
    expect(screen.getByText('조건에 맞는 서비스가 없습니다.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '조건 초기화' }));
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(input).toHaveValue('');
    await user.selectOptions(
      screen.getByRole('combobox', { name: '상태' }),
      'down',
    );
    expect(screen.getByRole('article')).toHaveTextContent('결제');
  });

  it('첫 조회 실패는 빈 목록과 구분하고 갱신에 실패하면 지난 결과임을 표시한다', async () => {
    vi.spyOn(uptimeService, 'list')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([monitor('shop')])
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([monitor('shop', { state: 'down' })]);
    const user = openMonitors();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '불러오지 못했습니다',
    );
    expect(screen.queryByText('불러오는 중…')).not.toBeInTheDocument();
    const refresh = screen.getByRole('button', {
      name: '서비스 감시 새로고침',
    });
    await user.click(refresh);
    expect(await screen.findByText('1곳 모두 정상')).toBeInTheDocument();
    await user.click(refresh);
    expect(await screen.findByRole('alert')).toHaveTextContent('이전 결과');
    expect(screen.getByRole('article')).toHaveTextContent('shop');
    expect(screen.queryByText('1곳 모두 정상')).not.toBeInTheDocument();
    await user.click(refresh);
    expect(await screen.findByText('1곳 중 1곳 끊김')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('대시보드에서 미확인 서비스를 정상으로 단정하지 않고 확인 필요 목록으로 연결한다', async () => {
    vi.spyOn(uptimeService, 'list').mockResolvedValue([
      monitor('new', { state: 'unknown' }),
    ]);
    render(
      <MemoryRouter>
        <UptimeSummaryCard />
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: /확인 중/ });
    expect(link).toHaveAttribute('href', '/uptime?status=attention');
    expect(link).not.toHaveTextContent('모두 정상');
  });

  it('읽기 전용 사용자는 추가하거나 지울 수 없다', async () => {
    useAuthStore.setState({
      user: {
        id: 'reader',
        email: 'reader@example.com',
        roles: [],
        permissions: [PERMISSIONS.SYSTEM_READ],
      },
    });
    vi.spyOn(uptimeService, 'list').mockResolvedValue([monitor('docs')]);
    openMonitors();
    expect(await screen.findByRole('article')).toHaveTextContent('docs');
    expect(
      screen.queryByRole('button', { name: /추가|지우기/ }),
    ).not.toBeInTheDocument();
  });

  it('대시보드의 조회 실패를 숨기지 않는다', async () => {
    vi.spyOn(uptimeService, 'list').mockRejectedValue(new Error('offline'));
    render(
      <MemoryRouter>
        <UptimeSummaryCard />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('link', { name: /불러오지 못했습니다/ }),
    ).toHaveAttribute('href', '/uptime');
  });
});
