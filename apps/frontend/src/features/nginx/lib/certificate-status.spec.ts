import { certificateStatus } from './certificate-status';
describe('인증서 표시 상태', () => {
  it.each([
    [-1, 'expired'],
    [0, 'expiring'],
    [30, 'expiring'],
    [31, 'valid'],
    [undefined, 'unknown'],
    [Number.NaN, 'unknown'],
  ] as const)('남은 일수 %s에 맞는 상태를 보여준다', (daysLeft, status) => {
    expect(
      certificateStatus({ domain: 'demo.example.com', exists: true, daysLeft }),
    ).toBe(status);
  });
  it('인증서가 없으면 만료일 미확인과 구분한다', () => {
    expect(
      certificateStatus({ domain: 'demo.example.com', exists: false }),
    ).toBe('missing');
  });
});
