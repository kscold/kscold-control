import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import RFB from '@novnc/novnc';
import {
  Monitor,
  ShieldCheck,
  Loader2,
  X,
  PanelsTopLeft,
  Clipboard,
  Maximize,
  Power,
  KeyRound,
  Keyboard,
  Hand,
  Languages,
  PanelBottom,
  Command,
} from 'lucide-react';
import { api } from '@/shared/api';
import { API_URL } from '@/shared/config';
import { ROLES } from '@/shared/config/roles';
import { useAuthStore } from '@/shared/model/auth.store';
import {
  ChoiceInput,
  Dialog,
  dialogButtonClass,
  TextArea,
  TextInput,
} from '@/shared/ui';
import {
  LOCAL_TARGET,
  MAC_INPUT_SWITCH,
  MAC_SHORTCUTS,
  OnlinePill,
  RemoteTargets,
  TargetDialog,
  addressOf,
  chord,
  keysymForChar,
  keysymForKey,
  loadRdpClient,
  macTyping,
  needsCredentials,
  physicalKeysym,
  isInputSwitchKey,
  MAC_DOCK,
  protocolOf,
  useRemoteTargets,
  wakeLabel,
  type KeyEvent,
  type Target,
  type TargetDialogMode,
  type TouchMode,
} from '@/features/remote-desktop';
import './remote-desktop.css';

// VNC(noVNC)와 RDP(guacamole) 연결이 화면에 내주는 공통 동작
interface DesktopClient {
  disconnect(): void;
  clipboardPasteFrom(text: string): void;
  viewOnly: boolean;
  sendCredentials?: RFB['sendCredentials'];
  // RDP 는 sendKeysym, VNC 는 noVNC 의 sendKey 로 키를 보냄
  sendKeysym?(keysym: number): void;
  sendKey?: RFB['sendKey'];
  focus?(): void;
  touchMode?: TouchMode;
}

// 화면 키보드 입력칸에서 받은 키 하나를 누르고 뗌
function pressKey(target: DesktopClient | null, keysym: number | undefined) {
  if (!target || keysym === undefined || target.viewOnly) return;
  if (target.sendKeysym) return target.sendKeysym(keysym);
  target.sendKey?.(keysym, null, true);
  target.sendKey?.(keysym, null, false);
}

// 누름·뗌 순서를 그대로 VNC 로 보냄 (RDP 는 sendKey 가 없어 보내지 않음)
function sendKeys(target: DesktopClient | null, events: readonly KeyEvent[]) {
  if (!target?.sendKey || target.viewOnly) return;
  for (const [keysym, down] of events) target.sendKey(keysym, null, down);
}

// 화면 키보드 글자 하나를 보냄. 맥(VNC)은 한글 글자를 받지 못하므로
// 두벌식 키로 바꿔 원격 맥 입력기가 조합하게 함
function typeChar(target: DesktopClient | null, char: string) {
  const strokes = target?.sendKey ? macTyping(char) : undefined;
  if (strokes) sendKeys(target, strokes);
  else pressKey(target, keysymForChar(char));
}

export default function RemoteDesktopPage() {
  const { user, token, impersonation } = useAuthStore();
  const allowed =
    !impersonation &&
    user?.roles.some(
      (role) => role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN,
    );
  const screen = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const client = useRef<DesktopClient | null>(null);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const keyInput = useRef<HTMLInputElement>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // 조합 끝 글자를 이미 보냈는지 기억함 (사파리는 compositionend 뒤 input 을 한 번 더 보냄)
  const composed = useRef('');
  const [protocol, setProtocol] = useState<'vnc' | 'rdp'>('vnc');
  const [touchMode, setTouchMode] = useState<TouchMode>('touchpad');
  const [status, setStatus] = useState<
    'idle' | 'connecting' | 'credentials' | 'connected'
  >('idle');
  const [message, setMessage] = useState(
    '연결하면 이 컴퓨터의 실제 화면이 공유됩니다.',
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [clipboard, setClipboard] = useState('');
  const [viewOnly, setViewOnly] = useState(false);
  const [focused, setFocused] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [clipboardOpen, setClipboardOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('local');
  const [dialog, setDialog] = useState<TargetDialogMode | null>(null);
  const [removing, setRemoving] = useState<Target | null>(null);
  const [notice, setNotice] = useState('');
  // 연결이 붙기 전에 끊기면 원인 후보를 카드에 보여 줌
  const [failed, setFailed] = useState(false);
  const remote = useRemoteTargets();
  const selected =
    remote.targets.find((target) => target.id === selectedId) ??
    remote.targets[0] ??
    LOCAL_TARGET;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const restore = () => {
    setFocused(false);
    setClipboardOpen(false);
    setShortcutsOpen(false);
    setTargetsOpen(false);
    if (document.fullscreenElement === frame.current)
      void document.exitFullscreen().catch(() => {});
  };

  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setTargetsOpen(false);
      setClipboardOpen(false);
      setShortcutsOpen(false);
      if (!document.fullscreenElement) setFocused(false);
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, []);

  // 맥(VNC): 내 입력기가 한글이어도 누른 자리의 영문 키를 보내 원격 맥 입력기가 조합하게 함.
  // noVNC 는 화면 안 캔버스에서 키를 받으므로 바깥 영역에서 먼저 가로챔
  useEffect(() => {
    const area = screen.current;
    if (!area) return;
    const held = new Map<string, number>();
    const down = (event: KeyboardEvent) => {
      const target = client.current;
      if (!target?.sendKey || target.viewOnly) return;
      if (isInputSwitchKey(event)) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat)
          for (const [keysym, pressed] of chord(MAC_INPUT_SWITCH.keysyms))
            target.sendKey(keysym, null, pressed);
        return;
      }
      const keysym = physicalKeysym(event);
      if (keysym === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      // 맥은 ⌘를 누른 동안 다른 키를 뗀 신호를 주지 않아 바로 누르고 뗌 (noVNC 와 같은 처리)
      if (event.metaKey) {
        target.sendKey(keysym, event.code, true);
        target.sendKey(keysym, event.code, false);
        return;
      }
      // 누른 채 반복되면 처음 보낸 키를 그대로 씀
      const pressed = held.get(event.code) ?? keysym;
      held.set(event.code, pressed);
      target.sendKey(pressed, event.code, true);
    };
    const up = (event: KeyboardEvent) => {
      if (client.current?.sendKey && isInputSwitchKey(event)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const keysym = held.get(event.code);
      if (keysym === undefined) return;
      held.delete(event.code);
      event.preventDefault();
      event.stopPropagation();
      client.current?.sendKey?.(keysym, event.code, false);
    };
    // 초점을 잃으면 누른 채로 남은 키를 모두 뗌
    const release = () => {
      for (const [code, keysym] of held)
        client.current?.sendKey?.(keysym, code, false);
      held.clear();
    };
    area.addEventListener('keydown', down, true);
    area.addEventListener('keyup', up, true);
    area.addEventListener('focusout', release);
    return () => {
      area.removeEventListener('keydown', down, true);
      area.removeEventListener('keyup', up, true);
      area.removeEventListener('focusout', release);
    };
  }, [allowed]);

  useEffect(() => {
    const changed = () => {
      if (!document.fullscreenElement) setFocused(false);
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  const release = () => {
    generation.current += 1;
    pending.current?.abort();
    pending.current = null;
    const previous = client.current;
    client.current = null;
    previous?.disconnect();
  };

  const disconnect = () => {
    release();
    setStatus('idle');
    setFocused(false);
    setKeyboardOpen(false);
    setPassword('');
    setClipboard('');
  };

  useEffect(() => {
    setStatus('idle');
    setPassword('');
    setClipboard('');
    const leave = () => {
      release();
      setStatus('idle');
      setPassword('');
      setClipboard('');
      setMessage('페이지를 떠나 원격 연결을 종료했습니다. 다시 연결하세요.');
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      release();
    };
  }, [token, allowed]);

  // RDP 는 계정 없이 열면 접속 직후 끊기므로 먼저 계정을 받음
  function requestConnect(target: Target = selected) {
    if (needsCredentials(target)) {
      setSelectedId(target.id);
      setTargetsOpen(false);
      setDialog({ kind: 'credentials', target });
      return;
    }
    void connect(target);
  }

  async function connect(target: Target = selected) {
    disconnect();
    setFailed(false);
    setSelectedId(target.id);
    setTargetsOpen(false);
    setClipboardOpen(false);
    setShortcutsOpen(false);
    setUsername('');
    const attempt = generation.current;
    const controller = new AbortController();
    pending.current = controller;
    setStatus('connecting');
    setMessage('보안 연결 중입니다.');
    try {
      const { data } = await api.post<{
        ticket: string;
        protocol?: 'vnc' | 'rdp';
        suggestedUsername?: string;
        credentials?: { username: string; password: string };
      }>(
        `/remote-desktop/targets/${encodeURIComponent(target.id)}/ticket`,
        {},
        { timeout: 10_000, signal: controller.signal },
      );
      if (generation.current !== attempt || !screen.current) return;
      if (data.protocol === 'rdp') {
        const { openRdp } = await loadRdpClient();
        if (generation.current !== attempt || !screen.current) return;
        const guac = new URL(
          `${API_URL}/api/remote-desktop/guac`,
          window.location.origin,
        );
        guac.protocol = guac.protocol === 'https:' ? 'wss:' : 'ws:';
        let opened = false;
        const rdp: DesktopClient = openRdp(
          screen.current,
          guac.href,
          data.ticket,
          {
            onConnect: () => {
              if (client.current !== rdp) return;
              opened = true;
              setStatus('connected');
              setMessage('연결됨 · 최대 15분 후 종료됩니다.');
            },
            onDisconnect: () => {
              if (client.current !== rdp) return;
              disconnect();
              if (opened) {
                setMessage('원격 연결이 끝났습니다. 다시 연결할 수 있습니다.');
                return;
              }
              setFailed(true);
              setMessage(`${target.name}에 연결하지 못했습니다.`);
            },
            onClipboard: (text) => {
              if (client.current === rdp) setClipboard(text);
            },
          },
        );
        client.current = rdp;
        rdp.viewOnly = viewOnly;
        rdp.touchMode = touchMode;
        setProtocol('rdp');
        return;
      }
      setUsername(data.credentials?.username ?? data.suggestedUsername ?? '');
      const url = new URL(
        `${API_URL}/api/remote-desktop/socket`,
        window.location.origin,
      );
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const rfb = new RFB(screen.current, url.href, {
        shared: true,
        wsProtocols: ['binary', `ticket.${data.ticket}`],
        ...(data.credentials
          ? { credentials: { ...data.credentials, target: '' } }
          : {}),
      });
      client.current = rfb;
      setProtocol('vnc');
      // 맥 화면 공유는 해상도를 못 바꾸므로 비율을 지켜 영역에 맞춰 줄이기만 함
      rfb.scaleViewport = true;
      // 원격 커서가 비어 있어도 작은 점으로 위치를 보여 줌
      rfb.showDotCursor = true;
      rfb.viewOnly = viewOnly;
      rfb.addEventListener('connect', () => {
        if (client.current !== rfb) return;
        setStatus('connected');
        setTargetsOpen(false);
        setClipboardOpen(false);
        setMessage('연결됨 · 최대 15분 후 종료됩니다.');
        setPassword('');
      });
      rfb.addEventListener('credentialsrequired', () => {
        if (client.current !== rfb) return;
        setStatus('credentials');
        setMessage('화면 공유 계정으로 인증해 주세요.');
      });
      rfb.addEventListener('clipboard', (event) => {
        if (client.current === rfb)
          setClipboard(event.detail.text.slice(0, 65536));
      });
      rfb.addEventListener('disconnect', () => {
        if (client.current !== rfb) return;
        disconnect();
        setMessage(
          '연결이 종료되었습니다. 화면 공유 설정·인증을 확인한 뒤 다시 연결하세요.',
        );
      });
      rfb.addEventListener('securityfailure', () => {
        if (client.current !== rfb) return;
        disconnect();
        setMessage('맥 화면 공유 인증에 실패했습니다.');
      });
    } catch {
      if (generation.current !== attempt) return;
      disconnect();
      setMessage(
        '연결할 수 없습니다. 관리자 권한과 서버의 원격 데스크톱 설정을 확인하세요.',
      );
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  if (!allowed)
    return (
      <div className="p-6" role="alert">
        원격 데스크톱은 관리자 본인 계정에서만 사용할 수 있습니다.
      </div>
    );

  const button = 'desktop-button';
  const connected = status === 'connected';
  const toggleKeyboard = () => {
    const input = keyInput.current;
    if (!input) return;
    if (keyboardOpen) input.blur();
    else input.focus();
  };
  // 내 맥이 먼저 가져가는 단축키를 원격 맥에 보냄. 휴대폰 키보드가 열려 있으면 그대로 두고,
  // 아니면 원격 화면으로 초점을 돌려 바로 이어서 입력하게 함
  const sendShortcut = (keysyms: readonly number[]) => {
    const target = client.current;
    sendKeys(target, chord(keysyms));
    if (document.activeElement !== keyInput.current) target?.focus?.();
  };
  const inputTools = connected && (
    <>
      <button
        className={button}
        aria-label="화면 키보드"
        aria-pressed={keyboardOpen}
        disabled={viewOnly}
        // 누르는 순간 입력칸 초점을 잃지 않게 함
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggleKeyboard}
      >
        <Keyboard size={16} />
        <span className="desktop-label">키보드</span>
      </button>
      {protocol === 'vnc' && (
        <>
          <button
            className={button}
            aria-label="원격 맥 한/영 전환"
            title={`원격 맥에 ${MAC_INPUT_SWITCH.keys} 보내기`}
            disabled={viewOnly}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => sendShortcut(MAC_INPUT_SWITCH.keysyms)}
          >
            <Languages size={16} />
            <span className="desktop-label">한/영</span>
          </button>
          <button
            className={button}
            aria-label="원격 맥 Dock 보기"
            title={`원격 맥에 ${MAC_DOCK.keys} 보내기`}
            disabled={viewOnly}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => sendShortcut(MAC_DOCK.keysyms)}
          >
            <PanelBottom size={16} />
            <span className="desktop-label">Dock</span>
          </button>
          <button
            className={button}
            aria-label="맥 단축키"
            aria-expanded={shortcutsOpen}
            disabled={viewOnly}
            onClick={() => {
              setShortcutsOpen(!shortcutsOpen);
              setClipboardOpen(false);
              setTargetsOpen(false);
            }}
          >
            <Command size={16} />
            <span className="desktop-label">단축키</span>
          </button>
        </>
      )}
      {protocol === 'rdp' && (
        <button
          className={button}
          aria-label={
            touchMode === 'touchpad'
              ? '터치 방식: 터치패드'
              : '터치 방식: 직접 누르기'
          }
          onClick={() => {
            const next = touchMode === 'touchpad' ? 'touchscreen' : 'touchpad';
            setTouchMode(next);
            if (client.current) client.current.touchMode = next;
          }}
        >
          <Hand size={16} />
          <span className="desktop-label">
            {touchMode === 'touchpad' ? '터치패드' : '직접 누르기'}
          </span>
        </button>
      )}
    </>
  );
  return (
    <div
      ref={frame}
      className={
        focused
          ? 'desktop-workspace fixed inset-0 z-[70] flex h-dvh flex-col overflow-hidden text-gray-100'
          : 'desktop-workspace relative flex h-full min-h-0 flex-col overflow-hidden text-gray-100'
      }
    >
      {focused && (
        <div className="desktop-float-tools">
          {inputTools}
          <button
            className={button}
            onClick={() => {
              setClipboardOpen(!clipboardOpen);
              setShortcutsOpen(false);
            }}
            aria-expanded={clipboardOpen}
          >
            클립보드
          </button>
          <button className={button} onClick={restore}>
            화면 복원
          </button>
        </div>
      )}
      <header className={focused ? 'hidden' : 'desktop-toolbar'}>
        <div className="desktop-heading">
          <Monitor size={21} />
          <div>
            <h1>원격 데스크톱</h1>
            <span>
              {selected.name} ·{' '}
              {status === 'connected'
                ? '연결됨'
                : status === 'credentials'
                  ? '인증 필요'
                  : status === 'connecting'
                    ? '연결 중'
                    : '연결 대기'}
            </span>
          </div>
        </div>
        <button
          className={button}
          aria-label="접속 대상"
          aria-expanded={targetsOpen}
          onClick={() => {
            setTargetsOpen(!targetsOpen);
            setClipboardOpen(false);
            setShortcutsOpen(false);
          }}
        >
          <PanelsTopLeft size={16} />
          <span className="desktop-label">접속 대상</span>
        </button>
        <button
          className={button}
          aria-label="클립보드"
          aria-expanded={clipboardOpen}
          onClick={() => {
            setClipboardOpen(!clipboardOpen);
            setTargetsOpen(false);
            setShortcutsOpen(false);
          }}
        >
          <Clipboard size={16} />
          <span className="desktop-label">클립보드</span>
        </button>
        {inputTools}
        <button
          className={`${button} desktop-primary`}
          hidden={status !== 'idle'}
          onClick={() => requestConnect()}
        >
          연결
        </button>
        <button
          className={button}
          hidden={status === 'idle'}
          onClick={disconnect}
        >
          연결 종료
        </button>
        <button
          className={button}
          aria-label="전체 화면"
          onClick={() => {
            setFocused(true);
            if (frame.current?.requestFullscreen)
              void frame.current.requestFullscreen().catch(() => {
                setMessage(
                  '브라우저 전체 화면 대신 페이지 최대 화면을 사용합니다.',
                );
              });
          }}
        >
          <Maximize size={16} />
          <span className="desktop-label">전체 화면</span>
        </button>
        <button className={button} onClick={() => setFocused(true)}>
          도구 접기
        </button>
        <label className="flex items-center gap-2 text-xs">
          <ChoiceInput
            checked={viewOnly}
            onChange={(event) => {
              setViewOnly(event.target.checked);
              if (client.current)
                client.current.viewOnly = event.target.checked;
            }}
          />
          보기 전용
        </label>
      </header>
      {targetsOpen && !focused && (
        <aside className="desktop-panel" aria-label="접속 대상 관리">
          <button
            className="desktop-panel-close"
            aria-label="접속 대상 닫기"
            onClick={() => setTargetsOpen(false)}
          >
            <X size={18} />
          </button>
          <RemoteTargets
            targets={remote.targets}
            selectedId={selected.id}
            online={remote.online}
            waking={remote.waking}
            error={remote.error}
            disabled={status !== 'idle'}
            onSelect={(target) => {
              setSelectedId(target.id);
              setFailed(false);
            }}
            onConnect={(target) => requestConnect(target)}
            onWake={(target) => void remote.wake(target)}
            onAdd={() => setDialog({ kind: 'create' })}
            onEdit={(target) => setDialog({ kind: 'edit', target })}
            onRemove={setRemoving}
          />
          <Link to="/terminal" className="desktop-recovery">
            연결 문제 해결 · 복구용 터미널
          </Link>
        </aside>
      )}
      <p role="status" className={focused ? 'sr-only' : 'desktop-status'}>
        {message}
      </p>
      <div className="desktop-stage">
        <div
          ref={screen}
          role="region"
          aria-label="원격 화면"
          className="desktop-screen"
        />
        {connected && (
          // 휴대폰 화면 키보드를 띄우기 위한 숨은 입력칸. 받은 글자는 바로 원격으로 보내고 비움
          <input
            ref={keyInput}
            aria-label="원격 키 입력"
            className="desktop-key-input"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            onFocus={() => setKeyboardOpen(true)}
            onBlur={() => setKeyboardOpen(false)}
            onKeyDown={(event) => {
              const keysym = keysymForKey(event.key);
              if (keysym === undefined) return;
              event.preventDefault();
              pressKey(client.current, keysym);
            }}
            onInput={(event) => {
              const input = event.currentTarget;
              const native = event.nativeEvent as InputEvent;
              if (native.isComposing) return;
              const repeated =
                composed.current &&
                (native.inputType === 'insertFromComposition' ||
                  native.data === composed.current);
              composed.current = '';
              if (repeated) {
                input.value = '';
                return;
              }
              if (native.inputType === 'deleteContentBackward')
                pressKey(client.current, keysymForKey('Backspace'));
              for (const char of native.data ?? '')
                typeChar(client.current, char);
              input.value = '';
            }}
            onCompositionEnd={(event) => {
              composed.current = event.data;
              for (const char of event.data) typeChar(client.current, char);
              event.currentTarget.value = '';
            }}
          />
        )}
        {status !== 'connected' && (
          <div className="desktop-overlay">
            <div className="desktop-connect-card">
              <div className="desktop-device-icon">
                <Monitor size={30} />
              </div>
              <p className="desktop-eyebrow">PRIVATE REMOTE WORKSPACE</p>
              <h2>{selected.name}</h2>
              <p className="desktop-card-description">
                {status === 'credentials'
                  ? '원격 컴퓨터의 화면 공유 계정으로 로그인하세요.'
                  : status === 'connecting'
                    ? '암호화된 연결을 준비하고 있습니다.'
                    : '브라우저에서 내 컴퓨터를 그대로 사용하세요.'}
              </p>
              {status === 'connecting' && (
                <Loader2
                  className="mx-auto my-6 animate-spin text-blue-400"
                  aria-label="연결 중"
                />
              )}
              {status === 'idle' && (
                <>
                  <div className="desktop-card-meta">
                    <span className="desktop-badge">
                      {protocolOf(selected).toUpperCase()}
                    </span>
                    <span className="truncate">{addressOf(selected)}</span>
                    <OnlinePill online={remote.online[selected.id]} />
                  </div>
                  {failed && (
                    <div className="desktop-failure" role="alert">
                      <p>연결하지 못했습니다. 아래를 확인하세요.</p>
                      <ul>
                        <li>저장된 계정과 암호가 맞는지</li>
                        <li>대상 컴퓨터가 켜져 있고 원격 접속을 허용하는지</li>
                        <li>계속되면 중계 서버 상태를 관리자에게 확인</li>
                      </ul>
                    </div>
                  )}
                  <div className="desktop-idle-actions">
                    {selected.wakeMac &&
                    remote.online[selected.id] === false ? (
                      <>
                        <button
                          className={`${button} desktop-primary`}
                          disabled={Boolean(remote.waking[selected.id])}
                          onClick={() => void remote.wake(selected)}
                        >
                          {remote.waking[selected.id] ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Power size={15} />
                          )}
                          {remote.waking[selected.id]
                            ? wakeLabel(remote.waking[selected.id])
                            : '컴퓨터 깨우기'}
                        </button>
                        <button
                          className={button}
                          disabled={Boolean(remote.waking[selected.id])}
                          onClick={() => requestConnect()}
                        >
                          꺼져 있어도 연결 시도
                        </button>
                      </>
                    ) : (
                      <button
                        className={`${button} desktop-primary`}
                        onClick={() => requestConnect()}
                      >
                        {needsCredentials(selected) ? (
                          <>
                            <KeyRound size={15} />
                            계정 입력 후 연결
                          </>
                        ) : (
                          '화면 연결하기'
                        )}
                      </button>
                    )}
                    <button
                      className={button}
                      onClick={() => setTargetsOpen(true)}
                    >
                      다른 컴퓨터 선택
                    </button>
                  </div>
                </>
              )}
              {status === 'credentials' && (
                <form
                  className="desktop-auth-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    client.current?.sendCredentials?.({
                      username,
                      password,
                      target: '',
                    });
                    setPassword('');
                    setStatus('connecting');
                    setMessage('계정을 확인하고 있습니다.');
                  }}
                >
                  <label>
                    사용자 이름
                    <TextInput
                      aria-label="맥 사용자 이름"
                      autoComplete="off"
                      className="mt-1.5"
                      placeholder="맥 사용자 이름"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                    />
                  </label>
                  <label>
                    암호
                    <TextInput
                      aria-label="화면 공유 암호"
                      type="password"
                      autoComplete="off"
                      className="mt-1.5"
                      autoFocus
                      required
                      placeholder="화면 공유 암호"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </label>
                  <button className={`${button} desktop-primary`}>인증</button>
                </form>
              )}
              <p className="desktop-trust">
                <ShieldCheck size={14} />
                관리자 전용 · 최대 15분 세션
              </p>
            </div>
          </div>
        )}
      </div>
      {notice && (
        <div aria-live="polite" className="desktop-toast">
          {notice}
        </div>
      )}
      {dialog && (
        <TargetDialog
          key={dialog.kind + ('target' in dialog ? dialog.target.id : '')}
          mode={dialog}
          onClose={() => setDialog(null)}
          onSave={async (id, payload) => {
            const saved = await remote.save(id, payload);
            setDialog(null);
            if (!saved) return;
            setSelectedId(saved.id);
            setNotice(
              saved.hasCredentials
                ? `${saved.name} 저장됨 · 계정 저장됨`
                : `${saved.name} 저장됨`,
            );
            if (dialog.kind === 'credentials') void connect(saved);
          }}
        />
      )}
      <Dialog
        open={Boolean(removing)}
        role="alertdialog"
        title={
          removing?.id === 'local'
            ? '저장된 접속 정보를 지울까요?'
            : `${removing?.name}을(를) 삭제할까요?`
        }
        description={
          removing?.id === 'local'
            ? '기본 대상은 남고 저장된 계정과 암호만 지웁니다.'
            : '대상과 저장된 계정·암호를 함께 지웁니다.'
        }
        onClose={() => setRemoving(null)}
        footer={
          <>
            <button
              className={dialogButtonClass()}
              onClick={() => setRemoving(null)}
            >
              취소
            </button>
            <button
              className={dialogButtonClass('danger')}
              onClick={async () => {
                const target = removing;
                setRemoving(null);
                if (!target) return;
                try {
                  await remote.remove(target.id);
                  setNotice(`${target.name} 삭제됨`);
                } catch {
                  remote.setError('원격 대상을 삭제하지 못했습니다.');
                }
              }}
            >
              {removing?.id === 'local' ? '지우기' : '삭제'}
            </button>
          </>
        }
      />
      {shortcutsOpen && connected && protocol === 'vnc' && (
        <aside className="desktop-panel" aria-label="맥 단축키">
          <button
            className="desktop-panel-close"
            aria-label="단축키 닫기"
            onClick={() => setShortcutsOpen(false)}
          >
            <X size={18} />
          </button>
          <h2 className="text-lg font-semibold">맥 단축키</h2>
          <p className="my-2 text-xs text-gray-400">
            내 컴퓨터가 먼저 가져가서 원격으로 못 보내는 단축키를 대신 보냅니다.
            키보드 글자는 원격 맥의 입력 소스대로 입력되니, 한글은 한/영으로
            원격 맥을 한글로 바꾼 뒤 입력하세요.
          </p>
          <div className="desktop-shortcuts">
            {MAC_SHORTCUTS.map((shortcut) => (
              <button
                key={shortcut.label}
                className={button}
                disabled={viewOnly}
                onClick={() => {
                  setShortcutsOpen(false);
                  sendShortcut(shortcut.keysyms);
                }}
              >
                <span>{shortcut.label}</span>
                <kbd>{shortcut.keys}</kbd>
              </button>
            ))}
          </div>
        </aside>
      )}
      {clipboardOpen && (
        <aside className="desktop-panel" aria-label="텍스트 복사·붙여넣기">
          <button
            className="desktop-panel-close"
            aria-label="클립보드 닫기"
            onClick={() => setClipboardOpen(false)}
          >
            <X size={18} />
          </button>
          <h2 className="text-lg font-semibold">텍스트 복사·붙여넣기</h2>
          <p className="my-2 text-xs text-gray-400">
            맥에서 복사한 텍스트가 여기에 표시됩니다. 전송 후 맥에서 ⌘V로
            붙여넣으세요. 한글이 깨지면 한/영으로 원격 맥을 한글로 바꾼 뒤
            키보드로 입력하세요. 파일 전송은 지원하지 않습니다.
          </p>
          <TextArea
            aria-label="클립보드 텍스트"
            maxLength={65536}
            className="min-h-48"
            value={clipboard}
            onChange={(event) => setClipboard(event.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              className={button}
              disabled={status !== 'connected' || viewOnly}
              onClick={() => client.current?.clipboardPasteFrom(clipboard)}
            >
              맥으로 보내기
            </button>
            <button
              className={button}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(clipboard);
                } catch {
                  setMessage(
                    '클립보드 권한이 없습니다. 텍스트를 선택해서 직접 복사하세요.',
                  );
                }
              }}
            >
              내 컴퓨터에 복사
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
