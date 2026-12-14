import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { logsService } from '../api/logs.service';
import type { LogServiceSummary, LogSourceSummary } from './logs.types';

/** 서비스 탭 목록 끝에 붙는 "Docker 컨테이너" 탭 id. 서버 서비스 id 와 겹치지 않게 밑줄을 붙인다 */
export const DOCKER_TAB_ID = '_docker';
const SELECTION_KEY = 'control.logs.selection';

interface StoredSelection {
  serviceId: string;
  sources: Record<string, string>;
}

function readSelection(): StoredSelection {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(SELECTION_KEY) ?? 'null',
    );
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as StoredSelection).serviceId === 'string' &&
      typeof (parsed as StoredSelection).sources === 'object'
    ) {
      return parsed as StoredSelection;
    }
  } catch {
    // 저장된 값이 망가졌으면 처음 상태로 연다
  }
  return { serviceId: 'control', sources: {} };
}

function writeSelection(selection: StoredSelection) {
  try {
    window.localStorage.setItem(SELECTION_KEY, JSON.stringify(selection));
  } catch {
    // 저장소를 못 쓰는 브라우저에서도 화면은 그대로 쓴다
  }
}

/** 시스템 로그 화면의 서비스 탭 목록과 마지막으로 고른 서비스·로그를 관리한다 */
export function useLogServices(dockerAllowed: boolean) {
  const [services, setServices] = useState<LogServiceSummary[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selection, setSelection] = useState<StoredSelection>(readSelection);
  const active = useRef<AbortController | null>(null);

  const loadServices = useCallback(async () => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    setIsLoading(true);
    try {
      const list = await logsService.listServices(request.signal);
      if (request.signal.aborted) return;
      setServices(list.services);
      setProblems(list.problems);
      setLoadError(null);
    } catch {
      if (!request.signal.aborted)
        setLoadError('로그 목록을 불러오지 못했습니다.');
    } finally {
      if (!request.signal.aborted) {
        active.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadServices();
    return () => active.current?.abort();
  }, [loadServices]);

  useEffect(() => writeSelection(selection), [selection]);

  const isDockerTab = dockerAllowed && selection.serviceId === DOCKER_TAB_ID;
  // 저장된 서비스가 목록에서 사라졌으면 첫 서비스를 보여 준다
  const selectedService = useMemo<LogServiceSummary | null>(() => {
    if (isDockerTab) return null;
    return (
      services.find((service) => service.id === selection.serviceId) ??
      services[0] ??
      null
    );
  }, [isDockerTab, selection.serviceId, services]);
  const selectedSource = useMemo<LogSourceSummary | null>(() => {
    if (!selectedService) return null;
    const stored = selection.sources[selectedService.id];
    return (
      selectedService.sources.find((source) => source.id === stored) ??
      selectedService.sources[0] ??
      null
    );
  }, [selectedService, selection.sources]);

  const selectService = useCallback((serviceId: string) => {
    setSelection((current) => ({ ...current, serviceId }));
  }, []);

  const selectSource = useCallback((serviceId: string, sourceId: string) => {
    setSelection((current) => ({
      serviceId,
      sources: { ...current.sources, [serviceId]: sourceId },
    }));
  }, []);

  return {
    services,
    problems,
    isLoading,
    loadError,
    loadServices,
    isDockerTab,
    activeTabId: isDockerTab ? DOCKER_TAB_ID : (selectedService?.id ?? ''),
    selectedService,
    selectedSource,
    selectService,
    selectSource,
  };
}
