import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ConflictException, HttpStatus } from '@nestjs/common';
import { AUDIT_KEY, type AuditMeta } from '@/common/decorators';
import { PERMISSIONS } from '@/common/constants/permissions';
import { ManageCiQueueUseCase } from '@/ci-queue/application/use-cases';
import type { ICiQueueGateway } from '@/ci-queue/domain/gateways/ci-queue.gateway.interface';
import {
  HostCiQueueGateway,
  resolveQueueLibrary,
} from '@/ci-queue/infrastructure/gateways/host-ci-queue.gateway';
import { CiQueueController } from '@/ci-queue/presentation/controllers/ci-queue.controller';

const empty = { paused: false, running: null, waiting: [], history: [] };

function gatewayOf(overrides: Partial<ICiQueueGateway> = {}): ICiQueueGateway {
  return {
    snapshot: vi.fn(() => empty),
    setPaused: vi.fn(),
    cancel: vi.fn(() => true),
    resolve: vi.fn(() => true),
    ...overrides,
  };
}

describe('ManageCiQueueUseCase', () => {
  it('상태가 이미 바뀐 작업의 취소·정리는 409 로 알린다', () => {
    const useCase = new ManageCiQueueUseCase(
      gatewayOf({ cancel: () => false, resolve: () => false }),
    );
    expect(() => useCase.cancel('a')).toThrow(ConflictException);
    expect(() => useCase.resolve('a')).toThrow(ConflictException);
  });

  it('바꾼 뒤 최신 상태를 돌려준다', () => {
    const gateway = gatewayOf();
    const useCase = new ManageCiQueueUseCase(gateway);
    expect(useCase.setPaused(true)).toBe(empty);
    expect(gateway.setPaused).toHaveBeenCalledWith(true);
  });
});

describe('CiQueueController', () => {
  const controller = new CiQueueController({} as never);
  const permissionsOf = (handler: unknown) =>
    Reflect.getMetadata('permissions', handler as object);
  const changes = [
    controller.pause,
    controller.resume,
    controller.cancel,
    controller.resolve,
  ];

  it('조회는 시스템 조회, 변경은 시스템 변경 권한을 요구하고 감사 로그를 남긴다', () => {
    expect(permissionsOf(controller.status)).toEqual([PERMISSIONS.SYSTEM_READ]);
    for (const handler of changes) {
      expect(permissionsOf(handler)).toEqual([PERMISSIONS.SYSTEM_WRITE]);
      expect(Reflect.getMetadata('__httpCode__', handler)).toBe(HttpStatus.OK);
      expect(
        (Reflect.getMetadata(AUDIT_KEY, handler) as AuditMeta).domain,
      ).toBe('maintenance');
    }
  });

  it('실행 중인 작업을 강제로 끝내는 경로는 없다', () => {
    const routes = Object.getOwnPropertyNames(CiQueueController.prototype);
    expect(routes.sort()).toEqual(
      ['cancel', 'constructor', 'pause', 'resolve', 'resume', 'status'].sort(),
    );
  });
});

describe('HostCiQueueGateway', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), 'ci-queue-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it('명령줄 도구와 같은 대기열을 읽고 바꾼다', () => {
    const library = resolveQueueLibrary();
    const { openQueue } = createRequire(library)(library);
    const agent = openQueue(home);
    const first = agent.enqueue('web', 'ci');
    agent.claim(first);
    const second = agent.enqueue('api', 'cd');

    const gateway = new HostCiQueueGateway(home);
    gateway.setPaused(true);
    const state = gateway.snapshot();
    expect(state.paused).toBe(true);
    expect(state.running?.id).toBe(first);
    expect(state.waiting.map((job) => job.position)).toEqual([1]);
    expect(gateway.cancel(first)).toBe(false);
    expect(gateway.resolve(first)).toBe(false);
    expect(gateway.cancel(second)).toBe(true);
    agent.close();
  });
});
