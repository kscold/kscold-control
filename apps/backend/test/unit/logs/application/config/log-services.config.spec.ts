import {
  CONTROL_LOG_SERVICE,
  logServiceSettings,
  sourceNeedsDocker,
} from '@/logs/application/config/log-services.config';

const HOME = '/home/example';
const noHostFiles = (_filePath: string) => false;

function settings(
  env: NodeJS.ProcessEnv,
  hostFileExists: (filePath: string) => boolean = noHostFiles,
) {
  return logServiceSettings(env, HOME, hostFileExists);
}

describe('서비스별 로그 설정', () => {
  it('설정이 없어도 Control 로그는 늘 맨 앞에 있다', () => {
    const result = settings({ NGINX_CONTAINER: '' });
    expect(result.services).toEqual([CONTROL_LOG_SERVICE]);
    expect(result.problems).toEqual([]);
  });

  it('nginx 컨테이너가 있으면 stdout 을 접속 기록, stderr 를 오류 기록으로 읽는다', () => {
    const [, nginx] = settings({ NGINX_CONTAINER: 'edge-nginx' }).services;
    expect(nginx.id).toBe('nginx');
    expect(nginx.sources).toEqual([
      expect.objectContaining({
        id: 'nginx:access',
        kind: 'docker',
        container: 'edge-nginx',
        stream: 'stdout',
      }),
      expect.objectContaining({
        id: 'nginx:error',
        kind: 'docker',
        container: 'edge-nginx',
        stream: 'stderr',
      }),
    ]);
  });

  it('nginx 컨테이너가 없으면 이 컴퓨터의 nginx 로그 파일을 찾는다', () => {
    const [, nginx] = settings(
      { NGINX_CONTAINER: '' },
      (filePath) => filePath === '/usr/local/var/log/nginx/access.log',
    ).services;
    expect(nginx.sources.map((source) => [source.kind, source.path])).toEqual([
      ['host-file', '/usr/local/var/log/nginx/access.log'],
      ['host-file', '/usr/local/var/log/nginx/error.log'],
    ]);
  });

  it('LOG_SOURCES 의 서비스를 Control·nginx 뒤에 순서대로 붙인다', () => {
    const env = {
      NGINX_CONTAINER: 'edge-nginx',
      LOG_SOURCES: JSON.stringify([
        {
          id: 'blog',
          name: '블로그',
          sources: [
            {
              id: 'app',
              label: '전체 출력',
              type: 'docker',
              container: 'my-blog',
            },
            {
              id: 'errors',
              label: '오류만',
              type: 'docker',
              container: 'my-blog',
              filter: 'errors',
            },
            {
              id: 'access',
              label: '접속 기록',
              type: 'file',
              container: 'my-blog',
              path: '/var/log/blog/access.log',
            },
            {
              id: 'stderr',
              label: '오류 출력',
              type: 'docker',
              container: 'my-blog',
              stream: 'stderr',
            },
          ],
        },
        {
          id: 'worker',
          name: '작업기',
          sources: [
            {
              id: 'out',
              label: '출력',
              type: 'file',
              path: '~/logs/worker.log',
            },
          ],
        },
      ]),
    };
    const result = settings(env);
    expect(result.problems).toEqual([]);
    expect(result.services.map((service) => service.id)).toEqual([
      'control',
      'nginx',
      'blog',
      'worker',
    ]);
    expect(result.services[2].sources).toEqual([
      {
        id: 'blog:app',
        label: '전체 출력',
        kind: 'docker',
        container: 'my-blog',
      },
      {
        id: 'blog:errors',
        label: '오류만',
        kind: 'docker',
        container: 'my-blog',
        filter: 'errors',
      },
      {
        id: 'blog:access',
        label: '접속 기록',
        kind: 'container-file',
        container: 'my-blog',
        path: '/var/log/blog/access.log',
      },
      {
        id: 'blog:stderr',
        label: '오류 출력',
        kind: 'docker',
        container: 'my-blog',
        stream: 'stderr',
      },
    ]);
    expect(result.services[3].sources[0]).toEqual({
      id: 'worker:out',
      label: '출력',
      kind: 'host-file',
      path: '/home/example/logs/worker.log',
    });
  });

  it('직접 적은 nginx 서비스가 있으면 자동 nginx 는 더하지 않는다', () => {
    const env = {
      NGINX_CONTAINER: 'edge-nginx',
      LOG_SOURCES: JSON.stringify([
        {
          id: 'nginx',
          name: '프록시',
          sources: [
            { id: 'all', label: '전체', type: 'docker', container: 'proxy' },
          ],
        },
      ]),
    };
    const nginx = settings(env).services.filter(
      (service) => service.id === 'nginx',
    );
    expect(nginx).toHaveLength(1);
    expect(nginx[0].name).toBe('프록시');
  });

  it('위험하거나 잘못 적은 항목은 건너뛰고 이유를 남긴다', () => {
    const env = {
      NGINX_CONTAINER: '',
      LOG_SOURCES: JSON.stringify([
        {
          id: 'control',
          name: '가짜',
          sources: [{ id: 'a', label: 'a', type: 'docker', container: 'x' }],
        },
        {
          id: 'app',
          name: '앱',
          sources: [
            {
              id: 'up',
              label: '상위 폴더',
              type: 'file',
              container: 'app',
              path: '/var/log/../../etc/shadow',
            },
            {
              id: 'relative',
              label: '상대 경로',
              type: 'file',
              path: 'logs/app.log',
            },
            {
              id: 'inject',
              label: '이름 주입',
              type: 'docker',
              container: 'app; rm -rf /',
            },
            {
              id: 'bad-filter',
              label: '필터',
              type: 'docker',
              container: 'app',
              filter: 'everything',
            },
            {
              id: 'Upper',
              label: '대문자 id',
              type: 'docker',
              container: 'app',
            },
            { id: 'kind', label: '종류', type: 'journal' },
            {
              id: 'bad-stream',
              label: '출력',
              type: 'docker',
              container: 'app',
              stream: 'both',
            },
            {
              id: 'old-filter',
              label: '옛 필터',
              type: 'docker',
              container: 'app',
              filter: 'nginx-access',
            },
          ],
        },
        'not-an-object',
      ]),
    };
    const result = settings(env);
    expect(result.services).toEqual([CONTROL_LOG_SERVICE]);
    expect(result.problems).toHaveLength(11);
    expect(result.problems.join('\n')).toContain('control 은 Control 자체');
    expect(result.problems.join('\n')).toContain(
      'app 서비스에 읽을 수 있는 로그가 없어',
    );
  });

  it('JSON 이 아니거나 배열이 아니면 기본 목록만 보여 준다', () => {
    expect(
      settings({ NGINX_CONTAINER: '', LOG_SOURCES: '{' }).problems,
    ).toEqual(['LOG_SOURCES 를 JSON 으로 읽지 못했습니다.']);
    expect(
      settings({ NGINX_CONTAINER: '', LOG_SOURCES: '{"id":"a"}' }).problems,
    ).toEqual(['LOG_SOURCES 는 서비스 목록(JSON 배열)이어야 합니다.']);
  });

  it('Docker 로 읽는 로그만 Docker 권한이 필요하다', () => {
    expect(
      sourceNeedsDocker({
        id: 'a:b',
        label: 'b',
        kind: 'docker',
        container: 'a',
      }),
    ).toBe(true);
    expect(
      sourceNeedsDocker({
        id: 'a:b',
        label: 'b',
        kind: 'container-file',
        container: 'a',
        path: '/x.log',
      }),
    ).toBe(true);
    expect(
      sourceNeedsDocker({
        id: 'a:b',
        label: 'b',
        kind: 'host-file',
        path: '/x',
      }),
    ).toBe(false);
    expect(sourceNeedsDocker(CONTROL_LOG_SERVICE.sources[0])).toBe(false);
  });
});
