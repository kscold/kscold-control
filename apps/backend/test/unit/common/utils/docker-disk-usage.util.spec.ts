import {
  parseDockerReclaimableToBytes,
  parseDockerSizeToBytes,
  parseDockerSystemDfJson,
  summarizeDockerDiskUsage,
} from '@/common/utils/docker-disk-usage.util';

// Docker CLI 크기 문자열은 1000 단위다.
const MB = 1000 ** 2;
const GB = 1000 ** 3;

describe('docker-disk-usage.util', () => {
  it('Docker 크기 문자열은 1000 단위로, i 가 붙은 단위만 1024 단위로 읽는다', () => {
    // 실제 볼륨: 8615221464 바이트를 Docker 는 "8.615GB" 로 쓴다.
    expect(parseDockerSizeToBytes('8.615GB')).toBe(8_615_000_000);
    expect(parseDockerSizeToBytes('418.8MB')).toBe(418_800_000);
    expect(parseDockerSizeToBytes('12.3kB')).toBe(12_300);
    expect(parseDockerSizeToBytes('1.5GiB')).toBe(1.5 * 1024 ** 3);
    expect(parseDockerSizeToBytes('512MiB')).toBe(512 * 1024 ** 2);
    expect(parseDockerSizeToBytes('0B')).toBe(0);
    expect(parseDockerSizeToBytes('N/A')).toBe(0);
  });

  it('괄호가 붙은 값에서 앞의 용량만 추출한다', () => {
    expect(parseDockerReclaimableToBytes('37.82GB (87%)')).toBe(37_820_000_000);
    expect(parseDockerReclaimableToBytes('120MB (virtual 1GB)')).toBe(120 * MB);
    expect(parseDockerReclaimableToBytes('0B (0%)')).toBe(0);
  });

  it.each([
    '',
    'not json',
    '[]',
    '{}',
    '{"Images":{},"Containers":[],"Volumes":[]}',
    '{"Images":[1],"Containers":[],"Volumes":[]}',
    '{"Images":[],"Containers":[],"Volumes":[],"BuildCache":"x"}',
    // 요약 출력(줄마다 JSON 한 개)은 상세 출력이 아니다.
    '{"Type":"Images","Size":"1GB"}\n{"Type":"Containers","Size":"0B"}',
  ])('상세 출력 모양이 아니면 읽지 않는다 (%#)', (stdout) => {
    expect(parseDockerSystemDfJson(stdout)).toBeNull();
  });

  it('빈 목록은 null 로 와도 0바이트로 센다', () => {
    const json = parseDockerSystemDfJson(
      '{"Images":null,"Containers":[],"Volumes":null,"BuildCache":null}',
    );
    expect(json).not.toBeNull();
    expect(summarizeDockerDiskUsage(json!)).toMatchObject({
      total: 0,
      reclaimable: 0,
      collectionState: 'fresh',
      warning: null,
    });
  });

  it('컨테이너가 쓰는 이미지는 회수 가능에 넣지 않고, 공유 레이어는 한 번만 센다', () => {
    const usage = summarizeDockerDiskUsage({
      Images: [
        {
          ID: 'sha256:a',
          Size: '5GB',
          SharedSize: '0B',
          UniqueSize: '5GB',
          Containers: '1',
        },
        {
          ID: 'sha256:b',
          Size: '1GB',
          SharedSize: '0B',
          UniqueSize: '1GB',
          Containers: '0',
        },
        {
          ID: 'sha256:c',
          Size: '100MB',
          SharedSize: '10MB',
          UniqueSize: '90MB',
          Containers: '1',
        },
        {
          ID: 'sha256:d',
          Size: '400MB',
          SharedSize: '10MB',
          UniqueSize: '390MB',
          Containers: '1',
        },
      ],
      Containers: [],
      Volumes: [],
      BuildCache: [],
    });

    expect(usage.images).toEqual({
      size: 6 * GB + 90 * MB + 390 * MB + 10 * MB,
      reclaimable: 1 * GB,
      active: 3,
      totalCount: 4,
    });
  });

  it('쓰는지 알 수 없는 이미지·볼륨은 회수 가능에서 뺀다', () => {
    const usage = summarizeDockerDiskUsage({
      Images: [{ Size: '1GB', UniqueSize: '1GB', Containers: '-1' }],
      Containers: [],
      Volumes: [{ Name: 'data', Size: '2GB', Links: 'N/A' }],
    });

    expect(usage.images.reclaimable).toBe(0);
    expect(usage.images.active).toBe(1);
    expect(usage.volumes.reclaimable).toBe(0);
    expect(usage.volumes.active).toBe(1);
  });

  it('컨테이너·볼륨·빌드 캐시도 Docker 기준대로 센다', () => {
    const usage = summarizeDockerDiskUsage({
      Images: [],
      Containers: [
        { ID: 'c1', State: 'running', Size: '7GB' },
        { ID: 'c2', State: 'paused', Size: '1GB' },
        { ID: 'c3', State: 'exited', Size: '120MB (virtual 1GB)' },
        { ID: 'c4', State: 'created', Size: '0B' },
      ],
      Volumes: [
        { Name: 'data', Links: '1', Size: '2GB' },
        { Name: 'old', Links: '0', Size: '700MB' },
        { Name: 'unknown', Links: '0', Size: 'N/A' },
      ],
      BuildCache: [
        { ID: 'b1', Size: '1GB', InUse: 'false', Shared: 'false' },
        { ID: 'b2', Size: '300MB', InUse: 'true', Shared: 'false' },
        { ID: 'b3', Size: '200MB', InUse: 'false', Shared: 'true' },
      ],
    });

    expect(usage.containers).toEqual({
      size: 8 * GB + 120 * MB,
      reclaimable: 120 * MB,
      active: 2,
      totalCount: 4,
    });
    expect(usage.volumes).toEqual({
      size: 2 * GB + 700 * MB,
      reclaimable: 700 * MB,
      active: 1,
      totalCount: 3,
    });
    expect(usage.buildCache).toEqual({
      size: 1 * GB + 300 * MB,
      reclaimable: 1 * GB,
      active: 1,
      totalCount: 3,
    });
    expect(usage.total).toBe(
      usage.containers.size + usage.volumes.size + usage.buildCache.size,
    );
    expect(usage.reclaimable).toBe(120 * MB + 700 * MB + 1 * GB);
  });
});
