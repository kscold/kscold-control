import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChoiceInput, TextInput, TextArea, SelectField } from './FormControls';

describe('공통 입력 필드', () => {
  it('각 입력의 이름과 기본값을 유지하고 비활성 값은 전송하지 않는다', async () => {
    const user = userEvent.setup();
    const form = createRef<HTMLFormElement>();
    render(
      <form ref={form}>
        <label>
          대상
          <TextInput name="service" defaultValue="catalog" />
        </label>
        <label>
          종류
          <SelectField name="kind">
            <option value="proxy">프록시</option>
            <option value="service">서비스</option>
          </SelectField>
        </label>
        <label>
          주소
          <TextArea name="route" />
        </label>
        <label>
          중지
          <ChoiceInput name="paused" />
        </label>
        <label>
          제외
          <TextInput name="hidden" disabled defaultValue="hidden" />
        </label>
      </form>,
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: '종류' }),
      'service',
    );
    await user.type(screen.getByLabelText('주소'), '/api/test');
    await user.click(screen.getByRole('checkbox', { name: '중지' }));
    expect(screen.getByLabelText('제외')).toBeDisabled();
    expect(Array.from(new FormData(form.current!).entries())).toEqual([
      ['service', 'catalog'],
      ['kind', 'service'],
      ['route', '/api/test'],
      ['paused', 'on'],
    ]);
  });
  it('참조로 실제 입력을 선택하고 오류 설명과 자동완성 속성을 보존한다', () => {
    const input = createRef<HTMLInputElement>();
    render(
      <>
        <TextInput
          ref={input}
          aria-invalid="true"
          aria-describedby="error"
          type="email"
          autoComplete="username"
          aria-label="이메일"
        />
        <p id="error">형식을 확인하세요</p>
      </>,
    );
    input.current?.focus();
    const email = screen.getByLabelText('이메일');
    expect(email).toHaveFocus();
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription('형식을 확인하세요');
    expect(email).toHaveAttribute('autocomplete', 'username');
  });
  it('라디오 그룹의 키보드 선택과 목록의 다중 선택을 유지한다', async () => {
    const user = userEvent.setup();
    render(
      <>
        <label>
          한 개<ChoiceInput name="scope" type="radio" defaultChecked />
        </label>
        <label>
          전체
          <ChoiceInput name="scope" type="radio" />
        </label>
        <SelectField multiple aria-label="범위">
          <option value="a">A</option>
          <option value="b">B</option>
        </SelectField>
      </>,
    );
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByLabelText('전체')).toBeChecked();
    await user.selectOptions(screen.getByRole('listbox'), ['a', 'b']);
    expect(screen.getByRole('listbox')).toHaveValue(['a', 'b']);
  });
});
