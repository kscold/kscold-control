import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveNginxContainer } from '../../../common/utils/nginx-container.util';
import type {
  ContainerOutputStream,
  LogServiceDefinition,
  LogServiceSettings,
  LogSourceDefinition,
} from '../../domain/types/log.type';

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const CONTAINER_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const LABEL_MAX_LENGTH = 40;
const OUTPUT_STREAMS: ReadonlyArray<ContainerOutputStream> = [
  'stdout',
  'stderr',
];
const HOST_NGINX_LOG_DIRS = [
  '/opt/homebrew/var/log/nginx',
  '/usr/local/var/log/nginx',
  '/var/log/nginx',
];

/** Control 자신의 로그. 설정과 관계없이 늘 맨 앞에 둔다 */
export const CONTROL_LOG_SERVICE: LogServiceDefinition = {
  id: 'control',
  name: 'Control',
  sources: [
    { id: 'control:out', label: '실행 기록', kind: 'control-out' },
    { id: 'control:err', label: '오류 기록', kind: 'control-err' },
    { id: 'control:http', label: '요청 기록', kind: 'control-http' },
  ],
};

interface RawLogSource {
  id?: unknown;
  label?: unknown;
  type?: unknown;
  container?: unknown;
  path?: unknown;
  stream?: unknown;
  filter?: unknown;
}

interface RawLogService {
  id?: unknown;
  name?: unknown;
  sources?: unknown;
}

function shortText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= LABEL_MAX_LENGTH ? trimmed : null;
}

function safeId(value: unknown): string | null {
  return typeof value === 'string' && ID_PATTERN.test(value) ? value : null;
}

/** 상위 폴더로 올라가는 경로·널 문자는 받지 않는다 */
function hasUnsafeSegment(filePath: string): boolean {
  return filePath.includes('\0') || filePath.split(/[\\/]/).includes('..');
}

/** 컨테이너 안 경로는 리눅스 절대 경로만 받는다 */
function containerPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || hasUnsafeSegment(trimmed)) return null;
  return trimmed;
}

/** 이 컴퓨터의 파일은 절대 경로나 ~/ 로 시작하는 경로만 받는다 */
function hostPath(value: unknown, home: string): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const expanded = trimmed.startsWith('~/')
    ? path.join(home, trimmed.slice(2))
    : trimmed;
  if (!path.isAbsolute(expanded) || hasUnsafeSegment(expanded)) return null;
  return expanded;
}

function parseSource(
  serviceId: string,
  raw: RawLogSource,
  position: number,
  problems: string[],
  home: string,
): LogSourceDefinition | null {
  const where = `${serviceId} 서비스의 ${position}번째 로그`;
  const id = safeId(raw.id);
  const label = shortText(raw.label);
  if (!id || !label) {
    problems.push(
      `${where}: id(영문 소문자·숫자·-)와 label(40자 이내)을 적어 주세요.`,
    );
    return null;
  }
  const sourceId = `${serviceId}:${id}`;

  if (raw.type === 'docker') {
    if (typeof raw.container !== 'string') {
      problems.push(`${where}: container 를 적어 주세요.`);
      return null;
    }
    const container = raw.container.trim();
    if (!CONTAINER_PATTERN.test(container)) {
      problems.push(`${where}: container 이름 형식이 올바르지 않습니다.`);
      return null;
    }
    const source: LogSourceDefinition = {
      id: sourceId,
      label,
      kind: 'docker',
      container,
    };
    if (raw.stream !== undefined) {
      const stream = OUTPUT_STREAMS.find((value) => value === raw.stream);
      if (!stream) {
        problems.push(`${where}: stream 은 stdout 이나 stderr 입니다.`);
        return null;
      }
      source.stream = stream;
    }
    if (raw.filter !== undefined) {
      if (raw.filter !== 'errors') {
        problems.push(`${where}: filter 는 errors 만 쓸 수 있습니다.`);
        return null;
      }
      source.filter = 'errors';
    }
    return source;
  }

  if (raw.type === 'file') {
    if (raw.container === undefined) {
      const filePath = hostPath(raw.path, home);
      if (!filePath) {
        problems.push(`${where}: path 는 절대 경로나 ~/ 로 적어 주세요.`);
        return null;
      }
      return { id: sourceId, label, kind: 'host-file', path: filePath };
    }
    const container =
      typeof raw.container === 'string' ? raw.container.trim() : '';
    const filePath = containerPath(raw.path);
    if (!CONTAINER_PATTERN.test(container) || !filePath) {
      problems.push(
        `${where}: container 이름과 컨테이너 안 절대 경로(path)를 확인해 주세요.`,
      );
      return null;
    }
    return {
      id: sourceId,
      label,
      kind: 'container-file',
      container,
      path: filePath,
    };
  }

  problems.push(`${where}: type 은 docker 나 file 입니다.`);
  return null;
}

function parseServices(
  raw: string | undefined,
  problems: string[],
  home: string,
): LogServiceDefinition[] {
  if (!raw?.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    problems.push('LOG_SOURCES 를 JSON 으로 읽지 못했습니다.');
    return [];
  }
  if (!Array.isArray(parsed)) {
    problems.push('LOG_SOURCES 는 서비스 목록(JSON 배열)이어야 합니다.');
    return [];
  }

  const services: LogServiceDefinition[] = [];
  const seen = new Set([CONTROL_LOG_SERVICE.id]);
  parsed.forEach((entry: RawLogService, index) => {
    const id = safeId(entry?.id);
    const name = shortText(entry?.name);
    if (!id || !name) {
      problems.push(
        `${index + 1}번째 서비스: id(영문 소문자·숫자·-)와 name(40자 이내)을 적어 주세요.`,
      );
      return;
    }
    if (seen.has(id)) {
      problems.push(
        id === CONTROL_LOG_SERVICE.id
          ? 'control 은 Control 자체 로그 이름이라 다른 서비스에 쓸 수 없습니다.'
          : `${id} 서비스가 두 번 적혀 있어 뒤의 것은 건너뜁니다.`,
      );
      return;
    }
    if (!Array.isArray(entry.sources)) {
      problems.push(`${id} 서비스: sources 목록을 적어 주세요.`);
      return;
    }

    const sourceIds = new Set<string>();
    const sources: LogSourceDefinition[] = [];
    entry.sources.forEach((source: RawLogSource, sourceIndex) => {
      const parsedSource = parseSource(
        id,
        source ?? {},
        sourceIndex + 1,
        problems,
        home,
      );
      if (!parsedSource) return;
      if (sourceIds.has(parsedSource.id)) {
        problems.push(`${parsedSource.id} 로그가 두 번 적혀 있습니다.`);
        return;
      }
      sourceIds.add(parsedSource.id);
      sources.push(parsedSource);
    });
    if (!sources.length) {
      problems.push(`${id} 서비스에 읽을 수 있는 로그가 없어 숨깁니다.`);
      return;
    }
    seen.add(id);
    services.push({ id, name, sources });
  });
  return services;
}

/**
 * nginx 를 컨테이너로 띄웠으면 그 출력에서(공식 이미지는 stdout 이 접속 기록, stderr 가 오류 기록),
 * 이 컴퓨터에 깔았으면 로그 파일에서 읽는다.
 */
function nginxService(
  env: NodeJS.ProcessEnv,
  hostFileExists: (filePath: string) => boolean,
): LogServiceDefinition | null {
  const container = resolveNginxContainer(env);
  if (container && CONTAINER_PATTERN.test(container)) {
    return {
      id: 'nginx',
      name: 'Nginx',
      sources: [
        {
          id: 'nginx:access',
          label: '접속 기록',
          kind: 'docker',
          container,
          stream: 'stdout',
        },
        {
          id: 'nginx:error',
          label: '오류 기록',
          kind: 'docker',
          container,
          stream: 'stderr',
        },
      ],
    };
  }
  const directory = HOST_NGINX_LOG_DIRS.find((candidate) =>
    hostFileExists(path.join(candidate, 'access.log')),
  );
  if (!directory) return null;
  return {
    id: 'nginx',
    name: 'Nginx',
    sources: [
      {
        id: 'nginx:access',
        label: '접속 기록',
        kind: 'host-file',
        path: path.join(directory, 'access.log'),
      },
      {
        id: 'nginx:error',
        label: '오류 기록',
        kind: 'host-file',
        path: path.join(directory, 'error.log'),
      },
    ],
  };
}

/**
 * 시스템 로그 화면의 서비스 목록.
 * - Control 자신의 로그는 늘 맨 앞에 둔다.
 * - nginx 는 NGINX_CONTAINER(또는 이 컴퓨터의 nginx 로그 파일)로 자동으로 더한다.
 * - 설치마다 다른 서비스는 .env 의 LOG_SOURCES(JSON 배열)로 더한다. 예:
 *   [{"id":"blog","name":"블로그","sources":[
 *     {"id":"app","label":"전체 출력","type":"docker","container":"my-blog"},
 *     {"id":"errors","label":"오류 줄","type":"docker","container":"my-blog","filter":"errors"},
 *     {"id":"access","label":"접속 기록","type":"file","container":"my-blog","path":"/var/log/blog/access.log"}]}]
 *   docker 는 stream(stdout|stderr)으로 한쪽 출력만, filter(errors)로 오류로 보이는 줄만 고를 수 있다.
 *   type 이 file 이고 container 가 없으면 이 컴퓨터의 파일을 읽는다.
 * 잘못 적은 항목은 건너뛰고 이유를 problems 에 담는다.
 */
export function logServiceSettings(
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
  hostFileExists: (filePath: string) => boolean = existsSync,
): LogServiceSettings {
  const problems: string[] = [];
  const configured = parseServices(env.LOG_SOURCES, problems, home);
  const services: LogServiceDefinition[] = [CONTROL_LOG_SERVICE];
  if (!configured.some((service) => service.id === 'nginx')) {
    const nginx = nginxService(env, hostFileExists);
    if (nginx) services.push(nginx);
  }
  services.push(...configured);
  return { services, problems };
}

/** Docker 로 읽는 로그는 Docker 열람 권한이 있어야 볼 수 있다 */
export function sourceNeedsDocker(source: LogSourceDefinition): boolean {
  return source.kind === 'docker' || source.kind === 'container-file';
}
