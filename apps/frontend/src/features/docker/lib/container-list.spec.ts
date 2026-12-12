import { containerState, type Container } from '@/entities/container';
import { filterContainers } from './container-list';

const first: Container = {
  id: 'first',
  name: 'Demo',
  dockerId: 'abc123',
  image: 'example:latest',
  liveStatus: 'running',
  status: 'stopped',
  createdAt: '',
  ports: { 8080: 3200 },
  resources: { memory: '512m', cpus: 1 },
  isComposeManaged: true,
  composeProject: 'Catalog',
  isManaged: true,
};
const second: Container = {
  ...first,
  id: 'second',
  name: 'second',
  dockerId: 'def456',
  liveStatus: 'exited',
  status: 'running',
  isManaged: false,
  ports: {},
};
const items = [first, second];

describe('컨테이너 목록 조건', () => {
  it('저장 당시의 상태가 아니라 현재 상태로 분류한다', () => {
    expect(filterContainers(items, 'all', 'stopped', '').visible).toEqual([
      second,
    ]);
    expect(filterContainers(items, 'all', 'running', '').visible).toEqual([
      first,
    ]);
    expect(containerState('paused')).toBe('paused');
    expect(containerState('unknown')).toBe('unknown');
    expect(containerState('unrecognized')).toBe('unknown');
  });
  it('실행 중을 제외할 때 중지, 재시작, 일시 정지와 미확인 상태를 구분해 유지한다', () => {
    const others = [
      'exited',
      'paused',
      'restarting',
      'unknown',
      'dead',
      'removing',
      'created',
    ].map((liveStatus, index) => ({
      ...second,
      id: String(index),
      liveStatus,
    }));
    const rows = filterContainers([first, ...others], 'all', 'not-running', '');
    expect(rows.visible).toEqual(others);
    expect(rows.counts).toEqual({ all: 7, managed: 0, external: 7 });
    expect(
      filterContainers([first, ...others], 'all', 'stopped', '').visible,
    ).toEqual([others[0]]);
  });
  it.each([' demo ', 'ABC', '3200', '8080'])(
    '이름, 식별자와 양쪽 포트로 찾는다: %s',
    (query) => {
      expect(filterContainers(items, 'all', 'all', query).visible).toEqual([
        first,
      ]);
    },
  );
  it('같은 이미지나 스택 안에서도 관리 대상을 구분하고 각 분류의 수를 유지한다', () => {
    for (const query of ['catalog', 'EXAMPLE:latest']) {
      const { visible, counts } = filterContainers(
        items,
        'external',
        'all',
        query,
      );
      expect(visible).toEqual([second]);
      expect(counts).toEqual({ all: 2, managed: 1, external: 1 });
    }
    expect(
      filterContainers(items, 'managed', 'stopped', 'catalog').visible,
    ).toEqual([]);
  });
});
