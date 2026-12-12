import { useState, type FormEvent } from 'react';
import { Activity } from 'lucide-react';
import {
  Dialog,
  dialogButtonClass,
  dialogInputClass,
  FormError,
} from '@/shared/ui';
import { uptimeService } from '../api/uptime.service';

const INTERVALS = [30, 60, 300] as const;

function isAllowedUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function AddMonitorDialog({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('https://');
  const [intervalSeconds, setIntervalSeconds] = useState<number>(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError('서비스 이름을 입력해 주세요.');
      return;
    }
    if (!isAllowedUrl(url)) {
      setError(
        '아이디와 비밀번호가 없는 HTTP 또는 HTTPS 주소를 입력해 주세요.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await uptimeService.create({
        name: name.trim(),
        url: url.trim(),
        intervalSeconds,
      });
    } catch {
      setError(
        '감시 대상을 추가하지 못했습니다. 목록에서 등록 여부를 확인해 주세요.',
      );
      return;
    } finally {
      setBusy(false);
    }
    onAdded();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      title="감시할 주소 추가"
      icon={<Activity size={18} className="text-emerald-300" />}
      onSubmit={submit}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={dialogButtonClass('neutral')}
          >
            취소
          </button>
          <button
            type="submit"
            disabled={busy}
            className={dialogButtonClass('emerald')}
          >
            {busy ? '확인 중…' : '추가'}
          </button>
        </>
      }
    >
      <fieldset className="min-w-0 space-y-3" disabled={busy}>
        <label className="block text-xs text-gray-400">
          이름
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 블로그"
            className={`mt-1 ${dialogInputClass('emerald')}`}
          />
        </label>
        <label className="block text-xs text-gray-400">
          주소
          <input
            required
            type="url"
            maxLength={500}
            inputMode="url"
            autoCapitalize="off"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className={`mt-1 ${dialogInputClass('emerald')}`}
          />
        </label>
        <fieldset className="text-xs text-gray-400">
          <legend>검사 간격</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {INTERVALS.map((seconds) => (
              <button
                key={seconds}
                type="button"
                aria-pressed={intervalSeconds === seconds}
                onClick={() => setIntervalSeconds(seconds)}
                className={`min-h-11 rounded-lg py-2 text-sm ${
                  intervalSeconds === seconds
                    ? 'bg-emerald-400 font-semibold text-gray-950'
                    : 'bg-gray-800 text-gray-300'
                }`}
              >
                {seconds < 60 ? `${seconds}초` : `${seconds / 60}분`}
              </button>
            ))}
          </div>
        </fieldset>
        <FormError message={error} />
      </fieldset>
    </Dialog>
  );
}
