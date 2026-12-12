import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MarkdownRenderer } from './MarkdownRenderer';
import { CopyTextButton } from './CopyTextButton';

describe('채팅 코드 복사', () => {
  afterEach(() => vi.restoreAllMocks());

  it('값이 바뀌면 늦은 복사 완료를 새 항목의 결과로 표시하지 않는다', async () => {
    const user = userEvent.setup();
    let finish = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.spyOn(navigator.clipboard, 'writeText').mockReturnValueOnce(pending);
    const { rerender } = render(
      <CopyTextButton text="first" label="값 복사" />,
    );
    await user.click(screen.getByRole('button'));
    rerender(<CopyTextButton text="second" label="값 복사" />);
    await act(async () => {
      finish();
      await pending;
    });
    expect(screen.getByRole('button')).toBeEnabled();
    expect(screen.queryByText('복사됨')).not.toBeInTheDocument();
  });

  it('쓰기 완료 전에 성공을 표시하지 않고 같은 내용을 중복 요청하지 않는다', async () => {
    const user = userEvent.setup();
    let finish = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const write = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockReturnValue(pending);
    render(<MarkdownRenderer content={'~~~ts\nconst demo = 1;\n~~~'} />);
    const button = screen.getByRole('button', { name: /복사/ });
    await user.click(button);
    expect(write).toHaveBeenCalledWith('const demo = 1;');
    expect(screen.queryByText('복사됨')).not.toBeInTheDocument();
    expect(button).toBeDisabled();
    await user.click(button);
    expect(write).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await pending;
    });
    expect(await screen.findByRole('status')).toHaveTextContent('복사됨');
    expect(button).toBeEnabled();
  });

  it('거부된 복사는 실패로 안내하고 같은 버튼에서 다시 시도할 수 있다', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValueOnce(new Error('denied'))
      .mockResolvedValueOnce();
    render(<MarkdownRenderer content={'~~~\nexample\n~~~'} />);
    const button = screen.getByRole('button', { name: /복사/ });
    await user.click(button);
    expect(await screen.findByRole('status')).toHaveTextContent('복사 실패');
    await user.click(button);
    expect(await screen.findByRole('status')).toHaveTextContent('복사됨');
  });
});
