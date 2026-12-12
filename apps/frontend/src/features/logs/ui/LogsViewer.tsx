import { useEffect } from 'react';
import { Activity, Download, RefreshCw } from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import { useLogs } from '../model/useLogs';
import { useDockerContainers } from '../model/useDockerContainers';
import type { LogType, LogLineCount } from '../model/logs.types';
import { DockerLogControls } from './DockerLogControls';
import { LogToolButton } from './LogToolButton';
import { LogOutput } from './LogOutput';
import { logInput } from './logs.styles';

const types: [LogType, string][] = [
  ['backend', 'Backend (stdout)'],
  ['pm2', 'PM2 (stdout + stderr)'],
  ['nginx-access', 'Nginx Access'],
  ['nginx-error', 'Nginx Error'],
  ['docker', 'Docker Container'],
  ['blog-backend', 'Blog Backend (stdout)'],
  ['blog-backend-err', 'Blog Backend (stderr)'],
  ['blog-access', 'Blog Access Log'],
  ['blog-frontend', 'Blog Frontend (stdout)'],
  ['blog-frontend-err', 'Blog Frontend (stderr)'],
];
const lines: LogLineCount[] = [50, 100, 200, 500, 1000];
const dockerLines: LogLineCount[] = [...lines, 5000, 10000, 'all'];

export function LogsViewer() {
  const { hasPermission } = usePermissions();
  const dockerAllowed = hasPermission(PERMISSIONS.DOCKER_READ);
  const {
    dockerContainers,
    selectedContainer,
    setSelectedContainer,
    loadDockerContainers,
    loadingContainers,
    loadError,
  } = useDockerContainers();
  const selected = dockerContainers.find(
    (container) => container.id === selectedContainer,
  );
  const model = useLogs({
    selectedContainer,
    selectedContainerName: selected?.name ?? '',
    loadDockerContainers,
  });
  const { logType, setLogType } = model;
  const docker = logType === 'docker';
  const available = types.filter(
    ([value]) => value !== 'docker' || dockerAllowed,
  );
  const options = docker ? dockerLines : lines;

  useEffect(() => {
    if (!dockerAllowed && docker) setLogType('backend');
  }, [dockerAllowed, docker, setLogType]);

  const busy = model.isLoading || (docker && loadingContainers);
  const empty =
    docker && !selectedContainer
      ? loadingContainers
        ? '컨테이너 조회 중…'
        : loadError
          ? ''
          : '조회할 컨테이너가 없습니다.'
      : model.rangeError
        ? ''
        : '로그가 없습니다.';
  const reload = () => {
    if (docker && (!selectedContainer || loadError))
      void loadDockerContainers();
    if (!docker || selectedContainer) void model.loadLogs();
  };

  return (
    <div className="flex h-full min-w-0 flex-col gap-2 overflow-y-auto bg-gray-950 p-3 sm:gap-3 sm:p-5">
      <header className="flex shrink-0 items-center gap-1.5">
        <h1 className="mr-auto text-lg font-bold text-white sm:text-2xl">
          시스템 로그
        </h1>
        <LogToolButton
          icon={RefreshCw}
          label="로그 새로고침"
          busy={busy}
          disabled={busy || Boolean(model.rangeError)}
          onClick={reload}
        />
        <LogToolButton
          icon={Activity}
          label="자동 갱신"
          active={model.autoRefresh}
          onClick={() => model.setAutoRefresh(!model.autoRefresh)}
          disabled={docker && !model.canUseLiveStream}
        />
        <LogToolButton
          icon={Download}
          label={model.searchTerm ? '검색 결과 다운로드' : '로그 다운로드'}
          onClick={model.downloadLogs}
          disabled={
            !model.filteredLogs.length || Boolean(model.logError) || busy
          }
        />
      </header>
      <div className="flex shrink-0 flex-wrap gap-2 lg:flex-nowrap">
        <select
          aria-label="로그 종류"
          value={logType}
          onChange={(event) => {
            const choice = available.find(
              ([value]) => value === event.target.value,
            );
            if (choice) setLogType(choice[0]);
          }}
          className={`${logInput} flex-1`}
        >
          {available.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="조회 줄 수"
          value={model.lineCount}
          onChange={(event) => {
            const count = options.find(
              (value) => String(value) === event.target.value,
            );
            if (count) model.setLineCount(count);
          }}
          className={`${logInput} max-w-28 shrink-0`}
        >
          {options.map((value) => (
            <option key={value} value={value}>
              {value === 'all' ? '전체' : `${value}줄`}
            </option>
          ))}
        </select>
        {docker && (
          <div className="flex min-w-0 basis-full gap-2 lg:flex-1">
            <select
              aria-label="컨테이너"
              value={selectedContainer}
              disabled={!dockerContainers.length}
              onChange={(event) => setSelectedContainer(event.target.value)}
              className={logInput}
            >
              {!dockerContainers.length && (
                <option value="">컨테이너 없음</option>
              )}
              {dockerContainers.map((container) => (
                <option key={container.id} value={container.id}>
                  {container.name} ({container.status})
                </option>
              ))}
            </select>
            <LogToolButton
              icon={RefreshCw}
              label="컨테이너 목록 새로고침"
              disabled={loadingContainers}
              onClick={loadDockerContainers}
              busy={loadingContainers}
            />
          </div>
        )}
      </div>
      {docker && loadError && (
        <p role="alert" className="text-sm text-amber-300">
          {loadError}
        </p>
      )}
      {docker && selected && <DockerLogControls model={model} />}
      <LogOutput model={model} empty={empty} />
    </div>
  );
}
