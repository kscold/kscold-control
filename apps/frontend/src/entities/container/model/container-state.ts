export const containerStates = [
  ['running', '실행 중'],
  ['stopped', '중지됨'],
  ['paused', '일시 정지'],
  ['restarting', '재시작 중'],
  ['created', '생성됨'],
  ['removing', '삭제 중'],
  ['failed', '오류'],
  ['unknown', '확인 불가'],
] as const;

export function containerState(status: unknown) {
  if (typeof status !== 'string') return 'unknown';
  switch (status.toLowerCase()) {
    case 'running':
      return 'running';
    case 'exited':
    case 'stopped':
      return 'stopped';
    case 'paused':
      return 'paused';
    case 'restarting':
      return 'restarting';
    case 'created':
      return 'created';
    case 'removing':
      return 'removing';
    case 'dead':
    case 'error':
      return 'failed';
    default:
      return 'unknown';
  }
}

export function containerStateLabel(state: ReturnType<typeof containerState>) {
  return containerStates.find(([key]) => key === state)?.[1] ?? '확인 불가';
}
