import { useState } from 'react';
import { AlertTriangle, ChevronDown, RefreshCw } from 'lucide-react';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';
import { DOCKER_TAB_ID, useLogServices } from '../model/useLogServices';
import { DockerLogsPanel } from './DockerLogsPanel';
import { ServiceLogsPanel } from './ServiceLogsPanel';
import { ServiceTabs } from './ServiceTabs';

/** 설정에서 건너뛴 로그 항목. 접어 두고 필요할 때 펼쳐 본다 */
function ConfigProblems({ problems }: { problems: string[] }) {
  const [open, setOpen] = useState(false);
  if (!problems.length) return null;
  return (
    <div className="shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/10 text-sm text-amber-100">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-10 w-full items-center gap-2 px-3 text-left"
      >
        <AlertTriangle size={16} className="shrink-0 text-amber-300" />
        <span className="min-w-0 flex-1">
          로그 설정(LOG_SOURCES)에서 {problems.length}개 항목을 건너뛰었습니다.
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <ul className="list-disc space-y-1 px-8 pb-3 text-amber-100/90">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LogsViewer() {
  const { hasPermission } = usePermissions();
  const dockerAllowed = hasPermission(PERMISSIONS.DOCKER_READ);
  const logServices = useLogServices(dockerAllowed);
  const {
    services,
    selectedService,
    selectedSource,
    isDockerTab,
    activeTabId,
  } = logServices;

  return (
    <div className="flex h-full min-w-0 flex-col gap-2 overflow-y-auto bg-gray-950 p-3 sm:gap-3 sm:p-5">
      <header className="flex shrink-0 flex-wrap items-end gap-x-3 gap-y-1">
        <h1 className="text-lg font-bold text-white sm:text-2xl">
          시스템 로그
        </h1>
        <p className="mr-auto hidden text-sm text-gray-400 sm:block">
          서비스를 고르고, 보고 싶은 로그를 눌러 보세요.
        </p>
      </header>
      <ServiceTabs
        tabs={services.map((service) => ({
          id: service.id,
          label: service.name,
        }))}
        activeId={activeTabId}
        onSelect={logServices.selectService}
        dockerTabId={dockerAllowed ? DOCKER_TAB_ID : undefined}
      />
      <ConfigProblems problems={logServices.problems} />
      <div
        role="tabpanel"
        id="log-service-panel"
        aria-labelledby={
          activeTabId ? `log-service-tab-${activeTabId}` : undefined
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        {isDockerTab ? (
          <DockerLogsPanel />
        ) : selectedService && selectedSource ? (
          <ServiceLogsPanel
            key={selectedService.id}
            service={selectedService}
            source={selectedSource}
            onSelectSource={(sourceId) =>
              logServices.selectSource(selectedService.id, sourceId)
            }
          />
        ) : logServices.loadError ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100"
          >
            {logServices.loadError}
            <button
              type="button"
              onClick={() => void logServices.loadServices()}
              className="flex min-h-10 items-center gap-2 rounded-lg px-3 control-highlight"
            >
              <RefreshCw size={16} aria-hidden="true" /> 다시 불러오기
            </button>
          </div>
        ) : (
          <p className="p-4 text-sm text-gray-400">
            {logServices.isLoading
              ? '로그 목록을 불러오는 중…'
              : '볼 수 있는 로그가 없습니다.'}
          </p>
        )}
      </div>
    </div>
  );
}
