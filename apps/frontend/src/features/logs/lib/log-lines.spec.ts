import {
  buildLogView,
  downloadLabelFor,
  classifyLogLine,
  normalizeLogLine,
  splitHighlights,
} from './log-lines';

describe('로그 줄 다듬기', () => {
  it('PM2 가 붙인 시각과 앱이 찍은 같은 시각을 하나로 줄인다', () => {
    expect(
      normalizeLogLine(
        '2026-12-14 15:29:08: 2026-12-14 15:29:08 info [RouterExplorer] Mapped',
      ),
    ).toBe('2026-12-14 15:29:08 info [RouterExplorer] Mapped');
  });

  it('시각이 다르거나 한 번만 있으면 그대로 둔다', () => {
    const different =
      '2026-12-14 15:29:08: 2026-12-14 15:29:09 info [Nest] started';
    expect(normalizeLogLine(different)).toBe(different);
    expect(normalizeLogLine('2026-12-14 15:29:08 info ok')).toBe(
      '2026-12-14 15:29:08 info ok',
    );
  });

  it('색 코드를 지운다', () => {
    expect(normalizeLogLine('\u001b[31merror\u001b[39m boom')).toBe(
      'error boom',
    );
  });
});

describe('로그 수준 고르기', () => {
  it.each([
    ['2026-12-14 15:29:08 error [Api] failed', 'error'],
    ['[Nest] 1  - ERROR [ExceptionsHandler] boom', 'error'],
    ['Traceback (most recent call last):', 'error'],
    ['{"level":50,"msg":"db down"}', 'error'],
    ['2026/12/14 15:29:08 [crit] 1#1: open() failed', 'error'],
    ['2026-12-14 WARN slow query', 'warn'],
    ['{"level":"warning","msg":"retry"}', 'warn'],
    ['2026-12-14 15:29:08 info [Nest] started', 'info'],
  ])('%s → %s', (line, level) => {
    expect(classifyLogLine(line)).toBe(level);
  });

  it('접속 기록은 경로 이름이 아니라 응답 코드로 고른다', () => {
    const line = (status: number) =>
      `203.0.113.5 - - [14/Dec/2026:15:29:08 +0900] "POST /api/logs/frontend-error HTTP/1.1" ${status} 12 "-" "Mozilla"`;
    expect(classifyLogLine(line(201))).toBe('info');
    expect(classifyLogLine(line(404))).toBe('warn');
    expect(classifyLogLine(line(502))).toBe('error');
  });

  it('key=value 접속 기록도 status 값으로 고른다', () => {
    const line = (status: number) =>
      `2026-12-14T07:04:29+00:00 request_id=abc host=example.com method=GET uri=/api/errors status=${status} bytes=50`;
    expect(classifyLogLine(line(200))).toBe('info');
    expect(classifyLogLine(line(429))).toBe('warn');
    expect(classifyLogLine(line(503))).toBe('error');
  });

  it('공통 요청 기록 JSON 은 응답 코드로 고른다', () => {
    const line = (status: number, path = '/api/posts') =>
      `{"ts":"2026-12-14T08:00:00.000Z","level":"info","event":"http_request","path":"${path}","status":${status},"ip":"203.0.113.7"}`;
    expect(classifyLogLine(line(200, '/api/error-reports'))).toBe('info');
    expect(classifyLogLine(line(404))).toBe('warn');
    expect(classifyLogLine(line(500))).toBe('error');
    const wrapped =
      '2026-12-14T06:49:57: {"level":"info","message":"{\\"event\\":\\"http_request\\",\\"statusCode\\":404,\\"durationMs\\":5}"}';
    expect(classifyLogLine(wrapped)).toBe('warn');
  });

  it('줄 앞쪽에 없는 단어로는 색을 바꾸지 않는다', () => {
    expect(classifyLogLine(`info ${'x'.repeat(200)} error`)).toBe('info');
  });
});

describe('로그 보기 만들기', () => {
  const raw = [
    'info started',
    'warn slow',
    'error failed to connect',
    'info Connected',
  ];

  it('수준과 검색어로 거르고 줄 번호는 받은 순서를 유지한다', () => {
    const errorsOnly = buildLogView(raw, '', 'error');
    expect(errorsOnly.lines).toEqual([
      { number: 3, text: 'error failed to connect', level: 'error' },
    ]);
    expect(errorsOnly).toMatchObject({ errors: 1, warnings: 1 });
    expect(buildLogView(raw, '', 'warn').lines.map((l) => l.number)).toEqual([
      2, 3,
    ]);
    expect(
      buildLogView(raw, 'CONNECT', 'all').lines.map((l) => l.number),
    ).toEqual([3, 4]);
  });
});

describe('검색어 강조', () => {
  it('대소문자와 관계없이 나온 자리를 모두 나눈다', () => {
    expect(splitHighlights('Error then error', 'error')).toEqual([
      { text: 'Error', match: true },
      { text: ' then ', match: false },
      { text: 'error', match: true },
    ]);
  });

  it('검색어가 비면 한 덩어리로 돌려준다', () => {
    expect(splitHighlights('plain', '  ')).toEqual([
      { text: 'plain', match: false },
    ]);
  });
});

describe('다운로드 버튼 이름', () => {
  it('검색어가 있으면 검색 결과, 수준만 고르면 거른 로그라고 알려 준다', () => {
    expect(downloadLabelFor('', 'all')).toBe('로그 다운로드');
    expect(downloadLabelFor('  ', 'all')).toBe('로그 다운로드');
    expect(downloadLabelFor('', 'error')).toBe('거른 로그 다운로드');
    expect(downloadLabelFor('timeout', 'warn')).toBe('검색 결과 다운로드');
  });
});
