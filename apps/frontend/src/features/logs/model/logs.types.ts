export type LogType =
  'backend' | 'pm2' | 'nginx-access' | 'nginx-error' | 'docker';

export type LogLineCount = number | 'all';
export type DockerLogSince =
  'none' | '15m' | '1h' | '6h' | '24h' | '168h' | 'custom';
export type DockerLogFilter = 'all' | 'errors' | 'nginx-access' | 'nginx-error';

/** 컨테이너 역할 — 서버가 분류해서 내려준다 */
export type DockerContainerRole = 'infra' | 'app';

export interface DockerContainer {
  id: string;
  name: string;
  status: string;
  role?: DockerContainerRole;
}

export interface DockerLogArchiveSource {
  id: string;
  label: string;
  type: 'current' | 'rotated';
  path: string;
  size: number;
  modifiedAt: string;
  compressed: boolean;
}

/** 서버가 알려 주는 로그 읽는 방식 — 화면에서 출처 설명에만 쓴다 */
export type LogSourceKind =
  | 'control-out'
  | 'control-err'
  | 'control-http'
  | 'docker'
  | 'container-file'
  | 'host-file';

export interface LogSourceSummary {
  id: string;
  label: string;
  kind: LogSourceKind;
}

export interface LogServiceSummary {
  id: string;
  name: string;
  sources: LogSourceSummary[];
}

export interface LogServiceList {
  services: LogServiceSummary[];
  problems: string[];
}

export interface ServiceLogRead {
  sourceId: string;
  lines: number;
  logs: string[];
  error: string | null;
  readAt: string;
}

export type LogLevel = 'error' | 'warn' | 'info';
export type LogLevelFilter = 'all' | 'warn' | 'error';
