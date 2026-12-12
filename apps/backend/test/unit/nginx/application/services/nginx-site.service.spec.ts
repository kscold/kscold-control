import { NginxSiteService } from '@/nginx/application/services/nginx-site.service';

const site = {
  name: 'app',
  domain: 'app.example.com',
  upstream: 'https://service.example.com',
  ssl: false,
  sslCert: '',
  sslKey: '',
  websocket: false,
};
const saved = { ...site, enabled: true };

const operations = [
  {
    label: '생성',
    mutate: (service: NginxSiteService) => service.createSite(site),
    steps: ['read', 'write'],
    expected: saved,
  },
  {
    label: '수정',
    mutate: (service: NginxSiteService) => service.updateSite(site.name, site),
    steps: ['write'],
    expected: saved,
  },
  {
    label: '삭제',
    mutate: (service: NginxSiteService) => service.deleteSite(site.name),
    steps: ['delete'],
    expected: { success: true },
  },
  {
    label: '비활성화',
    mutate: (service: NginxSiteService) => service.toggleSite(site.name),
    steps: ['toggle'],
    expected: { enabled: false },
  },
];

describe.each(operations)(
  '프록시 사이트 $label',
  ({ mutate, steps, expected }) => {
    it.each([
      { testOk: false, reloadSucceeded: null },
      { testOk: true, reloadSucceeded: false },
      { testOk: true, reloadSucceeded: true },
    ])(
      '설정 검사 $testOk, 리로드 성공 여부 $reloadSucceeded 를 따로 반환한다',
      async ({ testOk, reloadSucceeded }) => {
        const calls: string[] = [];
        const testResult = { success: testOk, output: 'validation result' };
        const service = new NginxSiteService(
          {
            list: async () => [],
            read: () => {
              calls.push('read');
              return null;
            },
            write: (name, config) => {
              calls.push('write');
              expect(name).toBe(site.name);
              expect(config).toEqual(site);
              return saved;
            },
            delete: () => {
              calls.push('delete');
            },
            toggle: () => {
              calls.push('toggle');
              return { enabled: false };
            },
          },
          {
            testConfig: async () => {
              calls.push('test');
              return testResult;
            },
            reload: async () => {
              calls.push('reload');
              return {
                success: reloadSucceeded === true,
                output: 'reload result',
              };
            },
            stop: async () => {
              calls.push('stop');
            },
            start: async () => {
              calls.push('start');
            },
          },
        );
        const result = await mutate(service);
        expect(calls).toEqual([
          ...steps,
          'test',
          ...(testOk ? ['reload'] : []),
        ]);
        expect(result).toEqual({ ...expected, testResult, reloadSucceeded });
      },
    );
  },
);
