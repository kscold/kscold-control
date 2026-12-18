import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PERMISSIONS } from '../../../common/constants/permissions';
import { Audit, RequirePermissions } from '../../../common/decorators';
import { PermissionsGuard } from '../../../common/guards';
import { ManageCiQueueUseCase } from '../../application/use-cases';

/**
 * CI/CD 대기열 컨트롤러
 * 조회는 시스템 조회 권한, 일시 정지·취소·정리는 시스템 변경 권한이 필요하다.
 */
@Controller('ci-queue')
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
export class CiQueueController {
  constructor(private readonly queue: ManageCiQueueUseCase) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SYSTEM_READ)
  status() {
    return this.queue.status();
  }

  @Post('pause')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SYSTEM_WRITE)
  @Audit({
    domain: 'maintenance',
    action: 'ci-queue.pause',
    summary: () => 'CI/CD 대기열을 일시 정지했습니다.',
    targetType: 'ci-queue',
    targetId: () => 'host',
  })
  pause() {
    return this.queue.setPaused(true);
  }

  @Post('resume')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SYSTEM_WRITE)
  @Audit({
    domain: 'maintenance',
    action: 'ci-queue.resume',
    summary: () => 'CI/CD 대기열을 다시 시작했습니다.',
    targetType: 'ci-queue',
    targetId: () => 'host',
  })
  resume() {
    return this.queue.setPaused(false);
  }

  @Post('jobs/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SYSTEM_WRITE)
  @Audit({
    domain: 'maintenance',
    action: 'ci-queue.cancel',
    summary: () => '대기 중인 CI/CD 작업을 취소했습니다.',
    targetType: 'ci-queue-job',
    targetId: (ctx) => ctx.params.id,
  })
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.queue.cancel(id);
  }

  @Post('jobs/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SYSTEM_WRITE)
  @Audit({
    domain: 'maintenance',
    action: 'ci-queue.resolve',
    summary: () => '연락이 끊긴 CI/CD 작업을 중단으로 정리했습니다.',
    targetType: 'ci-queue-job',
    targetId: (ctx) => ctx.params.id,
  })
  resolve(@Param('id', ParseUUIDPipe) id: string) {
    return this.queue.resolve(id);
  }
}
