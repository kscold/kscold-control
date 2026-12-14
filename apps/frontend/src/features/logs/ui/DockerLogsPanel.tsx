import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { SelectField } from '@/shared/ui/FormControls';
import { buildLogView, downloadLabelFor } from '../lib/log-lines';
import { useDockerContainers } from '../model/useDockerContainers';
import { useLogs } from '../model/useLogs';
import type { LogLevelFilter, LogLineCount } from '../model/logs.types';
import { DockerLogControls } from './DockerLogControls';
import { LogActions } from './LogActions';
import { LogFilterBar } from './LogFilterBar';
import { LogToolButton } from './LogToolButton';
import { LogViewport } from './LogViewport';

const LINE_COUNTS: LogLineCount[] = [
  50,
  100,
  200,
  500,
  1000,
  5000,
  10000,
  'all',
];
/** 실시간을 켰을 때 연결 상태. 실패는 오류 문구로 따로 보인다 */
const STREAM_STATUS: Partial<
  Record<string, { text: string; className: string }>
> = {
  connecting: { text: '연결하는 중…', className: 'text-gray-300' },
  live: { text: '실시간으로 받는 중', className: 'text-emerald-300' },
  reconnecting: { text: '다시 연결하는 중…', className: 'text-amber-300' },
};

/** 아무 컨테이너나 골라 출력·보관 기록을 보는 화면 (Docker 권한이 있을 때만) */
export function DockerLogsPanel() {
  const containers = useDockerContainers();
  const selected = containers.dockerContainers.find(
    (container) => container.id === containers.selectedContainer,
  );
  const model = useLogs({
    selectedContainer: containers.selectedContainer,
    selectedContainerName: selected?.name ?? '',
    loadDockerContainers: containers.loadDockerContainers,
    initialType: 'docker',
  });
  const [level, setLevel] = useState<LogLevelFilter>('all');
  const [wrap, setWrap] = useState(true);
  const view = useMemo(
    () => buildLogView(model.logs, model.searchTerm, level),
    [model.logs, model.searchTerm, level],
  );
  const busy = model.isLoading || containers.loadingContainers;
  const filtered = Boolean(model.searchTerm.trim()) || level !== 'all';
  const streamStatus = model.autoRefresh
    ? STREAM_STATUS[model.streamStatus]
    : undefined;
  const emptyMessage = !containers.selectedContainer
    ? containers.loadingContainers
      ? '컨테이너를 찾는 중…'
      : '볼 수 있는 컨테이너가 없습니다.'
    : '아직 쌓인 로그가 없습니다.';
  // 기간 입력 오류는 조회 조건 옆에 이미 보이므로 여기서는 읽기 실패만 다룬다
  const error = model.logError ?? containers.loadError ?? null;

  const reload = () => {
    if (!containers.selectedContainer || containers.loadError)
      void containers.loadDockerContainers();
    if (containers.selectedContainer) void model.loadLogs();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="mr-auto flex min-w-0 flex-1 basis-64 gap-2">
          <SelectField
            aria-label="컨테이너"
            value={containers.selectedContainer}
            disabled={!containers.dockerContainers.length}
            onChange={(event) =>
              containers.setSelectedContainer(event.target.value)
            }
            className="min-w-0 flex-1"
          >
            {!containers.dockerContainers.length && (
              <option value="">컨테이너 없음</option>
            )}
            {containers.dockerContainers.map((container) => (
              <option key={container.id} value={container.id}>
                {container.name} ({container.status})
              </option>
            ))}
          </SelectField>
          <LogToolButton
            icon={RefreshCw}
            label="컨테이너 목록 새로고침"
            busy={containers.loadingContainers}
            disabled={containers.loadingContainers}
            onClick={containers.loadDockerContainers}
          />
        </div>
        <LogActions
          busy={busy}
          onRefresh={reload}
          refreshDisabled={Boolean(model.rangeError)}
          live={model.autoRefresh}
          onLiveChange={model.setAutoRefresh}
          liveDisabled={!model.canUseLiveStream}
          onDownload={() =>
            model.downloadLogs(
              filtered
                ? {
                    lines: view.lines.map((line) => line.text),
                    filtered: true,
                  }
                : undefined,
            )
          }
          downloadDisabled={
            !view.lines.length || Boolean(model.logError) || busy
          }
          downloadLabel={downloadLabelFor(model.searchTerm, level)}
        >
          <SelectField
            aria-label="읽을 줄 수"
            title="끝에서부터 몇 줄을 읽을지"
            value={model.lineCount}
            onChange={(event) => {
              const count = LINE_COUNTS.find(
                (value) => String(value) === event.target.value,
              );
              if (count) model.setLineCount(count);
            }}
            className="w-[6.5rem] shrink-0"
          >
            {LINE_COUNTS.map((value) => (
              <option key={value} value={value}>
                {value === 'all' ? '전체' : `${value.toLocaleString()}줄`}
              </option>
            ))}
          </SelectField>
        </LogActions>
      </div>
      {selected && <DockerLogControls model={model} />}
      <LogFilterBar
        searchTerm={model.searchTerm}
        onSearchTermChange={model.setSearchTerm}
        level={level}
        onLevelChange={setLevel}
        errors={view.errors}
        warnings={view.warnings}
        wrap={wrap}
        onWrapChange={setWrap}
      />
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
        <span>{model.isArchiveMode ? '보관된 기록' : '컨테이너 출력'}</span>
        <span className="tabular-nums">
          {filtered
            ? `${view.lines.length.toLocaleString()} / ${model.logs.length.toLocaleString()}줄`
            : `${model.logs.length.toLocaleString()}줄`}
        </span>
        {streamStatus && (
          <span className={streamStatus.className}>{streamStatus.text}</span>
        )}
        {model.streamError && (
          <span role="alert" className="text-amber-300">
            {model.streamError}
          </span>
        )}
        {model.logs.length > 0 && error && (
          <span role="alert" className="text-amber-300">
            {error}
          </span>
        )}
      </div>
      <LogViewport
        view={view}
        totalLines={model.logs.length}
        searchTerm={model.searchTerm}
        wrap={wrap}
        follow={model.autoRefresh}
        isLoading={busy}
        emptyMessage={emptyMessage}
        error={error}
      />
    </div>
  );
}
