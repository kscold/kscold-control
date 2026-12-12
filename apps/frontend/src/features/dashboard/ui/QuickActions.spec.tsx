import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PERMISSIONS } from '@/shared/config/permissions';
import { useAuthStore } from '@/shared/model';
import { QuickActions } from './QuickActions';

describe('QuickActions', () => {
  beforeEach(() => {
    useAuthStore.setState({
      token: 'test-token',
      user: {
        id: 'key-manager-user',
        email: 'developer@example.com',
        roles: ['key_manager'],
        permissions: [
          PERMISSIONS.DASHBOARD_READ,
          PERMISSIONS.SECRETS_READ,
          PERMISSIONS.SECRETS_REVEAL,
          PERMISSIONS.SECRETS_WRITE,
          PERMISSIONS.SECRETS_DEPLOY,
        ],
      },
      isValidating: false,
    });
  });

  it('키 관리자에게 허용된 운영 키 액션만 보여준다', () => {
    render(
      <MemoryRouter>
        <QuickActions />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: '운영 키 관리' })).toHaveAttribute(
      'href',
      '/keys',
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('시스템을 읽을 수 있으면 감시 목록과 로그로 바로 이동할 수 있다', () => {
    useAuthStore.setState({
      user: {
        id: 'viewer',
        email: 'viewer@example.com',
        roles: [],
        permissions: [PERMISSIONS.SYSTEM_READ],
      },
    });
    render(
      <MemoryRouter>
        <QuickActions />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: '서비스 감시' })).toHaveAttribute(
      'href',
      '/uptime',
    );
    expect(screen.getByRole('link', { name: '시스템 로그' })).toHaveAttribute(
      'href',
      '/logs',
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
