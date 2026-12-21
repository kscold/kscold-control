import type { Mocked, Mock } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { DockerCleanupService } from '@/docker/application/services/docker-cleanup.service';
import { ComposeService } from '@/docker/application/services/compose.service';
import {
  DOCKER_CLIENT,
  type IDockerClient,
} from '@/docker/domain/gateways/docker-client.gateway.interface';
import {
  DOCKER_CLEANUP_GATEWAY,
  type IDockerCleanupGateway,
} from '@/docker/domain/gateways/docker-cleanup.gateway.interface';
import {
  DOCKER_ARTIFACT_GATEWAY,
  type IDockerArtifactGateway,
} from '@/docker/domain/gateways/docker-artifact.gateway.interface';

const DANGLING_ID = `sha256:${'a'.repeat(64)}`;
// Docker CLI 크기 문자열은 1000 단위다.
const MB = 1000 ** 2;
const GB = 1000 ** 3;

/** `docker system df -v --format '{{json .}}'` 모양의 시험 자료 */
function detailedUsage() {
  return {
    Images: [
      // 태그 없고 아무도 안 쓰는 이미지만 image prune 대상이다.
      {
        ID: DANGLING_ID,
        Repository: '<none>',
        Tag: '<none>',
        Size: '1.5GB',
        SharedSize: '0B',
        UniqueSize: '1.5GB',
        Containers: '0',
      },
      // 다이제스트로 고정해 받은 이미지: 목록엔 <none> 이지만 dangling 이 아니다.
      {
        ID: `sha256:${'b'.repeat(64)}`,
        Repository: '<none>',
        Tag: '<none>',
        Size: '100MB',
        SharedSize: '0B',
        UniqueSize: '100MB',
        Containers: '1',
      },
      {
        ID: `sha256:${'c'.repeat(64)}`,
        Repository: '<none>',
        Tag: '<none>',
        Size: '300MB',
        SharedSize: '0B',
        UniqueSize: '300MB',
        Containers: '0',
      },
      {
        ID: `sha256:${'d'.repeat(64)}`,
        Repository: 'mongo',
        Tag: '7',
        Size: '1GB',
        SharedSize: '0B',
        UniqueSize: '1GB',
        Containers: '0',
      },
    ],
    Containers: [
      {
        ID: 'cont-exited',
        Names: 'old-blog',
        Image: 'web',
        State: 'exited',
        Status: 'Exited (0) 2 days ago',
        LocalVolumes: '1',
        Size: '120MB',
      },
      // 만들어만 두고 시작하지 않은 컨테이너도 꺼진 컨테이너다.
      {
        ID: 'cont-created',
        Names: 'never-started',
        Image: 'web',
        State: 'created',
        Status: 'Created',
        LocalVolumes: '0',
        Size: '0B',
      },
      {
        ID: 'running-container',
        Names: 'web',
        Image: 'web',
        State: 'running',
        Status: 'Up 2 days',
        LocalVolumes: '0',
        Size: '1GB',
      },
    ],
    Volumes: [
      {
        Name: 'anon-volume',
        Links: '0',
        Size: '256MB',
        Labels: 'com.docker.volume.anonymous=',
      },
      // 이름 있는 볼륨은 보존용일 수 있어 연결이 없어도 정리 후보가 아니다.
      {
        Name: 'kept-data',
        Links: '0',
        Size: '700MB',
        Labels: 'com.docker.compose.project=old',
      },
      { Name: 'live-data', Links: '1', Size: '2GB', Labels: '' },
    ],
    BuildCache: [
      {
        ID: 'cache-1',
        CacheType: 'regular',
        Size: '512MB',
        InUse: 'false',
        Shared: 'false',
        LastUsedSince: '5 minutes ago',
        UsageCount: '1',
      },
      {
        ID: 'cache-live',
        CacheType: 'regular',
        Size: '1GB',
        InUse: 'true',
        Shared: 'false',
      },
    ],
  };
}

describe('DockerCleanupService', () => {
  let service: DockerCleanupService;
  let dockerCleanupGateway: Mocked<IDockerCleanupGateway>;
  let dockerArtifactGateway: Mocked<IDockerArtifactGateway>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DockerCleanupService,
        {
          provide: ComposeService,
          useValue: {
            listServices: vi.fn().mockReturnValue(['nginx', 'ubuntu-blog']),
          },
        },
        {
          provide: DOCKER_CLEANUP_GATEWAY,
          useValue: {
            getDetailedUsage: vi.fn(),
            listDanglingImageIds: vi.fn(),
            pruneDanglingImages: vi.fn(),
            removeContainers: vi.fn(),
            removeVolumes: vi.fn(),
            pruneBuildCache: vi.fn(),
          },
        },
        {
          provide: DOCKER_ARTIFACT_GATEWAY,
          useValue: {
            listArtifacts: vi.fn(),
          },
        },
        {
          provide: DOCKER_CLIENT,
          useValue: {
            listContainers: vi.fn(),
            inspectContainer: vi.fn(),
          } satisfies Partial<IDockerClient>,
        },
      ],
    }).compile();

    service = module.get(DockerCleanupService);
    dockerCleanupGateway = module.get(DOCKER_CLEANUP_GATEWAY);
    dockerArtifactGateway = module.get(DOCKER_ARTIFACT_GATEWAY);

    dockerCleanupGateway.getDetailedUsage.mockResolvedValue(
      JSON.stringify(detailedUsage()),
    );
    dockerCleanupGateway.listDanglingImageIds.mockResolvedValue(
      `${DANGLING_ID}\n`,
    );
    dockerCleanupGateway.pruneDanglingImages.mockResolvedValue(
      'Deleted Images:\nuntagged: <none>:<none>\nTotal reclaimed space: 1.5GB',
    );
    dockerCleanupGateway.pruneBuildCache.mockResolvedValue(
      'Deleted build cache objects:\nabc123\nTotal: 512MB',
    );

    (
      vi.spyOn(
        service as never,
        'collectComposeOrphans' as never,
      ) as unknown as Mock
    ).mockResolvedValue([
      {
        id: 'orphan-1',
        label: 'old-nginx',
        detail: 'kscold-control · old-nginx',
        size: 0,
        readOnly: true,
      },
    ]);

    dockerArtifactGateway.listArtifacts.mockResolvedValue([
      {
        id: 'apps/frontend/dist',
        label: 'apps/frontend/dist',
        detail: '배포 부산물',
        size: 1024,
        readOnly: true,
      },
    ]);
  });

  it('정리 후보를 카테고리별로 분리한다', async () => {
    const result = await service.getCandidates();

    expect(result.images.items).toHaveLength(1);
    expect(result.images.items[0]).toMatchObject({
      id: 'a'.repeat(12),
      label: '<none>:<none>',
    });
    expect(result.containers.items.map((item) => item.label)).toEqual([
      'old-blog',
      'never-started',
    ]);
    expect(result.volumes.items.map((item) => item.label)).toEqual([
      'anon-volume',
    ]);
    expect(result.buildCache.items.map((item) => item.label)).toEqual([
      'cache-1',
    ]);
    expect(result.summary.reclaimableBytes).toBe(
      1.5 * GB + 120 * MB + 256 * MB + 512 * MB,
    );
    expect(result.composeOrphans.items[0].label).toBe('old-nginx');
    expect(result.artifactFiles.items[0].label).toBe('apps/frontend/dist');
    expect(result.summary.warningCount).toBe(0);
    expect(result.warnings).toEqual([]);
  });

  it('일부 수집에 실패해도 빈 카테고리와 경고를 반환한다', async () => {
    dockerCleanupGateway.getDetailedUsage.mockRejectedValue(
      new Error('docker df detail unavailable'),
    );

    const result = await service.getCandidates();

    expect(result.images.items).toEqual([]);
    expect(result.summary.warningCount).toBe(1);
    expect(result.warnings[0]).toContain('Docker 상세 사용량');
    expect(result.composeOrphans.items[0].label).toBe('old-nginx');
  });

  it('다이제스트로 고정했거나 컨테이너가 쓰는 이미지는 이미지 후보가 아니다', async () => {
    dockerCleanupGateway.listDanglingImageIds.mockResolvedValue(
      [DANGLING_ID, `sha256:${'b'.repeat(64)}`].join('\n'),
    );

    const result = await service.getCandidates();

    expect(result.images.items.map((item) => item.id)).toEqual([
      'a'.repeat(12),
    ]);
  });

  it('dangling 목록을 못 읽으면 이미지 후보를 비우고 경고한다', async () => {
    dockerCleanupGateway.listDanglingImageIds.mockRejectedValue(
      new Error('docker image ls failed'),
    );

    const result = await service.getCandidates();

    expect(result.images.items).toEqual([]);
    expect(result.warnings[0]).toContain('Dangling 이미지 목록');
    expect(result.volumes.items).toHaveLength(1);
  });

  it('상세 사용량 모양이 다르면 빈 후보와 경고를 낸다', async () => {
    dockerCleanupGateway.getDetailedUsage.mockResolvedValue('not json');

    const result = await service.getCandidates();

    expect(result.images.items).toEqual([]);
    expect(result.volumes.items).toEqual([]);
    expect(result.warnings).toEqual([
      'Docker 상세 사용량을 읽지 못해서 일부 정보만 표시합니다.',
    ]);
  });

  it('dryRun으로 dangling 이미지 예상치를 반환한다', async () => {
    const result = await service.pruneDanglingImages(true);

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(result.removedCount).toBe(1);
    expect(result.reclaimedBytes).toBe(1.5 * GB);
  });

  it('익명 볼륨만 이름으로 지우고 이름 있는 볼륨은 남긴다', async () => {
    dockerCleanupGateway.removeVolumes.mockResolvedValue('anon-volume\n');

    const result = await service.pruneDanglingVolumes(false);

    expect(dockerCleanupGateway.removeVolumes).toHaveBeenCalledWith([
      'anon-volume',
    ]);
    expect(result).toMatchObject({
      dryRun: false,
      removedCount: 1,
      reclaimedBytes: 256 * MB,
    });
  });

  it('지울 익명 볼륨이 없으면 볼륨 명령을 부르지 않는다', async () => {
    const usage = detailedUsage();
    usage.Volumes = usage.Volumes.filter(
      (volume) => !volume.Labels.includes('anonymous'),
    );
    dockerCleanupGateway.getDetailedUsage.mockResolvedValue(
      JSON.stringify(usage),
    );

    const result = await service.pruneDanglingVolumes(false);

    expect(dockerCleanupGateway.removeVolumes).not.toHaveBeenCalled();
    expect(result).toMatchObject({ removedCount: 0, reclaimedBytes: 0 });
  });

  it('빌드 캐시 미리 보기는 쓰는 중인 캐시를 빼고 계산한다', async () => {
    const result = await service.pruneBuildCache(true);

    expect(result.removedCount).toBe(1);
    expect(result.reclaimedBytes).toBe(512 * MB);
  });

  it('빌드 캐시 정리를 실행하면 실행 결과를 반환한다', async () => {
    const result = await service.pruneBuildCache(false);

    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(false);
    expect(result.removedCount).toBeGreaterThan(0);
    expect(result.reclaimedBytes).toBeGreaterThan(0);
  });

  it('꺼진 컨테이너는 고르지 않으면 지우지 않는다', async () => {
    await expect(service.pruneExitedContainers(false)).rejects.toThrow(
      '지울 컨테이너를 하나 이상 골라 주세요',
    );
    expect(dockerCleanupGateway.removeContainers).not.toHaveBeenCalled();
  });

  it('고른 꺼진 컨테이너만 지운다', async () => {
    dockerCleanupGateway.removeContainers.mockResolvedValue('cont-exited\n');
    const result = await service.pruneExitedContainers(false, ['cont-exited']);
    expect(dockerCleanupGateway.removeContainers).toHaveBeenCalledWith([
      'cont-exited',
    ]);
    expect(result.removedCount).toBe(1);
  });

  it('꺼진 목록에 없는 컨테이너는 지우지 않는다', async () => {
    await expect(
      service.pruneExitedContainers(false, ['running-container']),
    ).rejects.toThrow('꺼진 컨테이너 목록에 없어');
    expect(dockerCleanupGateway.removeContainers).not.toHaveBeenCalled();
  });
});
