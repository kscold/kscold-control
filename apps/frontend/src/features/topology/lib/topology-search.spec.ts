import type { Node } from '@xyflow/react';
import { describeNode, filterNodes } from './topology-search';

const node = (type: string, data: Node['data']) =>
  describeNode({ id: type, type, position: { x: 0, y: 0 }, data });

const items = [
  node('container', {
    label: 'orders-api',
    image: 'example.com/orders:v2',
    meta: { label: '주문' },
    domains: ['orders.example.com'],
    status: 'restarting',
  }),
  node('nginx', { name: 'public', domain: 'site.example.com', enabled: false }),
  node('host', { label: '서버', subtitle: '개발' }),
];

describe('구조도 노드 검색', () => {
  it.each(['  ORDERS-Api ', '주문 v2', 'orders.example.com', '재시작 중'])(
    '별칭, 이미지, 주소와 상태로 찾는다: %s',
    (query) => {
      expect(filterNodes(items, query, 'all')).toEqual([items[0]]);
    },
  );
  it('표시되는 이름과 분류를 함께 적용하고 원본 순서를 보존한다', () => {
    expect(filterNodes(items, 'example.com', 'site')).toEqual([items[1]]);
    expect(filterNodes(items, '개발', 'infra')).toEqual([items[2]]);
    expect(filterNodes(items, '개발', 'container')).toEqual([]);
    expect(filterNodes(items, '', 'all')).toEqual(items);
  });
  it('컨테이너가 아닌 로컬 서비스와 상태를 알 수 없는 컨테이너를 구분한다', () => {
    const local = node('container', {
      isLocal: true,
      label: '서비스',
      status: 'running',
    });
    expect(local.group).toBe('infra');
    expect(local.status).not.toBe('실행 중');
    const missing = node('container', {
      label: 'demo',
      domains: [null, 7],
      meta: null,
    });
    expect(missing.status).toBe('확인 불가');
    expect(missing.title).toBe('demo');
  });
});
