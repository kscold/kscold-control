import { Module } from '@nestjs/common';
import { ManageCiQueueUseCase } from './application/use-cases';
import { CI_QUEUE_GATEWAY } from './domain/gateways/ci-queue.gateway.interface';
import { HostCiQueueGateway } from './infrastructure/gateways/host-ci-queue.gateway';
import { CiQueueController } from './presentation/controllers/ci-queue.controller';

/**
 * CI/CD 대기열 모듈
 * 한 호스트에서 여러 서비스의 무거운 빌드·배포가 한 번에 하나씩 돌도록 줄 세운 상태를 보여주고 관리한다.
 */
@Module({
  controllers: [CiQueueController],
  providers: [
    ManageCiQueueUseCase,
    { provide: CI_QUEUE_GATEWAY, useFactory: () => new HostCiQueueGateway() },
  ],
})
export class CiQueueModule {}
