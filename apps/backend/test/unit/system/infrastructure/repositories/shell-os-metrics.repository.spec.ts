import * as os from 'os';
import { ShellOsMetricsRepository } from '@/system/infrastructure/repositories/shell-os-metrics.repository';

const { docker, statfs } = vi.hoisted(() => ({
  docker: vi.fn<() => Promise<{ stdout: string }>>(),
  statfs:
    vi.fn<() => Promise<{ blocks: number; bsize: number; bavail: number }>>(),
}));

vi.mock('child_process', async (original) => {
  const { promisify } = await import('util');
  return {
    ...(await original<typeof import('child_process')>()),
    execFile: Object.assign(vi.fn(), { [promisify.custom]: docker }),
  };
});

vi.mock('fs/promises', async (original) => ({
  ...(await original<typeof import('fs/promises')>()),
  statfs,
}));

vi.mock('os', async (original) => {
  const actual = await original<typeof import('os')>();
  return { ...actual, cpus: vi.fn(actual.cpus), platform: () => 'linux' };
});

/** `docker system df -v --format '{{json .}}'` 모양으로 네 항목에 같은 크기를 하나씩 둔다 */
const usage = (size: string) => ({
  stdout: JSON.stringify({
    Images: [
      {
        ID: 'sha256:image',
        Size: size,
        SharedSize: '0B',
        UniqueSize: size,
        Containers: '1',
      },
    ],
    Containers: [{ ID: 'container', State: 'running', Size: size }],
    Volumes: [{ Name: 'volume', Links: '1', Size: size }],
    BuildCache: [{ ID: 'cache', InUse: 'false', Shared: 'false', Size: size }],
  }),
});

describe('ShellOsMetricsRepository', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    docker.mockReset().mockResolvedValue(usage('1MB'));
    statfs
      .mockReset()
      .mockResolvedValue({ blocks: 100, bsize: 1024 ** 2, bavail: 30 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('첫 엔진 수집이 실패해도 실제 디스크를 보여주고 미수집 상태를 유지한다', async () => {
    docker.mockRejectedValueOnce(new Error('no engine'));
    const repository = new ShellOsMetricsRepository();
    const first = await repository.getDiskInfo();
    const next = await repository.getDiskInfo();

    expect(first.usedPercent).toBe(70);
    expect(first.breakdown.dockerUsage).toMatchObject({
      collectionState: 'unavailable',
      lastCollectedAt: null,
      warning: expect.stringContaining('Docker'),
    });
    expect(next.breakdown.dockerUsage).toEqual(first.breakdown.dockerUsage);
    expect(docker).toHaveBeenCalledTimes(1);
  });

  it('디스크 자체를 처음 읽지 못하면 엔진 수집도 성공으로 표시하지 않는다', async () => {
    statfs.mockRejectedValueOnce(new Error('unavailable'));
    const repository = new ShellOsMetricsRepository();
    const first = await repository.getDiskInfo();
    expect(first.total).toBe(0);
    expect(first.breakdown.dockerUsage).toMatchObject({
      collectionState: 'unavailable',
      lastCollectedAt: null,
    });
  });

  it('불완전한 엔진 응답은 마지막 정상 시각과 값을 보존하고 다음 수집에서 복구한다', async () => {
    const repository = new ShellOsMetricsRepository();
    const initialTime = Date.now();
    const first = await repository.getDiskInfo();
    expect(first.breakdown.dockerUsage.total).toBe(4 * 1000 ** 2);
    docker.mockResolvedValueOnce({ stdout: '' });
    statfs.mockResolvedValueOnce({ blocks: 100, bsize: 1024 ** 2, bavail: 10 });
    vi.setSystemTime(initialTime + 61_000);
    await repository.getDiskInfo();
    await vi.waitFor(
      async () => {
        const next = await repository.getDiskInfo();
        expect(next.usedPercent).toBe(90);
        expect(next.breakdown.dockerUsage).toMatchObject({
          collectionState: 'stale',
          lastCollectedAt: initialTime,
          total: 4 * 1000 ** 2,
          warning: expect.stringContaining('Docker'),
        });
      },
      { timeout: 350 },
    );
    docker.mockResolvedValueOnce(usage('0B'));
    vi.setSystemTime(initialTime + 122_000);
    await repository.getDiskInfo();
    await vi.waitFor(async () => {
      const latest = await repository.getDiskInfo();
      expect(latest.breakdown.dockerUsage).toMatchObject({
        total: 0,
        collectionState: 'fresh',
        lastCollectedAt: initialTime + 122_000,
        warning: null,
      });
    });
  });

  it('재측정이 끝나지 않아도 지난 값을 바로 주고 중복 측정하지 않는다', async () => {
    const repository = new ShellOsMetricsRepository();
    const first = await repository.getDiskInfo();
    docker.mockReturnValueOnce(new Promise(() => {}));
    vi.setSystemTime(Date.now() + 61_000);
    expect(await repository.getDiskInfo()).toEqual(first);
    vi.setSystemTime(Date.now() + 120_000);
    const stale = await repository.getDiskInfo();

    expect(stale.usedPercent).toBe(70);
    expect(stale.breakdown.dockerUsage.collectionState).toBe('stale');
    expect(stale.breakdown.dockerUsage.warning).toBe(
      '최근 수집값을 유지하고 있습니다.',
    );
    expect(docker).toHaveBeenCalledTimes(2);
  });

  it('처음 재도 그 사이 쓴 만큼 CPU 사용률을 낸다 (0% 고정 아님)', async () => {
    const cpu = (user: number, idle: number) => ({
      model: 'm',
      speed: 1,
      times: { user, nice: 0, sys: 0, irq: 0, idle },
    });
    const spy = vi.mocked(os.cpus).mockReturnValue([cpu(100, 100)]);
    const repository = new ShellOsMetricsRepository();
    spy.mockReturnValue([cpu(150, 150)]);

    const stats = await repository.getCpuStats();

    expect(stats.usage).toBe(50);
    spy.mockRestore();
  });
});
