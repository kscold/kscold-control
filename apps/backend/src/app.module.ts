import { APP_INTERCEPTOR } from '@nestjs/core';
import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { AuthModule } from './auth/auth.module';
import { TerminalModule } from './terminal/terminal.module';
import { RemoteDesktopModule } from './remote-desktop/remote-desktop.module';
import { DockerModule } from './docker/docker.module';
import { SystemModule } from './system/system.module';
import { RbacModule } from './rbac/rbac.module';
import { LogsModule } from './logs/logs.module';
import { NginxModule } from './nginx/nginx.module';
import { UpnpModule } from './upnp/upnp.module';
import { ClaudeChatModule } from './claude-chat/claude-chat.module';
import { OpenAIChatModule } from './openai-chat/openai-chat.module';
import { RepositoryModule } from './repository/repository.module';
import { AuditModule } from './audit/audit.module';
import { SecurityModule } from './security/security.module';
import { KeyManagementModule } from './key-management/key-management.module';
import { ReleaseModule } from './release/release.module';
import { BackupModule } from './backup/backup.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { CiQueueModule } from './ci-queue/ci-queue.module';

// 도메인 엔티티 (클린 아키텍처)
import { User } from './rbac/domain/entities/user.entity';
import { Role } from './rbac/domain/entities/role.entity';
import { Permission } from './rbac/domain/entities/permission.entity';
import { KeyManagementTargetAccess } from './rbac/domain/entities/key-management-target-access.entity';
import { BackupTargetAccess } from './rbac/domain/entities/backup-target-access.entity';
import { Session } from './terminal/domain/entities/session.entity';
import { Message } from './terminal/domain/entities/message.entity';
import { Container } from './docker/domain/entities/container.entity';
import { TopologyNodeLayout } from './docker/domain/entities/topology-node-layout.entity';
import { Project } from './repository/domain/entities/project.entity';
import { IpBan } from './security/domain/entities/ip-ban.entity';
import { LoginAttempt } from './security/domain/entities/login-attempt.entity';
import { SecretBackup } from './key-management/domain/entities/secret-backup.entity';
import { SshKeyVaultEntry } from './key-management/domain/entities/ssh-key-vault.entity';
import { KeyManagementTargetEntity } from './key-management/domain/entities/key-management-target.entity';
import { BackupTarget } from './backup/domain/entities/backup-target.entity';
import { BackupRun } from './backup/domain/entities/backup-run.entity';
import { WorktreeCleanupTarget } from './maintenance/domain/entities/worktree-cleanup-target.entity';
import { WorktreeCleanupRun } from './maintenance/domain/entities/worktree-cleanup-run.entity';
import { StorageTrimRun } from './maintenance/domain/entities/storage-trim-run.entity';
import { AuthSession } from './auth/domain/entities/auth-session.entity';
import { UserMfa } from './auth/mfa/domain/entities/user-mfa.entity';
import { ServiceMonitor } from './uptime/domain/entities/service-monitor.entity';
import { ServiceMonitorCheck } from './uptime/domain/entities/service-monitor-check.entity';
import { UptimeModule } from './uptime/uptime.module';
import { SystemMetricSample } from './system/domain/entities/system-metric-sample.entity';

import { HttpLoggerMiddleware } from './common/middleware/http-logger.middleware';
import {
  AuditInterceptor,
  ImpersonationReadOnlyInterceptor,
} from './common/interceptors';
import { shouldSynchronizeDatabase } from './common/utils/database-synchronize.util';
import { frontendServingOptions } from './common/utils/frontend-serving.util';

@Module({
  imports: [
    // 환경 변수
    ConfigModule.forRoot({ isGlobal: true }),

    // 스케줄러 (SSL 인증서 자동 갱신 등)
    ScheduleModule.forRoot(),

    // React 빌드 파일 서빙 (프로덕션)
    ServeStaticModule.forRoot(frontendServingOptions()),

    // TypeORM + PostgreSQL
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      entities: [
        User,
        Role,
        Permission,
        KeyManagementTargetAccess,
        BackupTargetAccess,
        Session,
        Message,
        Container,
        TopologyNodeLayout,
        Project,
        IpBan,
        LoginAttempt,
        SecretBackup,
        SshKeyVaultEntry,
        KeyManagementTargetEntity,
        BackupTarget,
        BackupRun,
        WorktreeCleanupTarget,
        WorktreeCleanupRun,
        StorageTrimRun,
        AuthSession,
        UserMfa,
        ServiceMonitor,
        ServiceMonitorCheck,
        SystemMetricSample,
      ],
      synchronize: shouldSynchronizeDatabase(),
      logging: process.env.NODE_ENV !== 'production',
    }),

    // 기능 모듈
    AuthModule,
    TerminalModule,
    RemoteDesktopModule,
    UptimeModule,
    DockerModule,
    SystemModule,
    RbacModule,
    LogsModule,
    AuditModule,
    NginxModule,
    UpnpModule,
    ClaudeChatModule,
    OpenAIChatModule,
    RepositoryModule,
    SecurityModule,
    KeyManagementModule,
    ReleaseModule,
    BackupModule,
    MaintenanceModule,
    CiQueueModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ImpersonationReadOnlyInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Express 5: 이름 없는 '*' 대신 named 와일드카드('{*splat}')를 사용한다.
    consumer.apply(HttpLoggerMiddleware).forRoutes('{*splat}');
  }
}
