import { Injectable } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readLastLines } from '../../../common/utils/read-last-lines.util';
import type { IServiceLogReader } from '../../domain/repositories/log-reader.repository.interface';
import type { ContainerOutputStream } from '../../domain/types/log.type';

const execFileAsync = promisify(execFile);
const DOCKER_MAX_BUFFER = 50 * 1024 * 1024;
const DOCKER_TIMEOUT_MS = 30_000;
/** `docker logs --timestamps` 가 줄 앞에 붙이는 시각 */
const DOCKER_TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z) /;

function dockerEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DOCKER_HOST: process.env.DOCKER_HOST || 'unix:///var/run/docker.sock',
  };
}

function nonEmptyLines(text: string): string[] {
  return text.split('\n').filter((line) => line.trim());
}

function timestampOf(line: string): number {
  const match = DOCKER_TIMESTAMP_PATTERN.exec(line);
  return match ? Date.parse(match[1]) : Number.NaN;
}

/**
 * stdout·stderr 를 각자 받은 뒤 docker 가 붙인 시각으로 다시 줄 세운다.
 * 같은 시각이면 받은 순서를 지키고, 시각을 못 읽은 줄은 앞줄 시각을 따른다.
 */
function mergeByTimestamp(stdout: string[], stderr: string[]): string[] {
  const tagged = [...stdout, ...stderr].map((line, index) => ({
    line,
    index,
    time: timestampOf(line),
  }));
  let last = 0;
  for (const entry of tagged) {
    if (Number.isNaN(entry.time)) entry.time = last;
    else last = entry.time;
  }
  return tagged
    .sort((left, right) => left.time - right.time || left.index - right.index)
    .map((entry) => entry.line);
}

/**
 * 서비스별 로그를 끝에서부터 읽는다.
 * 컨테이너 이름·경로는 설정에서 검사를 마친 값만 들어오고, 셸을 거치지 않고 인자로 넘긴다.
 * docker 가 끝나지 않으면 dockerd 가 계속 일하므로 모든 호출에 시간 제한을 둔다.
 */
@Injectable()
export class ServiceLogReaderRepository implements IServiceLogReader {
  async readContainerOutput(
    container: string,
    lines: number,
    stream?: ContainerOutputStream,
  ): Promise<string[]> {
    const { stdout, stderr } = await execFileAsync(
      'docker',
      ['logs', '--tail', String(lines), '--timestamps', container],
      {
        env: dockerEnv(),
        maxBuffer: DOCKER_MAX_BUFFER,
        timeout: DOCKER_TIMEOUT_MS,
      },
    );
    const out = nonEmptyLines(stdout);
    const err = nonEmptyLines(stderr);
    const picked =
      stream === 'stdout'
        ? out
        : stream === 'stderr'
          ? err
          : mergeByTimestamp(out, err);
    return picked.map((line) => line.replace(DOCKER_TIMESTAMP_PATTERN, ''));
  }

  async readContainerFile(
    container: string,
    filePath: string,
    lines: number,
  ): Promise<string[]> {
    const { stdout } = await execFileAsync(
      'docker',
      ['exec', container, 'tail', '-n', String(lines), filePath],
      {
        env: dockerEnv(),
        maxBuffer: DOCKER_MAX_BUFFER,
        timeout: DOCKER_TIMEOUT_MS,
      },
    );
    return nonEmptyLines(stdout);
  }

  async readHostFile(filePath: string, lines: number): Promise<string[]> {
    return readLastLines(filePath, lines);
  }
}
