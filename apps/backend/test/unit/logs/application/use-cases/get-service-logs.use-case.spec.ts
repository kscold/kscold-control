import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GetServiceLogsUseCase } from '@/logs/application/use-cases/get-service-logs.use-case';
import { ListLogServicesUseCase } from '@/logs/application/use-cases/list-log-services.use-case';

const LOG_SOURCES = JSON.stringify([
  {
    id: 'app',
    name: '앱',
    sources: [
      { id: 'out', label: '전체 출력', type: 'docker', container: 'my-app' },
      {
        id: 'access',
        label: '접속 기록',
        type: 'file',
        container: 'my-app',
        path: '/var/log/app/access.log',
      },
      { id: 'host', label: '호스트 파일', type: 'file', path: '/tmp/app.log' },
    ],
  },
]);

describe('서비스별 로그 읽기', () => {
  const fileLogReader = { readLogs: vi.fn() };
  const serviceLogReader = {
    readContainerOutput: vi.fn(),
    readContainerFile: vi.fn(),
    readHostFile: vi.fn(),
  };
  const useCase = new GetServiceLogsUseCase(
    fileLogReader as any,
    serviceLogReader as any,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NGINX_CONTAINER', 'edge-nginx');
    vi.stubEnv('LOG_SOURCES', LOG_SOURCES);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('Control 로그는 기존 파일 읽기 도구로 읽는다', async () => {
    fileLogReader.readLogs.mockResolvedValueOnce(['started']);
    const result = await useCase.execute({
      sourceId: 'control:err',
      lines: 50,
      canReadDocker: false,
    });
    expect(fileLogReader.readLogs).toHaveBeenCalledWith(50, 'pm2');
    expect(result).toMatchObject({
      sourceId: 'control:err',
      lines: 50,
      logs: ['started'],
      error: null,
    });
  });

  it('Control 요청 기록은 지금 쓰는 요청 기록 파일에서 읽는다', async () => {
    fileLogReader.readLogs.mockResolvedValueOnce(['{"event":"http_request"}']);
    const result = await useCase.execute({
      sourceId: 'control:http',
      lines: 30,
      canReadDocker: false,
    });
    expect(fileLogReader.readLogs).toHaveBeenCalledWith(30, 'http-request');
    expect(result).toMatchObject({
      sourceId: 'control:http',
      logs: ['{"event":"http_request"}'],
      error: null,
    });
  });

  it('nginx 오류 기록은 stderr 만 넉넉히 읽은 뒤 요청한 줄 수만 돌려준다', async () => {
    serviceLogReader.readContainerOutput.mockResolvedValueOnce(
      Array.from({ length: 30 }, (_, index) => `line ${index}`),
    );
    const result = await useCase.execute({
      sourceId: 'nginx:error',
      lines: 10,
      canReadDocker: true,
    });
    expect(serviceLogReader.readContainerOutput).toHaveBeenCalledWith(
      'edge-nginx',
      1000,
      'stderr',
    );
    expect(result.logs).toEqual(
      Array.from({ length: 10 }, (_, index) => `line ${index + 20}`),
    );
  });

  it('한쪽 출력만 볼 때 넓게 읽는 줄 수에는 위 한도가 있다', async () => {
    serviceLogReader.readContainerOutput.mockResolvedValueOnce([]);
    await useCase.execute({
      sourceId: 'nginx:error',
      lines: 5000,
      canReadDocker: true,
    });
    expect(serviceLogReader.readContainerOutput).toHaveBeenCalledWith(
      'edge-nginx',
      50_000,
      'stderr',
    );
  });

  it('컨테이너 전체 출력은 요청한 줄 수만큼 두 출력을 합쳐 읽는다', async () => {
    serviceLogReader.readContainerOutput.mockResolvedValueOnce(['a', 'b']);
    await useCase.execute({
      sourceId: 'app:out',
      lines: 50,
      canReadDocker: true,
    });
    expect(serviceLogReader.readContainerOutput).toHaveBeenCalledWith(
      'my-app',
      50,
      undefined,
    );
  });

  it('시간 제한에 걸려 멈춘 읽기는 그렇게 알려 준다', async () => {
    serviceLogReader.readContainerOutput.mockRejectedValueOnce(
      Object.assign(new Error('Command failed: docker logs'), {
        killed: true,
        signal: 'SIGTERM',
      }),
    );
    const result = await useCase.execute({
      sourceId: 'app:out',
      lines: 50,
      canReadDocker: true,
    });
    expect(result.error).toBe('로그를 읽는 데 너무 오래 걸려 멈췄습니다.');
    expect(result.logs).toEqual([]);
  });

  it('오류 줄만 고를 때는 경로 이름이 아니라 수준 단어로 고른다', async () => {
    vi.stubEnv(
      'LOG_SOURCES',
      JSON.stringify([
        {
          id: 'app',
          name: '앱',
          sources: [
            {
              id: 'errors',
              label: '오류 줄',
              type: 'docker',
              container: 'my-app',
              filter: 'errors',
            },
          ],
        },
      ]),
    );
    serviceLogReader.readContainerOutput.mockResolvedValueOnce([
      'INFO started',
      'GET /api/errors 200',
      '2026-12-14 WARN slow query',
      '[Nest] ERROR [ExceptionsHandler] boom',
    ]);
    const result = await useCase.execute({
      sourceId: 'app:errors',
      lines: 10,
      canReadDocker: true,
    });
    expect(result.logs).toEqual([
      '2026-12-14 WARN slow query',
      '[Nest] ERROR [ExceptionsHandler] boom',
    ]);
  });

  it('컨테이너 안 파일과 이 컴퓨터 파일을 설정한 경로로 읽는다', async () => {
    serviceLogReader.readContainerFile.mockResolvedValueOnce(['GET /']);
    serviceLogReader.readHostFile.mockResolvedValueOnce(['host']);
    await useCase.execute({
      sourceId: 'app:access',
      lines: 100,
      canReadDocker: true,
    });
    await useCase.execute({
      sourceId: 'app:host',
      lines: 100,
      canReadDocker: false,
    });
    expect(serviceLogReader.readContainerFile).toHaveBeenCalledWith(
      'my-app',
      '/var/log/app/access.log',
      100,
    );
    expect(serviceLogReader.readHostFile).toHaveBeenCalledWith(
      '/tmp/app.log',
      100,
    );
  });

  it('줄 수는 1~5000 으로 맞추고 값이 없으면 200 줄을 읽는다', async () => {
    serviceLogReader.readHostFile.mockResolvedValue([]);
    await useCase.execute({ sourceId: 'app:host', canReadDocker: false });
    await useCase.execute({
      sourceId: 'app:host',
      lines: 999_999,
      canReadDocker: false,
    });
    expect(
      serviceLogReader.readHostFile.mock.calls.map((call) => call[1]),
    ).toEqual([200, 5000]);
  });

  it('등록되지 않은 로그와 권한 없는 Docker 로그는 거절한다', async () => {
    await expect(
      useCase.execute({ sourceId: 'app:../../etc', canReadDocker: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      useCase.execute({ sourceId: 'app:out', canReadDocker: false }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(serviceLogReader.readContainerOutput).not.toHaveBeenCalled();
  });

  it('읽기 실패는 로그 줄이 아니라 이유로 돌려준다', async () => {
    serviceLogReader.readContainerFile.mockRejectedValueOnce(
      Object.assign(new Error('Command failed'), {
        stderr: 'Error response from daemon: container abc is not running',
      }),
    );
    fileLogReader.readLogs.mockResolvedValueOnce([
      'Log file not found: /somewhere/out.log',
    ]);
    const stopped = await useCase.execute({
      sourceId: 'app:access',
      canReadDocker: true,
    });
    const missing = await useCase.execute({
      sourceId: 'control:out',
      canReadDocker: false,
    });
    expect(stopped).toMatchObject({
      logs: [],
      error: '컨테이너가 꺼져 있습니다.',
    });
    expect(missing).toMatchObject({
      logs: [],
      error: '로그 파일이 아직 없습니다.',
    });
    expect(JSON.stringify(missing)).not.toContain('/somewhere');
  });
});

describe('서비스별 로그 목록', () => {
  beforeEach(() => {
    vi.stubEnv('NGINX_CONTAINER', 'edge-nginx');
    vi.stubEnv('LOG_SOURCES', LOG_SOURCES);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('컨테이너 이름·경로는 내려 주지 않는다', () => {
    const list = new ListLogServicesUseCase().execute(true);
    expect(list.services.map((service) => service.id)).toEqual([
      'control',
      'nginx',
      'app',
    ]);
    expect(JSON.stringify(list)).not.toMatch(/my-app|edge-nginx|\/var\/log/);
    expect(list.services[2].sources).toEqual([
      { id: 'app:out', label: '전체 출력', kind: 'docker' },
      { id: 'app:access', label: '접속 기록', kind: 'container-file' },
      { id: 'app:host', label: '호스트 파일', kind: 'host-file' },
    ]);
  });

  it('Docker 권한이 없으면 Docker 로 읽는 로그와 빈 서비스를 뺀다', () => {
    const list = new ListLogServicesUseCase().execute(false);
    expect(list.services.map((service) => service.id)).toEqual([
      'control',
      'app',
    ]);
    expect(list.services[1].sources.map((source) => source.id)).toEqual([
      'app:host',
    ]);
  });
});
