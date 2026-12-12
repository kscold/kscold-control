import { act, renderHook, waitFor } from '@testing-library/react';
import { useAuthStore } from '@/shared/model';
import { logsService } from '../api/logs.service';
import { useLogs } from './useLogs';

function openLogs() {
  const loadDockerContainers = vi.fn().mockResolvedValue(undefined);
  const props = {
    selectedContainer: 'one',
    selectedContainerName: 'app',
    loadDockerContainers,
  };
  return {
    ...renderHook((props) => useLogs(props), { initialProps: props }),
    loadDockerContainers,
  };
}

describe('로그 조회', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useAuthStore.setState({ token: null });
  });

  it('조회와 실시간 전달 사이의 중복 구간만 합치고 연달아 발생한 같은 오류를 유지한다', async () => {
    useAuthStore.setState({ token: 'local-preview' });
    const close = vi.fn();
    const events = Object.assign(new EventTarget(), { close });
    vi.stubGlobal('EventSource', function () {
      return events;
    });
    let complete!: (lines: string[]) => void;
    const pending = new Promise<string[]>((resolve) => {
      complete = resolve;
    });
    vi.spyOn(logsService, 'getLogs').mockResolvedValue([]);
    vi.spyOn(logsService, 'listArchiveSources').mockResolvedValue([]);
    vi.spyOn(logsService, 'getDockerLogs').mockReturnValueOnce(pending);
    const { result } = openLogs();
    act(() => {
      result.current.setLogType('docker');
      result.current.setAutoRefresh(true);
    });
    act(() => {
      events.dispatchEvent(new Event('ready'));
      for (const line of ['일부 겹침', '오류', '오류', '종료']) {
        events.dispatchEvent(
          new MessageEvent('line', { data: JSON.stringify({ line }) }),
        );
      }
    });
    expect(result.current.streamStatus).toBe('live');
    await act(async () => {
      complete(['이전 기록', '일부 겹침']);
      await pending;
    });
    expect(result.current.logs).toEqual([
      '이전 기록',
      '일부 겹침',
      '오류',
      '오류',
      '종료',
    ]);
    act(() => result.current.setAutoRefresh(false));
    expect(close).toHaveBeenCalledTimes(1);
    act(() => {
      events.dispatchEvent(new MessageEvent('line', { data: '형식 오류' }));
    });
    expect(result.current.logError).toBeNull();
  });

  it('Docker 전용 줄 수를 고른 뒤 다른 로그로 바꾸면 실제 요청도 200줄로 돌아온다', async () => {
    const load = vi.spyOn(logsService, 'getLogs').mockResolvedValue([]);
    vi.spyOn(logsService, 'listArchiveSources').mockResolvedValue([]);
    vi.spyOn(logsService, 'getDockerLogs').mockResolvedValue(['line']);
    const { result } = openLogs();
    act(() => {
      result.current.setLogType('docker');
      result.current.setLineCount(10000);
    });
    await waitFor(() => expect(result.current.logs).toEqual(['line']));
    act(() => result.current.setLogType('backend'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.lineCount).toBe(200);
    expect(load.mock.calls.map(([, count]) => count)).toEqual([200, 200]);
  });

  it('다른 종류로 바꾼 후 늦게 도착한 이전 로그를 무시한다', async () => {
    let finish!: (lines: string[]) => void;
    const slow = new Promise<string[]>((resolve) => {
      finish = resolve;
    });
    vi.spyOn(logsService, 'getLogs')
      .mockReturnValueOnce(slow)
      .mockResolvedValue(['새 로그']);
    const { result } = openLogs();
    act(() => result.current.setLogType('nginx-error'));
    await waitFor(() => expect(result.current.logs).toEqual(['새 로그']));
    await act(async () => {
      finish(['이전 로그']);
      await slow;
    });
    expect(result.current.logs).toEqual(['새 로그']);
  });

  it('실패를 로그 한 줄로 추가하지 않고 같은 조건의 마지막 결과만 남긴다', async () => {
    vi.spyOn(logsService, 'getLogs')
      .mockResolvedValueOnce(['기존 줄'])
      .mockRejectedValue(new Error('offline'));
    const { result } = openLogs();
    await waitFor(() => expect(result.current.logs).toEqual(['기존 줄']));
    await act(async () => {
      await result.current.loadLogs();
    });
    expect(result.current.logs).toEqual(['기존 줄']);
    expect(result.current.logError).toBeTruthy();
    act(() => result.current.setLogType('nginx-access'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.logs).toEqual([]);
    expect(result.current.logError).toBeTruthy();
  });

  it('필터만 바꾸면 컨테이너와 보관 목록을 다시 요청하지 않는다', async () => {
    vi.spyOn(logsService, 'getLogs').mockResolvedValue([]);
    const sources = vi
      .spyOn(logsService, 'listArchiveSources')
      .mockRejectedValue(new Error('offline'));
    const snapshot = vi
      .spyOn(logsService, 'getDockerLogs')
      .mockResolvedValue(['line']);
    const { result, loadDockerContainers } = openLogs();
    act(() => result.current.setLogType('docker'));
    await waitFor(() => expect(result.current.logs).toEqual(['line']));
    expect(result.current.archiveError).toBeTruthy();
    act(() => result.current.setDockerFilter('errors'));
    await waitFor(() => expect(snapshot).toHaveBeenCalledTimes(2));
    expect(loadDockerContainers).toHaveBeenCalledTimes(1);
    expect(sources).toHaveBeenCalledTimes(1);
  });

  it('시작 시각 이후가 아닌 끝 시각으로는 요청하지 않는다', async () => {
    vi.spyOn(logsService, 'getLogs').mockResolvedValue([]);
    vi.spyOn(logsService, 'listArchiveSources').mockResolvedValue([]);
    const snapshot = vi
      .spyOn(logsService, 'getDockerLogs')
      .mockResolvedValue(['line']);
    const { result } = openLogs();
    act(() => result.current.setLogType('docker'));
    await waitFor(() => expect(result.current.logs).toEqual(['line']));
    act(() => {
      result.current.setDockerSince('custom');
      result.current.setDockerStartAt('2026-01-02T13:00');
      result.current.setDockerEndAt('2026-01-02T12:00');
    });
    expect(result.current.rangeError).toBeTruthy();
    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(result.current.logs).toEqual([]);
    act(() => result.current.setDockerEndAt('2026-01-02T14:00'));
    await waitFor(() => expect(result.current.logs).toEqual(['line']));
    expect(result.current.rangeError).toBeNull();
  });
});
