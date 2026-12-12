import { act, fireEvent, render, screen } from '@testing-library/react';
import { containerOpsService } from '../api/container-ops.service';
import { ContainerLogsDialog } from './ContainerLogsDialog';

describe('ContainerLogsDialog', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('열면 마지막 300줄 로그를 불러와 보여 준다', async () => {
    const spy = vi
      .spyOn(containerOpsService, 'getLogs')
      .mockResolvedValue('server started\n');
    render(
      <ContainerLogsDialog open dockerId="abc" name="web" onClose={() => {}} />,
    );
    expect(await screen.findByText(/server started/)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith('abc', 300, expect.any(AbortSignal));
  });

  it('실패하면 오류를 보여 준다', async () => {
    vi.spyOn(containerOpsService, 'getLogs').mockRejectedValue(
      new Error('권한이 없습니다'),
    );
    render(
      <ContainerLogsDialog open dockerId="abc" name="web" onClose={() => {}} />,
    );
    expect(await screen.findByText('권한이 없습니다')).toBeInTheDocument();
  });

  it('줄 수가 바뀌었을 때 늦은 응답으로 새 로그를 덮지 않는다', async () => {
    let resolve!: (value: string) => void;
    const slow = new Promise<string>((done) => {
      resolve = done;
    });
    vi.spyOn(containerOpsService, 'getLogs')
      .mockReturnValueOnce(slow)
      .mockResolvedValue('새 범위');
    render(
      <ContainerLogsDialog open dockerId="abc" name="web" onClose={() => {}} />,
    );
    fireEvent.click(screen.getByRole('button', { name: '100줄' }));
    expect(await screen.findByText('새 범위')).toBeInTheDocument();
    await act(async () => {
      resolve('이전 범위');
      await slow;
    });
    expect(screen.queryByText('이전 범위')).toBeNull();
    expect(screen.getByText('새 범위')).toBeInTheDocument();
  });
});
