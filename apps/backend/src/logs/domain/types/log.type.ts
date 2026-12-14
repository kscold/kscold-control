export type LogType =
  'backend' | 'nginx-access' | 'nginx-error' | 'docker' | 'pm2';

export type DockerLogFilter = 'all' | 'errors' | 'nginx-access' | 'nginx-error';

export interface Pm2LogResult {
  out: string[];
  error: string[];
}

/** 컨테이너 역할 — 로그 화면의 정렬·즐겨찾기 기준으로 쓰인다 */
export type DockerContainerRole = 'infra' | 'app';

export interface DockerContainerSummary {
  id: string;
  name: string;
  status: string;
  /**
   * 인프라(nginx·DB 등) 인지 애플리케이션인지.
   * 프론트가 이름 목록을 하드코딩하지 않도록 서버가 분류해서 내려준다.
   */
  role: DockerContainerRole;
}

export interface DockerLogReadOptions {
  containerId?: string;
  containerName?: string;
  tail?: number | 'all';
  timestamps?: boolean;
  since?: string;
  until?: string;
  filter?: DockerLogFilter;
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

export interface NginxStatus {
  running: boolean;
  version?: string;
}

export interface SystemInfo {
  hostname: string;
  uptime: string;
  memory: string;
}

/** 서비스별 로그 화면에서 한 로그를 어디서 읽는지 */
export type LogSourceKind =
  | 'control-out'
  | 'control-err'
  | 'control-http'
  | 'docker'
  | 'container-file'
  | 'host-file';

export interface LogSourceDefinition {
  /** `<서비스 id>:<로그 id>`. 화면은 이 값으로만 요청하고 컨테이너·경로는 서버에만 둔다 */
  id: string;
  label: string;
  kind: LogSourceKind;
  container?: string;
  path?: string;
  /** 컨테이너 출력 중 한쪽만 볼 때 (nginx 는 stdout 이 접속 기록, stderr 가 오류 기록) */
  stream?: ContainerOutputStream;
  /** 오류·경고로 보이는 줄만 고른다 */
  filter?: 'errors';
}

export type ContainerOutputStream = 'stdout' | 'stderr';

export interface LogServiceDefinition {
  id: string;
  name: string;
  sources: LogSourceDefinition[];
}

export interface LogServiceSettings {
  services: LogServiceDefinition[];
  /** 설정에서 건너뛴 항목. 화면에 그대로 보여 준다 */
  problems: string[];
}

/** 화면에 내려 주는 모양. 컨테이너 이름·파일 경로는 빼고 읽는 방식만 알려 준다 */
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

export interface ServiceLogRead {
  sourceId: string;
  lines: number;
  logs: string[];
  /** 읽지 못했을 때 사람이 읽을 이유. 읽었으면 null */
  error: string | null;
  readAt: string;
}
