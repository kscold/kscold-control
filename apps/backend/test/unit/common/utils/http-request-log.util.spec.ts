import {
  authKind,
  buildHttpRequestLog,
  hasLoggableBody,
  httpLogLevel,
  requestIdFrom,
  type HttpRequestLogInput,
} from '@/common/utils/http-request-log.util';

const base: HttpRequestLogInput = {
  at: new Date('2026-12-14T08:00:00.000Z'),
  requestId: 'f2b1c3d4e5f60718293a4b5c6d7e8f90',
  method: 'POST',
  url: '/api/docker/containers/abc/restart?force=1',
  route: '/api/docker/containers/:id/restart',
  status: 201,
  durationMs: 12,
  aborted: false,
  ip: '203.0.113.7',
  ipSource: 'x-real-ip',
  userAgent: 'Mozilla/5.0',
  userId: 'user-1',
  auth: 'bearer',
  body: { timeout: 10 },
};

describe('요청 기록 한 줄', () => {
  it('공통 규칙의 키 이름으로 한 줄을 만든다', () => {
    expect(buildHttpRequestLog(base)).toEqual({
      ts: '2026-12-14T08:00:00.000Z',
      level: 'info',
      event: 'http_request',
      service: 'control',
      requestId: 'f2b1c3d4e5f60718293a4b5c6d7e8f90',
      method: 'POST',
      path: '/api/docker/containers/abc/restart',
      route: '/api/docker/containers/:id/restart',
      query: 'force=1',
      status: 201,
      durationMs: 12,
      ip: '203.0.113.7',
      ipSource: 'x-real-ip',
      ua: 'Mozilla/5.0',
      userId: 'user-1',
      auth: 'bearer',
      body: { timeout: 10 },
    });
  });

  it('응답 코드로 수준을 정하고 끊긴 요청은 499 로 남긴다', () => {
    expect(httpLogLevel(200)).toBe('info');
    expect(httpLogLevel(404)).toBe('warn');
    expect(httpLogLevel(502)).toBe('error');
    expect(buildHttpRequestLog({ ...base, aborted: true })).toMatchObject({
      status: 499,
      aborted: true,
      level: 'warn',
    });
  });

  it('문제없이 끝난 헬스 체크·정적 파일은 남기지 않지만 실패는 남긴다', () => {
    const quiet = { ...base, method: 'GET', body: undefined, status: 200 };
    expect(buildHttpRequestLog({ ...quiet, url: '/api/health' })).toBeNull();
    expect(buildHttpRequestLog({ ...quiet, url: '/assets/app.js' })).toBeNull();
    expect(
      buildHttpRequestLog({ ...quiet, url: '/api/health', status: 503 }),
    ).toMatchObject({ level: 'error', status: 503 });
    expect(
      buildHttpRequestLog({ ...quiet, url: '/api/healthy-things' }),
    ).not.toBeNull();
  });

  it('빈 본문과 쿼리는 키를 빼고, 긴 User-Agent 는 자른다', () => {
    const entry = buildHttpRequestLog({
      ...base,
      url: '/api/example',
      body: {},
      userAgent: 'a'.repeat(400),
    });
    expect(entry).not.toHaveProperty('query');
    expect(entry).not.toHaveProperty('body');
    expect(entry?.ua).toHaveLength(256);
  });

  it('nginx 의 요청 ID 는 이어 쓰고 모양이 이상하면 새로 만든다', () => {
    const create = () => 'new-request-id';
    expect(requestIdFrom('f2b1c3d4e5f60718293a4b5c6d7e8f90', create)).toBe(
      'f2b1c3d4e5f60718293a4b5c6d7e8f90',
    );
    expect(requestIdFrom('short', create)).toBe('new-request-id');
    expect(requestIdFrom('bad id\nINJECTED', create)).toBe('new-request-id');
    expect(requestIdFrom(['a', 'b'], create)).toBe('new-request-id');
    expect(requestIdFrom(undefined, create)).toBe('new-request-id');
  });

  it('인증 값은 있었는지만 남기고 본문은 쓰기 요청에만 남긴다', () => {
    expect(authKind({ authorization: 'Bearer secret' })).toBe('bearer');
    expect(authKind({ cookie: 'sid=secret' })).toBe('cookie');
    expect(authKind({})).toBe('none');
    expect(hasLoggableBody('post')).toBe(true);
    expect(hasLoggableBody('GET')).toBe(false);
  });
});
