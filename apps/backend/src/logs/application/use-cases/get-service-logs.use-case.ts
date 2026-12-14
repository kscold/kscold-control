import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  FILE_LOG_READER,
  SERVICE_LOG_READER,
  type ILogReader,
  type IServiceLogReader,
} from '../../domain/repositories/log-reader.repository.interface';
import type {
  LogSourceDefinition,
  ServiceLogRead,
} from '../../domain/types/log.type';
import {
  logServiceSettings,
  sourceNeedsDocker,
} from '../config/log-services.config';

export const SERVICE_LOG_DEFAULT_LINES = 200;
export const SERVICE_LOG_MAX_LINES = 5000;
/**
 * 한쪽 출력이나 오류 줄만 볼 때는 더 많이 읽어야 고른 뒤에도 줄 수가 찬다.
 * docker logs --tail 은 두 출력을 합친 줄 수라, 접속 기록이 많은 nginx 는
 * 2만 줄이어야 오류 기록을 한 시간 남짓 거슬러 볼 수 있다 (2만 줄 읽기 약 0.2초).
 */
const FILTERED_READ_FACTOR = 100;
const FILTERED_READ_MAX_LINES = 50_000;
/** 오류·경고로 보이는 줄 (filter: errors) */
const ERROR_LINE_PATTERN =
  /(?:^|[\s\][|:])(?:error|err|warn|warning|fatal|panic|exception|traceback|failed|denied|critical|crit|emerg|alert)(?:[\s:\][|]|$)/i;

export interface ServiceLogReadRequest {
  sourceId: string;
  lines?: number;
  canReadDocker: boolean;
}

/** 기존 읽기 도구는 실패를 로그 한 줄로 돌려준다. 그 줄을 로그처럼 보이지 않게 오류로 바꾼다 */
const READER_FAILURE_PATTERN =
  /^(?:Error reading logs:|Log file not found:|Container ID is required)/;

function unwrapReaderFailure(logs: string[]): string[] {
  if (logs.length === 1 && READER_FAILURE_PATTERN.test(logs[0])) {
    throw new Error(logs[0]);
  }
  return logs;
}

function clampLines(lines: number | undefined): number {
  if (!lines || !Number.isFinite(lines)) return SERVICE_LOG_DEFAULT_LINES;
  return Math.min(Math.max(Math.floor(lines), 1), SERVICE_LOG_MAX_LINES);
}

function rawErrorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const stderr = (error as { stderr?: unknown }).stderr;
  return typeof stderr === 'string' && stderr.trim()
    ? `${error.message} ${stderr.trim()}`
    : error.message;
}

/** 읽기 실패 원인을 화면에 보일 말로 바꾼다. 원문 경로·명령은 서버 로그에만 남는다 */
function describeReadError(error: unknown): string {
  // execFile 은 시간 제한에 걸리면 프로세스를 죽이고 killed 를 표시한다
  if ((error as { killed?: unknown } | null)?.killed === true)
    return '로그를 읽는 데 너무 오래 걸려 멈췄습니다.';
  const raw = rawErrorText(error);
  if (/ENOENT|No such file|Log file not found/i.test(raw))
    return '로그 파일이 아직 없습니다.';
  if (/No such container/i.test(raw)) return '컨테이너를 찾지 못했습니다.';
  if (/is not running/i.test(raw)) return '컨테이너가 꺼져 있습니다.';
  if (/EACCES|Permission denied/i.test(raw))
    return '로그 파일을 읽을 권한이 없습니다.';
  if (/timed? ?out|ETIMEDOUT/i.test(raw))
    return '로그를 읽는 데 너무 오래 걸려 멈췄습니다.';
  return '로그를 읽지 못했습니다.';
}

/**
 * 서비스별 로그 한 개를 끝에서부터 읽는다 (GET /logs/services/read).
 * 화면은 설정에 적힌 로그 id 만 보내고, 실제 컨테이너·경로는 서버 설정에서 찾는다.
 */
@Injectable()
export class GetServiceLogsUseCase {
  private readonly logger = new Logger(GetServiceLogsUseCase.name);
  /** 실시간으로 3초마다 같은 실패가 나도 서버 로그엔 원인이 바뀔 때만 남긴다 */
  private readonly lastFailure = new Map<string, string>();

  constructor(
    @Inject(FILE_LOG_READER)
    private readonly fileLogReader: ILogReader,
    @Inject(SERVICE_LOG_READER)
    private readonly serviceLogReader: IServiceLogReader,
  ) {}

  async execute(request: ServiceLogReadRequest): Promise<ServiceLogRead> {
    const source = logServiceSettings()
      .services.flatMap((service) => service.sources)
      .find((candidate) => candidate.id === request.sourceId);
    if (!source) {
      throw new NotFoundException('등록되지 않은 로그입니다.');
    }
    if (sourceNeedsDocker(source) && !request.canReadDocker) {
      throw new ForbiddenException('Docker 로그를 볼 권한이 없습니다.');
    }

    const lines = clampLines(request.lines);
    const readAt = new Date().toISOString();
    try {
      const logs = unwrapReaderFailure(await this.read(source, lines));
      this.lastFailure.delete(source.id);
      return { sourceId: source.id, lines, logs, error: null, readAt };
    } catch (error) {
      const raw = rawErrorText(error).slice(0, 500);
      if (this.lastFailure.get(source.id) !== raw) {
        this.lastFailure.set(source.id, raw);
        this.logger.warn(`로그 읽기 실패 (${source.id}): ${raw}`);
      }
      return {
        sourceId: source.id,
        lines,
        logs: [],
        error: describeReadError(error),
        readAt,
      };
    }
  }

  private async read(
    source: LogSourceDefinition,
    lines: number,
  ): Promise<string[]> {
    switch (source.kind) {
      case 'control-out':
        return this.fileLogReader.readLogs(lines, 'backend');
      case 'control-err':
        return this.fileLogReader.readLogs(lines, 'pm2');
      case 'control-http':
        return this.fileLogReader.readLogs(lines, 'http-request');
      case 'docker': {
        const narrowed = Boolean(source.stream || source.filter);
        const tail = narrowed
          ? Math.min(lines * FILTERED_READ_FACTOR, FILTERED_READ_MAX_LINES)
          : lines;
        const output = await this.serviceLogReader.readContainerOutput(
          source.container ?? '',
          tail,
          source.stream,
        );
        const picked = source.filter
          ? output.filter((line) => ERROR_LINE_PATTERN.test(line))
          : output;
        return picked.slice(-lines);
      }
      case 'container-file':
        return this.serviceLogReader.readContainerFile(
          source.container ?? '',
          source.path ?? '',
          lines,
        );
      case 'host-file':
        return this.serviceLogReader.readHostFile(source.path ?? '', lines);
      default:
        return [];
    }
  }
}
