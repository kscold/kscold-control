import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogsController } from './presentation/controllers/logs.controller';
import {
  LogFrontendErrorUseCase,
  GetLogsUseCase,
  GetPm2LogsUseCase,
  GetDockerContainersUseCase,
  GetDockerArchiveSourcesUseCase,
  GetDockerArchiveLogsUseCase,
  StreamDockerLogsUseCase,
  GetNginxStatusUseCase,
  GetSystemInfoUseCase,
  ListLogServicesUseCase,
  GetServiceLogsUseCase,
} from './application/use-cases';
import {
  FILE_LOG_READER,
  SERVICE_LOG_READER,
  DOCKER_LOG_READER,
  PM2_LOG_READER,
  SYSTEM_STATUS_READER,
} from './domain/repositories/log-reader.repository.interface';
import { FileLogReaderRepository } from './infrastructure/repositories/file-log-reader.repository';
import { DockerLogReaderRepository } from './infrastructure/repositories/docker-log-reader.repository';
import { Pm2LogReaderRepository } from './infrastructure/repositories/pm2-log-reader.repository';
import { SystemStatusReaderRepository } from './infrastructure/repositories/system-status-reader.repository';
import { ServiceLogReaderRepository } from './infrastructure/repositories/service-log-reader.repository';

@Module({
  imports: [AuthModule],
  controllers: [LogsController],
  providers: [
    LogFrontendErrorUseCase,
    GetLogsUseCase,
    GetPm2LogsUseCase,
    GetDockerContainersUseCase,
    GetDockerArchiveSourcesUseCase,
    GetDockerArchiveLogsUseCase,
    StreamDockerLogsUseCase,
    GetNginxStatusUseCase,
    GetSystemInfoUseCase,
    ListLogServicesUseCase,
    GetServiceLogsUseCase,
    { provide: FILE_LOG_READER, useClass: FileLogReaderRepository },
    { provide: SERVICE_LOG_READER, useClass: ServiceLogReaderRepository },
    { provide: DOCKER_LOG_READER, useClass: DockerLogReaderRepository },
    { provide: PM2_LOG_READER, useClass: Pm2LogReaderRepository },
    { provide: SYSTEM_STATUS_READER, useClass: SystemStatusReaderRepository },
  ],
})
export class LogsModule {}
