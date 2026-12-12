import {
  MoreHorizontal,
  Play,
  Square,
  Trash2,
  Download,
  Globe,
  Database,
  ScrollText,
  RotateCw,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useModalStore, usePermissions } from '@/shared/model';
import { PERMISSIONS } from '@/shared/config/permissions';
import { containerState, states } from '../lib/container-list';
import type { Container } from '@/entities/container';
import { backupService } from '../api/mongodb-backup.service';
import { ContainerLogsDialog } from './ContainerLogsDialog';
import { containerOpsService } from '../api/container-ops.service';

interface ContainerCardProps {
  container: Container;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onDelete: (container: Container) => void;
  onImport?: (dockerId: string) => void;
}

export function ContainerCard({
  container,
  onStart,
  onStop,
  onDelete,
  onImport,
}: ContainerCardProps) {
  const { hasPermission, checkPermission } = usePermissions();
  const [expanded, setExpanded] = useState(false);
  const canUpdate = hasPermission(PERMISSIONS.DOCKER_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.DOCKER_DELETE);
  const importAction =
    !container.isManaged && hasPermission(PERMISSIONS.DOCKER_CREATE)
      ? onImport
      : undefined;
  const canBackup =
    container.mongoBackup && hasPermission(PERMISSIONS.SYSTEM_WRITE);
  const canProxy = hasPermission(PERMISSIONS.SYSTEM_READ);
  const navigate = useNavigate();
  const [backupState, setBackupState] = useState<
    'idle' | 'loading' | 'done' | 'error'
  >('idle');
  const [backupMsg, setBackupMsg] = useState('');
  const [logsOpen, setLogsOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const { showConfirm, showAlert } = useModalStore();

  const handleRestart = () =>
    checkPermission(PERMISSIONS.DOCKER_UPDATE, () =>
      showConfirm(
        `${container.name} 컨테이너를 재시작할까요? 잠깐 접속이 끊길 수 있습니다.`,
        async () => {
          setRestarting(true);
          try {
            await containerOpsService.restart(container.dockerId);
            showAlert(`${container.name} 를 재시작했습니다.`);
          } catch (e) {
            showAlert(
              e instanceof Error ? e.message : '재시작하지 못했습니다.',
              '재시작 실패',
            );
          } finally {
            setRestarting(false);
          }
        },
        '컨테이너 재시작',
      ),
    );

  const handleBackup = async () => {
    setBackupState('loading');
    setBackupMsg('');
    try {
      const data = await backupService.backupMongodb(container.name);
      setBackupState('done');
      setBackupMsg(`완료 (${data.size})`);
      setTimeout(() => setBackupState('idle'), 4000);
    } catch {
      setBackupState('error');
      setBackupMsg('DB 백업에 실패했습니다.');
      setTimeout(() => setBackupState('idle'), 4000);
    }
  };

  const handleConnectProxy = () => {
    // upstream으로 사용할 첫 번째 내부 포트를 찾는다
    const ports = Object.keys(container.ports);
    const mainPort = ports.find((p) => p !== '22') || ports[0] || '8080';
    const upstream = `http://${container.name}:${mainPort}`;
    navigate(
      `/nginx?upstream=${encodeURIComponent(upstream)}&name=${encodeURIComponent(container.name)}`,
    );
  };

  const state = containerState(container.liveStatus);
  const label = states.find(([key]) => key === state)?.[1];
  const running = state === 'running';
  const canStart = canUpdate && (state === 'created' || state === 'stopped');
  const canStop = canUpdate && running;
  const hasActions = Boolean(
    canStart || canStop || canDelete || importAction || canBackup || canProxy,
  );
  const color = running
    ? 'text-emerald-300'
    : state === 'failed'
      ? 'text-rose-300'
      : state === 'stopped'
        ? 'text-gray-300'
        : 'text-amber-300';
  const action =
    'flex min-h-11 items-center justify-center gap-2 rounded-lg bg-gray-800 px-2 text-sm text-gray-200 hover:bg-gray-700 disabled:opacity-50';
  const ports = Object.entries(container.ports);
  return (
    <article
      aria-label={container.name}
      className="flex h-full min-w-0 flex-col rounded-lg border border-gray-800 bg-gray-900 p-3 sm:p-4"
    >
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 font-medium ${color}`}
          title={container.liveStatus}
        >
          <span className="size-1.5 rounded-full bg-current" />
          {label}
        </span>
        <span className="ml-auto text-gray-400">
          {container.isManaged ? '관리 중' : '외부'}
        </span>
      </div>
      <h3 className="mt-2 text-base font-semibold text-white [overflow-wrap:anywhere]">
        {container.name}
      </h3>
      <p className="mt-0.5 text-xs text-gray-400 [overflow-wrap:anywhere]">
        {container.image}
      </p>
      <div className="my-3 space-y-2 text-sm">
        <dl className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <dt className="text-xs text-gray-400">CPU 제한</dt>
            <dd className="text-gray-200">
              {container.resources.cpus > 0
                ? `${container.resources.cpus}코어`
                : '무제한'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-gray-400">메모리 제한</dt>
            <dd className="text-gray-200 [overflow-wrap:anywhere]">
              {container.resources.memory === '0'
                ? '무제한'
                : container.resources.memory}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
          <span>포트</span>
          {ports.length ? (
            ports.map(([internal, external]) => (
              <span
                key={internal}
                className="rounded bg-gray-800 px-1.5 py-0.5 font-mono text-gray-200 [overflow-wrap:anywhere]"
              >
                {external}→{internal}
              </span>
            ))
          ) : (
            <span>없음</span>
          )}
        </div>
        {container.externalAccess && (
          <div className="flex flex-col gap-1.5 mt-2 pt-2 border-t border-gray-700">
            <span className="text-blue-400 font-medium text-xs">외부 접속</span>
            {container.externalAccess.ssh && (
              <div className="text-xs">
                <span className="text-gray-400">SSH:</span>
                <code className="ml-1 text-green-400 bg-gray-900 px-1.5 py-0.5 rounded text-xs break-all">
                  {container.externalAccess.ssh}
                </code>
              </div>
            )}
            {container.externalAccess.http && (
              <div className="text-xs">
                <span className="text-gray-400">HTTP:</span>
                <a
                  href={container.externalAccess.http}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 text-blue-400 hover:text-blue-300 underline break-all"
                >
                  {container.externalAccess.http}
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto flex items-center gap-2">
        <button
          type="button"
          aria-label={`${container.name} 로그 보기`}
          title="로그 보기"
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-gray-700 text-sm text-sky-200 hover:bg-gray-800"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            setLogsOpen(true);
          }}
        >
          <ScrollText size={16} /> 로그
        </button>
        {hasActions && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${container.name} 작업`}
            title="컨테이너 작업"
            className={`${action} min-w-20 aria-expanded:bg-blue-950 aria-expanded:text-blue-200`}
            onClick={() => setExpanded((value) => !value)}
          >
            <MoreHorizontal size={17} />
            작업
          </button>
        )}
      </div>
      {expanded && hasActions && (
        <div
          role="group"
          aria-label={`${container.name} 작업 목록`}
          className="mt-2 grid grid-cols-2 gap-2"
        >
          {canStop && (
            <>
              <button
                type="button"
                className={action}
                onClick={() =>
                  checkPermission(PERMISSIONS.DOCKER_UPDATE, () =>
                    onStop(container.id),
                  )
                }
              >
                <Square size={15} />
                중지
              </button>
              <button
                type="button"
                className={action}
                onClick={handleRestart}
                disabled={restarting}
                aria-label={`${container.name} 재시작`}
              >
                <RotateCw
                  size={15}
                  className={restarting ? 'motion-safe:animate-spin' : ''}
                />
                재시작
              </button>
            </>
          )}
          {canStart && (
            <button
              type="button"
              className={action}
              onClick={() =>
                checkPermission(PERMISSIONS.DOCKER_UPDATE, () =>
                  onStart(container.id),
                )
              }
            >
              <Play size={15} />
              시작
            </button>
          )}
          {importAction && (
            <button
              type="button"
              className={action}
              onClick={() =>
                checkPermission(PERMISSIONS.DOCKER_CREATE, () =>
                  importAction(container.dockerId),
                )
              }
            >
              <Download size={15} />
              가져오기
            </button>
          )}
          {canProxy && (
            <button
              type="button"
              className={action}
              onClick={handleConnectProxy}
            >
              <Globe size={15} />
              프록시 연결
            </button>
          )}
          {canBackup && (
            <button
              type="button"
              className={action}
              title="MongoDB 백업"
              disabled={backupState === 'loading'}
              onClick={handleBackup}
            >
              <Database size={15} />
              {backupState === 'loading' ? '백업 중' : 'DB 백업'}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              className={`${action} text-rose-300`}
              onClick={() =>
                checkPermission(PERMISSIONS.DOCKER_DELETE, () =>
                  onDelete(container),
                )
              }
            >
              <Trash2 size={15} />
              삭제
            </button>
          )}
        </div>
      )}
      {canBackup && (backupState === 'error' || backupState === 'done') && (
        <p
          role={backupState === 'error' ? 'alert' : 'status'}
          className={`mt-2 text-sm [overflow-wrap:anywhere] ${backupState === 'error' ? 'text-rose-300' : 'text-emerald-300'}`}
        >
          {backupMsg}
        </p>
      )}
      <ContainerLogsDialog
        open={logsOpen}
        dockerId={container.dockerId}
        name={container.name}
        onClose={() => setLogsOpen(false)}
      />
    </article>
  );
}
