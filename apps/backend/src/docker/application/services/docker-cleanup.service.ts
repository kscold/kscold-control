import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ComposeService } from './compose.service';
import type {
  DockerCleanupCandidateItem,
  DockerCleanupCandidates,
  DockerCleanupCategory,
  DockerCleanupResult,
} from '../../domain/types/docker-cleanup.type';
import {
  isActiveContainerState,
  parseDockerReclaimableToBytes,
  parseDockerSizeToBytes,
  parseDockerSystemDfJson,
  type DockerSystemDfJson,
} from '../../../common/utils/docker-disk-usage.util';
import {
  DOCKER_CLIENT,
  type IDockerClient,
} from '../../domain/gateways/docker-client.gateway.interface';
import {
  DOCKER_CLEANUP_GATEWAY,
  type IDockerCleanupGateway,
} from '../../domain/gateways/docker-cleanup.gateway.interface';
import {
  DOCKER_ARTIFACT_GATEWAY,
  type IDockerArtifactGateway,
} from '../../domain/gateways/docker-artifact.gateway.interface';

const ARTIFACT_PATHS = [
  'apps/backend/dist',
  'apps/frontend/dist',
  'apps/frontend/.next',
  'apps/frontend/standalone',
  'release',
];

interface ParsedDfSections {
  images: DockerCleanupCandidateItem[];
  containers: DockerCleanupCandidateItem[];
  volumes: DockerCleanupCandidateItem[];
  buildCache: DockerCleanupCandidateItem[];
}

const EMPTY_SECTIONS: ParsedDfSections = {
  images: [],
  containers: [],
  volumes: [],
  buildCache: [],
};

/** 이름 없이 만들어진 볼륨에 엔진이 붙이는 표시 */
const ANONYMOUS_VOLUME_LABEL = /(?:^|,)com\.docker\.volume\.anonymous(?:=|,|$)/;

function normalizeImageId(id: string | undefined): string {
  return (id ?? '')
    .trim()
    .toLowerCase()
    .replace(/^sha256:/, '');
}

function shortId(id: string | undefined): string {
  return normalizeImageId(id).slice(0, 12);
}

function sizeOf(value: string | undefined): number {
  return parseDockerReclaimableToBytes(value ?? '0B');
}

@Injectable()
export class DockerCleanupService {
  private readonly logger = new Logger(DockerCleanupService.name);

  constructor(
    private readonly composeService: ComposeService,
    @Inject(DOCKER_CLEANUP_GATEWAY)
    private readonly dockerCleanupGateway: IDockerCleanupGateway,
    @Inject(DOCKER_ARTIFACT_GATEWAY)
    private readonly dockerArtifactGateway: IDockerArtifactGateway,
    @Inject(DOCKER_CLIENT) private readonly dockerClient: IDockerClient,
  ) {}

  async getCandidates(): Promise<DockerCleanupCandidates> {
    const [detailOutput, danglingOutput, orphanCandidates, artifactFiles] =
      await Promise.all([
        this.collectSafely(
          'Docker 상세 사용량',
          () => this.dockerCleanupGateway.getDetailedUsage(),
          '',
        ),
        this.collectSafely(
          'Dangling 이미지 목록',
          () => this.dockerCleanupGateway.listDanglingImageIds(),
          null as string | null,
        ),
        this.collectSafely(
          'Compose orphan 후보',
          () => this.collectComposeOrphans(),
          [] as DockerCleanupCandidateItem[],
        ),
        this.collectSafely(
          '배포 부산물 파일',
          () => this.dockerArtifactGateway.listArtifacts(ARTIFACT_PATHS),
          [] as DockerCleanupCandidateItem[],
        ),
      ]);

    const warnings = [
      detailOutput.warning,
      danglingOutput.warning,
      orphanCandidates.warning,
      artifactFiles.warning,
    ].filter((warning): warning is string => Boolean(warning));

    const detail = parseDockerSystemDfJson(detailOutput.value);
    if (!detail && !detailOutput.warning) {
      warnings.push('Docker 상세 사용량을 읽지 못해서 일부 정보만 표시합니다.');
    }
    const sections = detail
      ? this.toSections(detail, danglingOutput.value)
      : EMPTY_SECTIONS;

    const images = this.toCategory(sections.images);
    const containers = this.toCategory(sections.containers);
    const volumes = this.toCategory(sections.volumes);
    const buildCache = this.toCategory(sections.buildCache);
    const composeOrphans = this.toCategory(orphanCandidates.value, 0);
    const artifacts = this.toCategory(
      artifactFiles.value.map((item) => ({ ...item, readOnly: true })),
      0,
    );

    return {
      images,
      containers,
      volumes,
      buildCache,
      composeOrphans,
      artifactFiles: artifacts,
      summary: {
        reclaimableBytes:
          images.reclaimableBytes +
          containers.reclaimableBytes +
          volumes.reclaimableBytes +
          buildCache.reclaimableBytes,
        readOnlyBytes: composeOrphans.totalBytes + artifacts.totalBytes,
        totalCandidates:
          images.items.length +
          containers.items.length +
          volumes.items.length +
          buildCache.items.length +
          composeOrphans.items.length +
          artifacts.items.length,
        warningCount: warnings.length,
      },
      warnings,
    };
  }

  async pruneDanglingImages(
    dryRun: boolean = true,
  ): Promise<DockerCleanupResult> {
    const candidates = (await this.getCandidates()).images.items;
    if (dryRun) {
      return this.createDryRunResult(candidates);
    }

    const output = await this.dockerCleanupGateway.pruneDanglingImages();
    return this.createExecResult(candidates, output);
  }

  async pruneExitedContainers(
    dryRun: boolean = true,
    selectedIds: string[] = [],
  ): Promise<DockerCleanupResult> {
    const exited = (await this.getCandidates()).containers.items;
    // 일부러 꺼 둔 컨테이너도 있으므로 지울 때는 사람이 고른 것만, 지금도 꺼져 있는 것만 지운다.
    const candidates = selectedIds.length
      ? exited.filter((item) => selectedIds.includes(item.id))
      : exited;
    if (dryRun) {
      return this.createDryRunResult(candidates);
    }
    if (selectedIds.length === 0) {
      throw new BadRequestException('지울 컨테이너를 하나 이상 골라 주세요.');
    }
    const missing = selectedIds.filter(
      (id) => !exited.some((item) => item.id === id),
    );
    if (missing.length > 0) {
      throw new BadRequestException(
        `꺼진 컨테이너 목록에 없어 지우지 않았습니다: ${missing.join(', ')}`,
      );
    }

    const output = await this.dockerCleanupGateway.removeContainers(
      candidates.map((item) => item.id),
    );
    return this.createExecResult(candidates, output);
  }

  async pruneDanglingVolumes(
    dryRun: boolean = true,
  ): Promise<DockerCleanupResult> {
    const category = (await this.getCandidates()).volumes;
    if (dryRun) {
      return this.createDryRunResult(category.items);
    }
    if (category.items.length === 0) {
      return {
        success: true,
        dryRun: false,
        reclaimedBytes: 0,
        removedCount: 0,
        items: [],
      };
    }

    // 지금 다시 잰 후보(연결 없는 익명 볼륨)만 이름으로 지운다. 이름 있는 볼륨은 건드리지 않는다.
    const output = await this.dockerCleanupGateway.removeVolumes(
      category.items.map((item) => item.id),
    );
    return this.createExecResult(
      category.items,
      output,
      category.reclaimableBytes,
    );
  }

  async pruneBuildCache(dryRun: boolean = true): Promise<DockerCleanupResult> {
    const category = (await this.getCandidates()).buildCache;
    if (dryRun) {
      return {
        success: true,
        dryRun: true,
        reclaimedBytes: category.reclaimableBytes,
        removedCount: category.items.length,
        items: category.items,
      };
    }

    const output = await this.dockerCleanupGateway.pruneBuildCache();
    return this.createExecResult(
      category.items,
      output,
      category.reclaimableBytes,
    );
  }

  private toCategory(
    items: DockerCleanupCandidateItem[],
    reclaimableBytes?: number,
  ): DockerCleanupCategory {
    return {
      items,
      totalBytes: items.reduce((sum, item) => sum + item.size, 0),
      reclaimableBytes:
        reclaimableBytes ??
        items.reduce((sum, item) => sum + (item.reclaimable ?? item.size), 0),
    };
  }

  private createDryRunResult(
    items: DockerCleanupCandidateItem[],
  ): DockerCleanupResult {
    return {
      success: true,
      dryRun: true,
      reclaimedBytes: items.reduce(
        (sum, item) => sum + (item.reclaimable ?? item.size),
        0,
      ),
      removedCount: items.length,
      items,
    };
  }

  private createExecResult(
    items: DockerCleanupCandidateItem[],
    output: string,
    fallbackBytes?: number,
  ): DockerCleanupResult {
    return {
      success: true,
      dryRun: false,
      reclaimedBytes: this.extractReclaimedBytes(output) ?? fallbackBytes ?? 0,
      removedCount: this.extractRemovedCount(output) || items.length,
      items,
    };
  }

  private extractRemovedCount(output: string): number {
    return output
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => {
        return (
          line.startsWith('Deleted') ||
          line.startsWith('Untagged:') ||
          line.startsWith('deleted:')
        );
      }).length;
  }

  private extractReclaimedBytes(output: string): number | null {
    const match =
      output.match(/Total reclaimed space:\s*([0-9.]+\s*[A-Za-z]+)/i) ??
      output.match(/Total:\s*([0-9.]+\s*[A-Za-z]+)/i);

    if (!match?.[1]) {
      return null;
    }

    return parseDockerSizeToBytes(match[1]);
  }

  /**
   * 상세 사용량에서 정리 버튼이 실제로 지우는 것만 후보로 고른다.
   * 미리 보기 숫자와 실제 정리 결과가 어긋나지 않게 각 명령의 기준을 그대로 따른다.
   */
  private toSections(
    detail: DockerSystemDfJson,
    danglingOutput: string | null,
  ): ParsedDfSections {
    const danglingIds =
      danglingOutput === null
        ? null
        : new Set(
            danglingOutput
              .split('\n')
              .map(normalizeImageId)
              .filter((id) => /^[0-9a-f]{12,64}$/.test(id)),
          );

    // image prune 은 태그 없는(dangling) 이미지 중 컨테이너가 쓰지 않는 것만 지운다.
    // 다이제스트로 고정해 받은 이미지는 목록에 <none> 으로 보여도 dangling 이 아니라 지우지 않는다.
    const images = (detail.Images ?? [])
      .filter(
        (image) =>
          danglingIds?.has(normalizeImageId(image.ID)) &&
          image.Containers === '0',
      )
      .map((image) => ({
        id: shortId(image.ID),
        label: `${image.Repository ?? '<none>'}:${image.Tag ?? '<none>'}`,
        detail: `${image.UniqueSize ?? image.Size ?? '0B'} unique · ${image.Containers} containers`,
        size: sizeOf(image.Size),
        reclaimable: sizeOf(image.UniqueSize ?? image.Size),
      }));

    // 대시보드의 회수 가능과 같은 기준: 만들어만 두었거나(created) 죽은(dead) 컨테이너도 꺼진 것으로 본다.
    const containers = (detail.Containers ?? [])
      .filter((container) => !isActiveContainerState(container.State))
      .map((container) => ({
        id: shortId(container.ID),
        label: container.Names ?? shortId(container.ID),
        detail: `${container.Image ?? ''} · ${container.LocalVolumes ?? '0'} volumes`,
        size: sizeOf(container.Size),
        state: container.Status ?? container.State,
      }));

    // volume prune 기준과 같게, 이름 없이 만들어졌고 어떤 컨테이너와도 연결되지 않은 볼륨만 고른다.
    const volumes = (detail.Volumes ?? [])
      .filter(
        (volume) =>
          volume.Links === '0' &&
          ANONYMOUS_VOLUME_LABEL.test(volume.Labels ?? ''),
      )
      .map((volume) => ({
        id: volume.Name ?? '',
        label: volume.Name ?? '',
        detail: '0 links',
        size: sizeOf(volume.Size),
        reclaimable: sizeOf(volume.Size),
      }));

    // 다른 빌더와 함께 쓰는 캐시는 지워도 공간이 돌아오지 않아 회수 가능에서 뺀다.
    const buildCache = (detail.BuildCache ?? [])
      .filter((entry) => entry.InUse !== 'true')
      .map((entry) => ({
        id: entry.ID ?? '',
        label: entry.ID ?? '',
        detail: `${entry.CacheType ?? ''} · ${entry.LastUsedSince ?? ''} · usage ${entry.UsageCount ?? '0'}`,
        size: sizeOf(entry.Size),
        reclaimable: entry.Shared === 'true' ? 0 : sizeOf(entry.Size),
      }));

    return { images, containers, volumes, buildCache };
  }

  private async collectComposeOrphans(): Promise<DockerCleanupCandidateItem[]> {
    const composeServices = new Set(this.composeService.listServices());
    const containers = await this.dockerClient.listContainers(true);
    const candidates: DockerCleanupCandidateItem[] = [];

    for (const container of containers) {
      const inspected = await this.dockerClient.inspectContainer(container.id);
      const labels = inspected?.Config?.Labels ?? {};
      const composeService = labels['com.docker.compose.service'];
      const composeProject = labels['com.docker.compose.project'];

      if (!composeService || !composeProject) {
        continue;
      }

      if (composeProject !== 'kscold-control') {
        continue;
      }

      if (composeServices.has(composeService)) {
        continue;
      }

      candidates.push({
        id: container.id,
        label: container.name,
        detail: `${composeProject} · ${composeService}`,
        size: 0,
        state: container.state,
        readOnly: true,
      });
    }

    return candidates;
  }

  private async collectSafely<T>(
    label: string,
    collect: () => Promise<T>,
    fallback: T,
  ): Promise<{ value: T; warning?: string }> {
    try {
      return { value: await collect() };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : '알 수 없는 오류가 발생했습니다.';

      this.logger.warn(`${label} 수집에 실패했습니다: ${message}`);

      return {
        value: fallback,
        warning: `${label} 수집에 실패해서 일부 정보만 표시합니다.`,
      };
    }
  }
}
