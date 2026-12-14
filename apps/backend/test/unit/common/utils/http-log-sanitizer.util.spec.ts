import {
  sanitizeHttpRequestBody,
  sanitizeHttpRequestUrl,
} from '@/common/utils/http-log-sanitizer.util';

describe('sanitizeHttpRequestBody', () => {
  it('대용량 업로드 매니페스트는 통계만 남기고 경로와 해시를 생략한다', () => {
    const result = sanitizeHttpRequestBody(
      {
        protocolVersion: 2,
        replace: true,
        totalFiles: 2,
        totalBytes: 30,
        filteredCount: 4,
        manifestDigest: `sha256:${'a'.repeat(64)}`,
        batches: [
          {
            index: 0,
            files: [
              {
                relativePath: 'private/customer-list.csv',
                size: 30,
                sha256: 'b'.repeat(64),
              },
            ],
          },
        ],
      },
      'POST',
      '/api/repository/projects/project-a/upload-sessions',
    );

    expect(result).toEqual({
      protocolVersion: 2,
      replace: true,
      totalFiles: 2,
      totalBytes: 30,
      filteredCount: 4,
      batchCount: 1,
      manifestDigest: `sha256:${'a'.repeat(64)}`,
      manifestFiles: '[file paths and hashes omitted]',
    });
    expect(JSON.stringify(result)).not.toContain('customer-list.csv');
    expect(JSON.stringify(result)).not.toContain('b'.repeat(64));
  });

  it('멀티파트 배치는 파일 경로와 바이너리 대신 개수만 남긴다', () => {
    expect(
      sanitizeHttpRequestBody(
        { relativePaths: ['src/a.ts', 'src/b.ts'] },
        'POST',
        '/api/repository/projects/project-a/upload-sessions/session-a/batches/0',
      ),
    ).toEqual({
      multipart: true,
      relativePathCount: 2,
      relativePaths: '[file paths omitted]',
      files: '[binary payload omitted]',
    });
  });

  it('일반 요청의 중첩 민감값과 바이너리를 마스킹한다', () => {
    const result = sanitizeHttpRequestBody(
      {
        email: 'developer@example.com',
        newPassword: 'never-log-this',
        nested: {
          clientSecret: 'also-secret',
          payload: Buffer.from('binary'),
        },
      },
      'PATCH',
      '/api/users/me',
    );

    expect(result).toEqual({
      email: expect.stringMatching(/^fp:[0-9a-f]{12}$/),
      newPassword: '***REDACTED***',
      nested: {
        clientSecret: '***REDACTED***',
        payload: '[binary 6 bytes omitted]',
      },
    });
  });

  it('큰 배열과 문자열을 제한해 로그 한 건의 크기를 통제한다', () => {
    const result = sanitizeHttpRequestBody(
      {
        items: Array.from({ length: 30 }, (_, index) => index),
        note: 'x'.repeat(3_000),
      },
      'POST',
      '/api/example',
    ) as { items: unknown[]; note: string };

    expect(result.items).toHaveLength(21);
    expect(result.items.at(-1)).toBe('[10 items omitted]');
    expect(result.note.length).toBeLessThan(260);
    expect(result.note).toContain('chars omitted');
  });

  it('공통 규칙의 민감한 키와 개인정보는 값을 남기지 않는다', () => {
    const result = sanitizeHttpRequestBody(
      {
        code: '123456',
        otp: '999999',
        card_number: '4111111111111111',
        api_key: 'raw-api-key',
        residentNumber: '900101-1234567',
        phone: '010-1234-5678',
        address: '서울시 어딘가',
        postalCode: '06236',
        title: '안녕하세요',
      },
      'POST',
      '/api/example',
    );

    expect(result).toEqual({
      code: '***REDACTED***',
      otp: '***REDACTED***',
      card_number: '***REDACTED***',
      api_key: '***REDACTED***',
      residentNumber: '***REDACTED***',
      phone: '***REDACTED***',
      address: '***REDACTED***',
      postalCode: '06236',
      title: '안녕하세요',
    });
  });

  it('이메일은 같은 주소인지만 알 수 있는 지문으로 바꾼다', () => {
    const first = sanitizeHttpRequestBody(
      { email: 'Someone@Example.com' },
      'POST',
      '/api/example',
    ) as { email: string };
    const second = sanitizeHttpRequestBody(
      { contactEmail: ' someone@example.com ' },
      'POST',
      '/api/example',
    ) as { contactEmail: string };

    expect(first.email).toMatch(/^fp:[0-9a-f]{12}$/);
    expect(second.contactEmail).toBe(first.email);
    expect(JSON.stringify(first)).not.toContain('example.com');
  });

  it('사용자가 쓴 글과 설정 본문은 길이만 남긴다', () => {
    const result = sanitizeHttpRequestBody(
      { content: 'server { listen 80; }', message: '안녕' },
      'PUT',
      '/api/nginx/sites/example',
    );

    expect(result).toEqual({ content: '[21자]', message: '[2자]' });
  });

  it('로그인·비밀번호 경로는 본문의 키 이름과 이메일 지문만 남긴다', () => {
    const result = sanitizeHttpRequestBody(
      {
        email: 'admin@example.com',
        password: 'never-log-this',
        rememberDevice: true,
      },
      'POST',
      '/api/auth/login',
    );

    expect(result).toEqual({
      fields: ['email', 'password', 'rememberDevice'],
      email: expect.stringMatching(/^fp:[0-9a-f]{12}$/),
    });
    expect(JSON.stringify(result)).not.toContain('never-log-this');
  });

  it('가린 뒤에도 큰 본문은 앞부분만 남긴다', () => {
    const result = sanitizeHttpRequestBody(
      {
        rows: Array.from({ length: 20 }, (_, index) => ({
          name: `row-${index}`,
          value: 'v'.repeat(150),
        })),
      },
      'POST',
      '/api/example',
    ) as { truncated: boolean; length: number; preview: string };

    expect(result.truncated).toBe(true);
    expect(result.length).toBeGreaterThan(2_048);
    expect(result.preview).toHaveLength(2_048);
  });

  it('URL의 인증 관련 쿼리 값은 에러 로그에서도 노출하지 않는다', () => {
    const result = sanitizeHttpRequestUrl(
      '/api/callback?limit=20&access_token=raw-token&client_secret=raw-secret&signature=raw-signature',
    );

    expect(result).toContain('limit=20');
    expect(result).not.toContain('raw-token');
    expect(result).not.toContain('raw-secret');
    expect(result).not.toContain('raw-signature');
    expect(result.match(/REDACTED/g)).toHaveLength(3);
  });

  it('쿼리도 본문과 같은 키 규칙으로 가린다', () => {
    const result = sanitizeHttpRequestUrl(
      '/api/auth/callback?code=raw-code&state=keep-me&session_id=raw-session',
    );

    expect(result).toContain('state=keep-me');
    expect(result).not.toContain('raw-code');
    expect(result).not.toContain('raw-session');
  });
});
