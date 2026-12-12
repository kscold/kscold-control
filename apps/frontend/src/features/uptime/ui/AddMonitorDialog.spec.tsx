import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { uptimeService } from '../api/uptime.service';
import { AddMonitorDialog } from './AddMonitorDialog';

describe('감시 대상 추가', () => {
  afterEach(() => vi.restoreAllMocks());

  it('공백 이름과 계정이 포함된 주소를 전송하지 않는다', async () => {
    const user = userEvent.setup();
    const create = vi.spyOn(uptimeService, 'create').mockResolvedValue();
    render(<AddMonitorDialog open onClose={vi.fn()} onAdded={vi.fn()} />);
    await user.type(screen.getByLabelText('이름'), '   ');
    await user.type(screen.getByLabelText('주소'), 'example.com');
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getByRole('alert')).toHaveTextContent('이름');
    await user.type(screen.getByLabelText('이름'), '문서');
    await user.clear(screen.getByLabelText('주소'));
    await user.type(screen.getByLabelText('주소'), 'https://user@example.com');
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getByRole('alert')).toHaveTextContent('주소');
    expect(create).not.toHaveBeenCalled();
  });

  it('실패하면 입력값을 보존하고 저장 도중에는 취소와 중복 제출을 막는다', async () => {
    const user = userEvent.setup();
    const onAdded = vi.fn();
    const onClose = vi.fn();
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const create = vi
      .spyOn(uptimeService, 'create')
      .mockRejectedValueOnce(new Error('offline'))
      .mockReturnValueOnce(pending);
    render(<AddMonitorDialog open onClose={onClose} onAdded={onAdded} />);
    await user.type(screen.getByLabelText('이름'), '  문서  ');
    await user.type(screen.getByLabelText('주소'), 'docs.example.com');
    await user.click(screen.getByRole('button', { name: '5분' }));
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getByRole('alert')).toHaveTextContent('추가하지 못했습니다');
    expect(screen.getByLabelText('주소')).toHaveValue(
      'https://docs.example.com',
    );
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getByRole('button', { name: '취소' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '확인 중…' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(create).toHaveBeenLastCalledWith({
      name: '문서',
      url: 'https://docs.example.com',
      intervalSeconds: 300,
    });
    await act(async () => {
      finish();
      await pending;
    });
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
