/**
 * 원격 대상까지 열어 둔 길. 다 쓰면 close 로 닫는다(여러 번 불러도 됨).
 * relayed 가 true 면 host·port 는 이 서버 루프백의 중계 포트라서,
 * 다른 프로세스(도커 안 guacd 등)는 대상 주소 대신 이 서버로 와야 한다.
 */
export interface DesktopRoute {
  host: string;
  port: number;
  relayed: boolean;
  close(): void;
}

/**
 * 이 서버에서 원격 대상(같은 망 PC)의 상태 확인·깨우기·연결을 하는 길.
 * macOS 15 의 로컬 네트워크 권한처럼 node 가 같은 망에 직접 못 나가는 환경에서는
 * 설정한 도우미가 대신 붙는다.
 */
export interface IDesktopNetworkGateway {
  /** 같은 망 연결을 도우미 중계로 처리하도록 설정됐는지 */
  relaying(): boolean;
  /** 대상 TCP 포트가 열려 있는지 확인한다 */
  probe(host: string, port: number): Promise<boolean>;
  /** 매직 패킷으로 대상을 깨운다 */
  wake(mac: string, broadcast: string): Promise<void>;
  /** 대상까지 가는 길을 연다 */
  open(host: string, port: number): Promise<DesktopRoute>;
}

export const DESKTOP_NETWORK_GATEWAY = Symbol('DESKTOP_NETWORK_GATEWAY');
