import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dashboardService } from '../api/dashboard.service';
import type { MetricPoint } from '../model/dashboard.types';
import { MetricHistoryCard } from './MetricHistoryCard';

const points: MetricPoint[] = [
  { at: '2026-01-01T00:00:00Z', cpu: 0, memory: 12, disk: null },
  { at: '2026-01-01T00:10:00Z', cpu: 45.5, memory: 19, disk: 75 },
  { at: '2026-01-01T00:20:00Z', cpu: 10, memory: 28, disk: 80 },
];

describe('사용률 추이', () => {
  afterEach(() => vi.restoreAllMocks());

  it('빈 기록과 조회 실패를 구분하고 같은 기간을 다시 조회한다', async () => {
    const user = userEvent.setup();
    vi.spyOn(dashboardService, 'getHistory')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([]);
    render(<MetricHistoryCard />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '사용률 기록을 불러오지 못했습니다',
    );
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(
      await screen.findByText('이 기간에 수집된 기록이 없습니다.'),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('시각별 수치에서 측정하지 않은 값과 0을 구별한다', async () => {
    const user = userEvent.setup();
    vi.spyOn(dashboardService, 'getHistory').mockResolvedValue(points);
    render(<MetricHistoryCard />);
    const slider = await screen.findByRole('slider', { name: '기록 시각' });
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('CPU 10%'),
    );
    fireEvent.change(slider, { target: { value: '1' } });
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('CPU 45.5%'),
    );
    fireEvent.change(slider, { target: { value: '0' } });
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('CPU 0%'),
    );
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('디스크 미수집'),
    );
    await user.click(screen.getByRole('button', { name: '최신 기록' }));
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('디스크 80%'),
    );
  });

  it('기간을 바꾸면 이전 기간 그래프와 늦게 온 응답을 표시하지 않는다', async () => {
    const user = userEvent.setup();
    let finish!: (data: MetricPoint[]) => void;
    const slow = new Promise<MetricPoint[]>((resolve) => {
      finish = resolve;
    });
    vi.spyOn(dashboardService, 'getHistory')
      .mockResolvedValueOnce(points)
      .mockReturnValueOnce(slow)
      .mockResolvedValueOnce([]);
    render(<MetricHistoryCard />);
    expect(await screen.findByRole('slider')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '6시간' }));
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '72시간' }));
    await act(async () => {
      finish(points);
      await slow;
    });
    expect(screen.getByText('이 기간에 수집된 기록이 없습니다.')).toBeVisible();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });
});
