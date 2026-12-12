import { MetricSamplerService } from '@/system/application/services/metric-sampler.service';
import { GetMetricHistoryUseCase } from '@/system/application/use-cases/get-metric-history.use-case';
import type { SystemMetricSample } from '@/system/domain/entities/system-metric-sample.entity';

describe('MetricSamplerService', () => {
  it('디스크 미수집과 실제 0%를 구분하고 CPU와 메모리 기록은 남긴다', async () => {
    const rows: SystemMetricSample[] = [];
    const samples = {
      async add(sample: SystemMetricSample) {
        rows.push(sample);
      },
      async since() {
        return rows;
      },
      pruneBefore: vi.fn(),
    };
    const getDiskInfo = vi
      .fn()
      .mockResolvedValueOnce({ total: 0, usedPercent: 0 })
      .mockResolvedValueOnce({ total: 100, usedPercent: 0 })
      .mockRejectedValueOnce(new Error('disk unavailable'))
      .mockResolvedValueOnce({ total: 100, usedPercent: 65 });
    const os = {
      getCpuStats: async () => ({ count: 2, model: 'cpu', usage: 25 }),
      getMemoryStats: async () => ({
        total: 100,
        used: 40,
        free: 60,
        usedPercent: 40,
      }),
      getDiskInfo,
      getSystemMeta: vi.fn(),
    };
    const sampler = new MetricSamplerService(os, samples);
    for (const minute of [1, 2, 3, 4]) {
      await sampler.sample(new Date(Date.UTC(2026, 0, 1, 8, minute, 15)));
    }

    const history = new GetMetricHistoryUseCase(samples);
    const { points } = await history.execute(
      1,
      new Date('2026-01-01T08:05:00Z'),
    );

    expect(points.map((point) => point.disk)).toEqual([null, 0, null, 65]);
    expect(points[0]).toEqual({
      at: '2026-01-01T08:01:00.000Z',
      cpu: 25,
      memory: 40,
      disk: null,
    });
  });
});
