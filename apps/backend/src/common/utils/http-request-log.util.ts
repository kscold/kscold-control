import type { IncomingHttpHeaders } from 'http';

/**
 * 서비스 공통 요청 기록 한 줄을 만든다.
 * 블로그·가독·포퐁과 같은 키 이름을 써서, 시스템 로그 화면에서 같은 방법으로 찾을 수 있게 한다.
 */

/** nginx 가 넘긴 X-Request-Id 를 이어 쓰되, 아무 값이나 로그에 섞이지 않게 모양을 확인한다 */
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;
/** 문제없이 끝난 헬스 체크·정적 파일 요청은 줄 수만 늘려서 남기지 않는다 */
const QUIET_PATH_PATTERN =
  /^\/(?:api\/)?health(?:\/|$)|^\/assets\/|^\/favicon\.ico$/;
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MAX_QUERY_LENGTH = 512;
const MAX_USER_AGENT_LENGTH = 256;

export type HttpLogLevel = 'info' | 'warn' | 'error';
export type HttpAuthKind = 'bearer' | 'cookie' | 'none';
export type HttpIpSource = 'x-real-ip' | 'socket';

export function requestIdFrom(
  value: string | string[] | undefined,
  create: () => string,
): string {
  return typeof value === 'string' && REQUEST_ID_PATTERN.test(value)
    ? value
    : create();
}

export function httpLogLevel(status: number): HttpLogLevel {
  if (status >= 500) return 'error';
  if (status >= 400) return 'warn';
  return 'info';
}

/** 인증 값이 있었는지만 남긴다. 토큰·쿠키 값은 어떤 경우에도 남기지 않는다 */
export function authKind(headers: IncomingHttpHeaders): HttpAuthKind {
  if (headers.authorization?.trim()) return 'bearer';
  return headers.cookie ? 'cookie' : 'none';
}

export function hasLoggableBody(method: string): boolean {
  return BODY_METHODS.has(method.toUpperCase());
}

export interface HttpRequestLogInput {
  at: Date;
  requestId: string;
  method: string;
  /** 민감한 쿼리 값을 이미 가린 경로와 쿼리 */
  url: string;
  route: string | null;
  status: number;
  durationMs: number;
  /** 응답을 다 보내기 전에 연결이 끊겼는지 */
  aborted: boolean;
  ip: string | null;
  ipSource: HttpIpSource;
  userAgent: string | undefined;
  userId: string | null;
  auth: HttpAuthKind;
  /** 이미 가린 요청 본문 */
  body?: unknown;
}

export interface HttpRequestLogEntry {
  ts: string;
  level: HttpLogLevel;
  event: 'http_request';
  service: 'control';
  requestId: string;
  method: string;
  path: string;
  route: string | null;
  query?: string;
  status: number;
  aborted?: true;
  durationMs: number;
  ip: string | null;
  ipSource: HttpIpSource;
  ua: string | null;
  userId: string | null;
  auth: HttpAuthKind;
  body?: unknown;
}

function isEmptyObject(value: unknown): boolean {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0
  );
}

/** 남길 필요가 없는 요청이면 null */
export function buildHttpRequestLog(
  input: HttpRequestLogInput,
): HttpRequestLogEntry | null {
  const queryStart = input.url.indexOf('?');
  const path = queryStart === -1 ? input.url : input.url.slice(0, queryStart);
  // 클라이언트가 먼저 끊은 요청은 nginx 와 같은 499 로 남긴다
  const status = input.aborted ? 499 : input.status;
  if (status < 400 && QUIET_PATH_PATTERN.test(path)) return null;

  const query =
    queryStart === -1
      ? ''
      : input.url.slice(queryStart + 1, queryStart + 1 + MAX_QUERY_LENGTH);
  const hasBody = input.body !== undefined && !isEmptyObject(input.body);

  return {
    ts: input.at.toISOString(),
    level: httpLogLevel(status),
    event: 'http_request',
    service: 'control',
    requestId: input.requestId,
    method: input.method,
    path,
    route: input.route,
    ...(query ? { query } : {}),
    status,
    ...(input.aborted ? { aborted: true as const } : {}),
    durationMs: input.durationMs,
    ip: input.ip,
    ipSource: input.ipSource,
    ua: input.userAgent?.slice(0, MAX_USER_AGENT_LENGTH) || null,
    userId: input.userId,
    auth: input.auth,
    ...(hasBody ? { body: input.body } : {}),
  };
}
