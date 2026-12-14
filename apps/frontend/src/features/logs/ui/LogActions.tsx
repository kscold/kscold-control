import type { ReactNode } from 'react';
import { Download, RefreshCw, WrapText } from 'lucide-react';
import { LogToolButton } from './LogToolButton';

interface LogActionsProps {
  busy: boolean;
  onRefresh: () => void;
  refreshDisabled?: boolean;
  live: boolean;
  onLiveChange: (live: boolean) => void;
  liveDisabled?: boolean;
  /** 실시간 버튼 옆에 보일 상태 (예: 재연결 중) */
  liveLabel?: string;
  onDownload: () => void;
  downloadDisabled?: boolean;
  downloadLabel?: string;
  wrap: boolean;
  onWrapChange: (wrap: boolean) => void;
  /** 줄 수 선택처럼 화면마다 다른 조절 장치 */
  children?: ReactNode;
}

/** 실시간 · 줄 수 · 새로고침 · 줄바꿈 · 내려받기 */
export function LogActions({
  busy,
  onRefresh,
  refreshDisabled,
  live,
  onLiveChange,
  liveDisabled,
  liveLabel = '실시간',
  onDownload,
  downloadDisabled,
  downloadLabel = '로그 내려받기',
  wrap,
  onWrapChange,
  children,
}: LogActionsProps) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        aria-pressed={live}
        disabled={liveDisabled}
        onClick={() => onLiveChange(!live)}
        title={live ? '실시간 끄기' : '실시간으로 따라 보기'}
        className={`flex h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
          live
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
            : 'border-gray-700 text-gray-300 hover:bg-gray-800 hover:text-white'
        }`}
      >
        <span className="relative flex size-2.5" aria-hidden="true">
          {live && (
            <span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
          )}
          <span
            className={`relative inline-flex size-2.5 rounded-full ${live ? 'bg-emerald-400' : 'bg-gray-500'}`}
          />
        </span>
        {liveLabel}
      </button>
      {children}
      <LogToolButton
        icon={RefreshCw}
        label="로그 새로고침"
        busy={busy}
        disabled={busy || refreshDisabled}
        onClick={onRefresh}
      />
      <LogToolButton
        icon={WrapText}
        label="자동 줄바꿈"
        active={wrap}
        onClick={() => onWrapChange(!wrap)}
      />
      <LogToolButton
        icon={Download}
        label={downloadLabel}
        disabled={downloadDisabled}
        onClick={onDownload}
      />
    </div>
  );
}
