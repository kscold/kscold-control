import { useMemo, useState } from 'react';
import { SelectField } from '@/shared/ui/FormControls';
import { buildLogView, downloadLabelFor } from '../lib/log-lines';
import {
  SERVICE_LOG_LINE_COUNTS,
  useServiceLogs,
} from '../model/useServiceLogs';
import type {
  LogLevelFilter,
  LogServiceSummary,
  LogSourceKind,
  LogSourceSummary,
} from '../model/logs.types';
import { LogActions } from './LogActions';
import { LogFilterBar } from './LogFilterBar';
import { LogViewport } from './LogViewport';

const KIND_LABEL: Record<LogSourceKind, string> = {
  'control-out': 'Control 실행 출력',
  'control-err': 'Control 오류 출력',
  'control-http': 'Control 요청 기록',
  docker: '컨테이너 출력',
  'container-file': '컨테이너 안 로그 파일',
  'host-file': '이 컴퓨터의 로그 파일',
};

function timeOf(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleTimeString('ko-KR', { hour12: false });
}

function downloadLines(
  service: LogServiceSummary,
  source: LogSourceSummary,
  lines: string[],
  filtered: boolean,
) {
  const header = [
    `# service: ${service.name}`,
    `# log: ${source.label}`,
    `# exportedAt: ${new Date().toISOString()}`,
    filtered ? '# filtered: true' : null,
    `# totalLines: ${lines.length}`,
  ]
    .filter(Boolean)
    .join('\n');
  const blob = new Blob([`${header}\n\n${lines.join('\n')}`], {
    type: 'text/plain',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${source.id.replace(/[^a-zA-Z0-9_.-]/g, '_')}-${new Date()
    .toISOString()
    .replace(/[:.]/g, '-')}.log`;
  link.click();
  URL.revokeObjectURL(url);
}

interface ServiceLogsPanelProps {
  service: LogServiceSummary;
  source: LogSourceSummary;
  onSelectSource: (sourceId: string) => void;
}

/** Control·nginx·설정에 적은 서비스의 로그 하나를 보여 준다 */
export function ServiceLogsPanel({
  service,
  source,
  onSelectSource,
}: ServiceLogsPanelProps) {
  const model = useServiceLogs(source.id);
  const [searchTerm, setSearchTerm] = useState('');
  const [level, setLevel] = useState<LogLevelFilter>('all');
  const [wrap, setWrap] = useState(true);
  const view = useMemo(
    () => buildLogView(model.logs, searchTerm, level),
    [model.logs, searchTerm, level],
  );
  const filtered = Boolean(searchTerm.trim()) || level !== 'all';
  const readAt = timeOf(model.readAt);
  const error = model.requestError ?? model.readError;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={`${service.name} 로그 종류`}
          className="-mx-1 mr-auto flex min-w-0 max-w-full gap-1 overflow-x-auto px-1 [scrollbar-width:none] sm:flex-wrap"
        >
          {service.sources.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              aria-pressed={candidate.id === source.id}
              onClick={() => onSelectSource(candidate.id)}
              title={KIND_LABEL[candidate.kind]}
              className="min-h-9 shrink-0 whitespace-nowrap rounded-full border border-gray-700 px-3.5 text-sm text-gray-300 hover:border-gray-500 hover:text-white aria-pressed:border-transparent aria-pressed:font-semibold aria-pressed:control-highlight"
            >
              {candidate.label}
            </button>
          ))}
        </div>
        <LogActions
          busy={model.isLoading}
          onRefresh={() => void model.loadLogs()}
          live={model.autoRefresh}
          onLiveChange={model.setAutoRefresh}
          onDownload={() =>
            downloadLines(
              service,
              source,
              filtered ? view.lines.map((line) => line.text) : model.logs,
              filtered,
            )
          }
          downloadDisabled={!view.lines.length}
          downloadLabel={downloadLabelFor(searchTerm, level)}
        >
          <SelectField
            aria-label="읽을 줄 수"
            title="끝에서부터 몇 줄을 읽을지"
            value={model.lineCount}
            onChange={(event) => model.setLineCount(Number(event.target.value))}
            className="w-[6.5rem] shrink-0"
          >
            {SERVICE_LOG_LINE_COUNTS.map((count) => (
              <option key={count} value={count}>
                {count.toLocaleString()}줄
              </option>
            ))}
          </SelectField>
        </LogActions>
      </div>
      <LogFilterBar
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        level={level}
        onLevelChange={setLevel}
        errors={view.errors}
        warnings={view.warnings}
        wrap={wrap}
        onWrapChange={setWrap}
      />
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
        <span>{KIND_LABEL[source.kind]}</span>
        <span className="tabular-nums">
          {filtered
            ? `${view.lines.length.toLocaleString()} / ${model.logs.length.toLocaleString()}줄`
            : `${model.logs.length.toLocaleString()}줄`}
        </span>
        {model.autoRefresh ? (
          <span className="text-emerald-300">3초마다 새로 읽는 중</span>
        ) : (
          readAt && <span className="tabular-nums">{readAt} 기준</span>
        )}
        {model.logs.length > 0 && error && (
          <span role="alert" className="text-amber-300">
            {error} 이전에 받은 로그를 보여 주고 있습니다.
          </span>
        )}
      </div>
      <LogViewport
        view={view}
        totalLines={model.logs.length}
        searchTerm={searchTerm}
        wrap={wrap}
        follow={model.autoRefresh}
        isLoading={model.isLoading}
        emptyMessage="아직 쌓인 로그가 없습니다."
        error={error}
      />
    </div>
  );
}
