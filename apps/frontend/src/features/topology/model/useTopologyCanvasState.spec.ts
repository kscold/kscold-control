import { act, renderHook, waitFor } from '@testing-library/react';
import { dockerService, type TopologySnapshot } from '@/entities/container';
import { useTopologyCanvasState } from './useTopologyCanvasState';

const snapshot: TopologySnapshot = {
  nodes: [
    {
      id: 'host',
      type: 'host',
      position: { x: 10, y: 20 },
      draggable: true,
      data: { label: '호스트' },
    },
    {
      id: 'app',
      type: 'container',
      position: { x: 100, y: 120 },
      draggable: true,
      data: { label: '주문' },
    },
    {
      id: 'fixed',
      type: 'internet',
      position: { x: 44, y: 80 },
      draggable: false,
      data: { label: '고정' },
    },
  ],
  edges: [],
  summary: {
    generatedAt: 123,
    containerCount: 1,
    siteCount: 0,
    serviceNodeCount: 0,
  },
};

function move(id: string, x: number, dragging = false) {
  return { type: 'position' as const, id, position: { x, y: 13 }, dragging };
}

describe('구조도 배치 저장', () => {
  beforeEach(() => {
    vi.spyOn(dockerService, 'updateTopologyNodePositions').mockResolvedValue(
      undefined,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it('조회 전용, 위치 고정 노드와 삭제 입력은 임의로 배치를 바꾸지 않는다', () => {
    const { result, rerender } = renderHook(
      (canEdit: boolean) => useTopologyCanvasState(snapshot, canEdit),
      { initialProps: false },
    );
    act(() =>
      result.current.onNodesChange([
        move('host', 130),
        { type: 'remove', id: 'app' },
      ]),
    );
    expect(result.current.nodes).toHaveLength(3);
    expect(result.current.nodes[0].position.x).toBe(10);
    expect(result.current.nodes[0].draggable).not.toBe(true);
    rerender(true);
    act(() => result.current.onNodesChange([move('fixed', 99)]));
    expect(result.current.nodes[2].position.x).toBe(44);
    expect(dockerService.updateTopologyNodePositions).not.toHaveBeenCalled();
  });

  it('드래그 도중에는 저장하지 않고 함께 옮긴 노드의 최종 좌표를 한 번에 보낸다', async () => {
    const { result } = renderHook(() => useTopologyCanvasState(snapshot, true));
    act(() => result.current.onNodesChange([move('host', 25, true)]));
    expect(result.current.nodes[0].position.x).toBe(25);
    expect(dockerService.updateTopologyNodePositions).not.toHaveBeenCalled();
    await act(async () =>
      result.current.onNodesChange([move('host', 60), move('app', 175)]),
    );
    expect(dockerService.updateTopologyNodePositions).toHaveBeenCalledTimes(1);
    expect(dockerService.updateTopologyNodePositions).toHaveBeenCalledWith([
      { nodeId: 'host', x: 60, y: 13 },
      { nodeId: 'app', x: 175, y: 13 },
    ]);
    expect(result.current.nodes[0].position.x).toBe(60);
    expect(result.current.saveError).toBeNull();
  });

  it('저장 결과가 오기 전에는 새 이동을 보내지 않고 실패하면 마지막 저장 위치로 복원한다', async () => {
    const { result } = renderHook(() => useTopologyCanvasState(snapshot, true));
    await act(async () => result.current.onNodesChange([move('app', 42)]));
    let rejectRequest = (_cause: Error) => {};
    vi.mocked(dockerService.updateTopologyNodePositions).mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        rejectRequest = reject;
      }),
    );
    act(() => result.current.onNodesChange([move('app', 82)]));
    expect(result.current.saving).toBe(true);
    act(() => result.current.onNodesChange([move('app', 88)]));
    expect(dockerService.updateTopologyNodePositions).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectRequest(new Error('저장 지연'));
    });
    await waitFor(() => expect(result.current.saving).toBe(false));
    expect(result.current.nodes[1].position).toEqual({ x: 42, y: 13 });
    expect(result.current.saveError).toContain('저장 지연');
  });

  it('드래그 도중 편집이 중단되면 미저장된 위치를 버린다', () => {
    const { result, rerender } = renderHook(
      (canEdit: boolean) => useTopologyCanvasState(snapshot, canEdit),
      { initialProps: true },
    );
    act(() => result.current.onNodesChange([move('host', 95, true)]));
    expect(result.current.nodes[0].position.x).toBe(95);
    rerender(false);
    expect(result.current.nodes[0].position.x).toBe(10);
    expect(result.current.nodes[0].dragging).toBeFalsy();
    expect(dockerService.updateTopologyNodePositions).not.toHaveBeenCalled();
  });

  it('새로고침에서 받은 배치가 이전 화면 좌표보다 우선한다', () => {
    const { result, rerender } = renderHook(
      (value: TopologySnapshot) => useTopologyCanvasState(value, true),
      { initialProps: snapshot },
    );
    rerender({
      ...snapshot,
      nodes: [{ ...snapshot.nodes[0], position: { x: 77, y: 88 } }],
    });
    expect(result.current.nodes).toHaveLength(1);
    expect(result.current.nodes[0].position).toEqual({ x: 77, y: 88 });
  });
});
