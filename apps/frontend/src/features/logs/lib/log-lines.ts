import type { LogLevel, LogLevelFilter } from '../model/logs.types';

// eslint-disable-next-line no-control-regex
const ANSI_PATTERN = /\u001b\[[0-9;?]*[A-Za-z]/g;
/** PM2 가 붙인 시각 뒤에 앱이 같은 시각을 한 번 더 찍은 줄 (`시각: 시각 info …`) */
const DOUBLE_TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?)(?::)?\s+\1(?=\s)/;
/**
 * 접속 기록의 응답 코드: `"GET /path HTTP/1.1" 502` 꼴, `status=502` 꼴,
 * 공통 요청 기록 JSON 의 `"status":502`·`"statusCode":502` 꼴 (앱 로거가 JSON 을 한 번 더 감싸 따옴표가 `\"` 로 바뀐 줄 포함)
 */
const ACCESS_STATUS_PATTERN =
  /"[A-Z]+ [^"]* HTTP\/[0-9.]+" (\d{3}) |\bstatus=(\d{3})\b|\\?"status(?:Code)?\\?"\s*:\s*(\d{3})\b/;
const ERROR_LEVEL_PATTERN =
  /\b(?:fatal|panic|emerg|alert|crit(?:ical)?|error|err)\b|\b(?:exception|traceback)\b|"level"\s*:\s*(?:50|60)\b/i;
const WARN_LEVEL_PATTERN = /\bwarn(?:ing)?\b|"level"\s*:\s*40\b/i;
/** 줄 앞쪽만 보고 수준을 고른다. 본문 깊숙이 나온 단어(경로 이름 등)로 색이 바뀌지 않게 한다 */
const LEVEL_SCAN_LENGTH = 160;

/** 터미널 색 코드는 화면에서 깨진 글자로 보이고 검색도 방해해 지운다 */
export function stripAnsi(line: string): string {
  return line.replace(ANSI_PATTERN, '');
}

/** 화면에 보일 모양으로 다듬는다: 색 코드를 지우고 겹친 시각을 하나로 줄인다 */
export function normalizeLogLine(line: string): string {
  return stripAnsi(line).replace(DOUBLE_TIMESTAMP_PATTERN, '$1');
}

export function classifyLogLine(line: string): LogLevel {
  const access = ACCESS_STATUS_PATTERN.exec(line);
  if (access) {
    const status = Number(access[1] ?? access[2] ?? access[3]);
    if (status >= 500) return 'error';
    if (status >= 400) return 'warn';
    return 'info';
  }
  const head = line.slice(0, LEVEL_SCAN_LENGTH);
  if (ERROR_LEVEL_PATTERN.test(head)) return 'error';
  if (WARN_LEVEL_PATTERN.test(head)) return 'warn';
  return 'info';
}

export function matchesLevel(level: LogLevel, filter: LogLevelFilter): boolean {
  if (filter === 'error') return level === 'error';
  if (filter === 'warn') return level !== 'info';
  return true;
}

export interface LogLineView {
  /** 받은 순서 기준 줄 번호 (1부터) */
  number: number;
  text: string;
  level: LogLevel;
}

export interface LogLineSummary {
  lines: LogLineView[];
  errors: number;
  warnings: number;
}

/** 받은 줄을 다듬고 수준을 매긴 뒤 검색어·수준으로 거른다 */
export function buildLogView(
  raw: string[],
  searchTerm: string,
  levelFilter: LogLevelFilter,
): LogLineSummary {
  const needle = searchTerm.trim().toLowerCase();
  let errors = 0;
  let warnings = 0;
  const lines: LogLineView[] = [];
  raw.forEach((value, index) => {
    const text = normalizeLogLine(value);
    const level = classifyLogLine(text);
    if (level === 'error') errors += 1;
    if (level === 'warn') warnings += 1;
    if (!matchesLevel(level, levelFilter)) return;
    if (needle && !text.toLowerCase().includes(needle)) return;
    lines.push({ number: index + 1, text, level });
  });
  return { lines, errors, warnings };
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/** 검색어가 나온 자리를 모두 나눠 돌려준다 (대소문자 무시) */
export function splitHighlights(line: string, term: string): HighlightPart[] {
  const needle = term.trim().toLowerCase();
  if (!needle) return [{ text: line, match: false }];
  const lower = line.toLowerCase();
  const parts: HighlightPart[] = [];
  let cursor = 0;
  let index = lower.indexOf(needle);
  while (index >= 0) {
    if (index > cursor)
      parts.push({ text: line.slice(cursor, index), match: false });
    parts.push({ text: line.slice(index, index + needle.length), match: true });
    cursor = index + needle.length;
    index = lower.indexOf(needle, cursor);
  }
  if (cursor < line.length)
    parts.push({ text: line.slice(cursor), match: false });
  return parts;
}

/** 다운로드 버튼 이름: 받을 줄이 화면에서 어떻게 걸러졌는지 알려 준다 */
export function downloadLabelFor(
  searchTerm: string,
  level: LogLevelFilter,
): string {
  if (searchTerm.trim()) return '검색 결과 다운로드';
  if (level !== 'all') return '거른 로그 다운로드';
  return '로그 다운로드';
}
