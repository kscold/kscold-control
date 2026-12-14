import { Injectable } from '@nestjs/common';
import {
  logServiceSettings,
  sourceNeedsDocker,
} from '../config/log-services.config';
import type { LogServiceSummary } from '../../domain/types/log.type';

export interface LogServiceList {
  services: LogServiceSummary[];
  problems: string[];
}

/**
 * 시스템 로그 화면의 서비스 목록 (GET /logs/services).
 * 컨테이너 이름·파일 경로는 내려 주지 않고, Docker 권한이 없으면 Docker 로 읽는 로그는 뺀다.
 */
@Injectable()
export class ListLogServicesUseCase {
  execute(canReadDocker: boolean): LogServiceList {
    const { services, problems } = logServiceSettings();
    return {
      services: services
        .map((service) => ({
          id: service.id,
          name: service.name,
          sources: service.sources
            .filter((source) => canReadDocker || !sourceNeedsDocker(source))
            .map(({ id, label, kind }) => ({ id, label, kind })),
        }))
        .filter((service) => service.sources.length > 0),
      problems,
    };
  }
}
