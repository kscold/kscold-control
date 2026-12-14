import { createHash } from 'crypto';

// 크기 한도는 서비스 공통 요청 기록 규칙과 같다
const MAX_STRING_LENGTH = 200;
const MAX_ARRAY_ITEMS = 20;
const MAX_OBJECT_KEYS = 50;
const MAX_DEPTH = 5;
/** 본문 한 건이 요청 기록 한 줄에서 차지할 수 있는 최대 글자 수 */
const MAX_BODY_JSON_LENGTH = 2_048;

/** 키 이름에 이 낱말이 들어 있으면 값을 가린다 */
const SENSITIVE_KEY_PARTS = [
  'password',
  'passwd',
  'secret',
  'token',
  'authorization',
  'cookie',
  'apikey',
  'privatekey',
  'credential',
  'cardnumber',
  'cvc',
  'cvv',
  'rrn',
  'ssn',
  'residentnumber',
  'accountnumber',
  'bankaccount',
];
/** 키 이름이 정확히 이것이면 값을 가린다 */
const SENSITIVE_KEYS = new Set([
  'pwd',
  'pin',
  'otp',
  'code',
  'authcode',
  'verificationcode',
  'session',
  'sessionid',
  'setcookie',
  'envfile',
  'encryptedpayload',
  'authtag',
  'iv',
]);
/** 사람을 알아볼 수 있는 값 */
const PERSONAL_KEYS = new Set([
  'phone',
  'phonenumber',
  'mobile',
  'tel',
  'address',
  'birth',
  'birthday',
  'birthdate',
  'realname',
  'fullname',
]);
/** 사용자가 쓴 글이나 설정 본문은 내용 대신 길이만 남긴다 */
const CONTENT_KEYS = new Set([
  'content',
  'text',
  'message',
  'html',
  'markdown',
  'description',
]);
/** 로그인·가입·비밀번호 경로는 본문의 키 이름만 남긴다 */
const AUTH_BODY_PATH =
  /\/auth\/(?:login|register|signup|password|mfa|totp|otp|recovery|reset)(?:\/|$)/;
const REDACTED = '***REDACTED***';

const UPLOAD_SESSION_CREATE_PATH =
  /\/repository\/projects\/[^/]+\/upload-sessions\/?$/;
const UPLOAD_SESSION_BATCH_PATH =
  /\/repository\/projects\/[^/]+\/upload-sessions\/[^/]+\/batches\/\d+\/?$/;

function isSensitiveQueryParameter(key: string): boolean {
  return isSensitiveField(key) || normalizeKey(key) === 'signature';
}

function normalizeKey(key: string): string {
  return key.replace(/[-_]/g, '').toLowerCase();
}

function isSensitiveField(key: string): boolean {
  const normalized = normalizeKey(key);
  return (
    SENSITIVE_KEYS.has(normalized) ||
    SENSITIVE_KEY_PARTS.some((part) => normalized.includes(part))
  );
}

function isEmailField(key: string): boolean {
  return normalizeKey(key).endsWith('email');
}

/** 같은 주소인지만 알 수 있게 짧은 지문으로 바꾼다 (가독의 subjectFingerprint 와 같은 방식) */
function emailFingerprint(value: string): string {
  const digest = createHash('sha256')
    .update(value.trim().toLowerCase())
    .digest('hex');
  return `fp:${digest.slice(0, 12)}`;
}

function sanitizeField(
  key: string,
  value: unknown,
  seen: WeakSet<object>,
  depth: number,
): unknown {
  if (isSensitiveField(key)) return REDACTED;
  const normalized = normalizeKey(key);
  if (PERSONAL_KEYS.has(normalized)) return REDACTED;
  if (typeof value === 'string') {
    if (isEmailField(key) && value.includes('@')) {
      return emailFingerprint(value);
    }
    if (CONTENT_KEYS.has(normalized)) return `[${value.length}자]`;
  }
  return sanitizeValue(value, seen, depth + 1);
}

function truncateString(value: string): string {
  if (value.length <= MAX_STRING_LENGTH) return value;
  return `${value.slice(0, MAX_STRING_LENGTH)}...[${value.length - MAX_STRING_LENGTH} chars omitted]`;
}

function sanitizeValue(
  value: unknown,
  seen: WeakSet<object>,
  depth: number,
): unknown {
  if (typeof value === 'string') return truncateString(value);
  if (!value || typeof value !== 'object') return value;
  if (Buffer.isBuffer(value)) return `[binary ${value.length} bytes omitted]`;
  if (depth >= MAX_DEPTH) return '[maximum log depth reached]';
  if (seen.has(value)) return '[circular reference omitted]';
  seen.add(value);

  if (Array.isArray(value)) {
    const items = value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeValue(item, seen, depth + 1));
    if (value.length > MAX_ARRAY_ITEMS) {
      items.push(`[${value.length - MAX_ARRAY_ITEMS} items omitted]`);
    }
    return items;
  }

  const entries = Object.entries(value);
  const sanitized: Record<string, unknown> = {};
  for (const [key, nestedValue] of entries.slice(0, MAX_OBJECT_KEYS)) {
    sanitized[key] = sanitizeField(key, nestedValue, seen, depth);
  }
  if (entries.length > MAX_OBJECT_KEYS) {
    sanitized.__omittedKeys = entries.length - MAX_OBJECT_KEYS;
  }
  return sanitized;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function summarizeUploadSession(body: unknown): Record<string, unknown> {
  const record = asRecord(body);
  const batches = Array.isArray(record.batches) ? record.batches : [];

  return {
    protocolVersion: record.protocolVersion,
    replace: record.replace,
    totalFiles: record.totalFiles,
    totalBytes: record.totalBytes,
    filteredCount: record.filteredCount,
    batchCount: batches.length,
    manifestDigest: record.manifestDigest,
    manifestFiles: '[file paths and hashes omitted]',
  };
}

function summarizeUploadBatch(body: unknown): Record<string, unknown> {
  const record = asRecord(body);
  const relativePaths = record.relativePaths;

  return {
    multipart: true,
    relativePathCount: Array.isArray(relativePaths)
      ? relativePaths.length
      : relativePaths
        ? 1
        : 0,
    relativePaths: '[file paths omitted]',
    files: '[binary payload omitted]',
  };
}

function summarizeAuthBody(body: unknown): Record<string, unknown> {
  const record = asRecord(body);
  const email = Object.entries(record).find(
    ([key, value]) =>
      isEmailField(key) && typeof value === 'string' && value.includes('@'),
  );
  return {
    fields: Object.keys(record).slice(0, MAX_OBJECT_KEYS),
    ...(email ? { email: emailFingerprint(email[1] as string) } : {}),
  };
}

/** 가린 뒤에도 너무 크면 앞부분만 남겨 요청 기록 한 줄이 커지지 않게 한다 */
function limitBodySize(value: unknown): unknown {
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    return '[본문을 글자로 바꿀 수 없어 생략]';
  }
  if (json === undefined || json.length <= MAX_BODY_JSON_LENGTH) return value;
  return {
    truncated: true,
    length: json.length,
    preview: json.slice(0, MAX_BODY_JSON_LENGTH),
  };
}

export function sanitizeHttpRequestBody(
  body: unknown,
  method: string,
  originalUrl: string,
): unknown {
  const path = originalUrl.split('?', 1)[0];
  if (/\/remote-desktop(?:\/|$)/.test(path)) {
    // 계정·암호와 연결 대상 입력은 검증 실패 시에도 로그에 남기지 않음.
    return { remoteDesktop: '[접속 정보 기록 제외]' };
  }
  if (/\/logs\/frontend-error\/?$/.test(path)) {
    // DTO 검증 전에도 구형 클라이언트의 스택·URL·원문을 절대 기록하지 않음.
    return { diagnostic: '[recorded separately without raw payload]' };
  }
  if (
    method.toUpperCase() === 'POST' &&
    UPLOAD_SESSION_CREATE_PATH.test(path)
  ) {
    return summarizeUploadSession(body);
  }
  if (method.toUpperCase() === 'POST' && UPLOAD_SESSION_BATCH_PATH.test(path)) {
    return summarizeUploadBatch(body);
  }

  if (AUTH_BODY_PATH.test(path)) return summarizeAuthBody(body);

  return limitBodySize(sanitizeValue(body, new WeakSet<object>(), 0));
}

export function sanitizeHttpRequestUrl(originalUrl: string): string {
  try {
    const url = new URL(originalUrl, 'http://localhost');
    for (const key of [...url.searchParams.keys()]) {
      if (isSensitiveQueryParameter(key)) {
        url.searchParams.set(key, '***REDACTED***');
      }
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return originalUrl.replace(
      /([?&][^=&]*(?:password|secret|token|authorization|api[_-]?key|signature)[^=&]*=)[^&]*/gi,
      '$1***REDACTED***',
    );
  }
}
