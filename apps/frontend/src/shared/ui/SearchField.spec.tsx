import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchField } from './SearchField';

function SearchExample() {
  const [value, setValue] = useState('검색');
  return <SearchField label="대상 검색" value={value} onChange={setValue} />;
}

describe('SearchField', () => {
  it('한글 조합 중에는 검색어를 유지하고 조합이 끝난 뒤 Escape로 지운다', async () => {
    const user = userEvent.setup();
    render(<SearchExample />);
    const search = screen.getByRole('searchbox', { name: '대상 검색' });
    await user.click(search);
    fireEvent.keyDown(search, { key: 'Escape', isComposing: true });
    expect(search).toHaveValue('검색');
    await user.keyboard('{Escape}');
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('지우기 버튼이 폼을 제출하지 않고 연결된 입력으로 초점을 돌린다', async () => {
    const submit = vi.fn();
    const user = userEvent.setup();
    render(
      <form onSubmit={submit}>
        <SearchExample />
      </form>,
    );
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(submit).not.toHaveBeenCalled();
  });
});
