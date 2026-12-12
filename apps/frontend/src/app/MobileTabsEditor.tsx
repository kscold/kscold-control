import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Dialog, dialogButtonClass, FormError } from '@/shared/ui';
import { MAX_TABS, resolveMobileTabs, type NavigationItem } from './navigation';

interface MobileTabsEditorProps {
  items: NavigationItem[];
  tabs: NavigationItem[];
  onCancel: () => void;
  onSave: (paths: string[] | null) => void;
}

export function MobileTabsEditor({
  items,
  tabs,
  onSave,
  onCancel,
}: MobileTabsEditorProps) {
  const [chosen, setChosen] = useState<NavigationItem[] | null>(tabs);
  const [failed, setFailed] = useState(false);
  // 누르는 도중에 위치가 바뀌지 않도록 편집을 열 때의 선택 순서를 유지한다.
  const ordered = [...tabs, ...items.filter((item) => !tabs.includes(item))];
  const selected = chosen ?? resolveMobileTabs(items, null);
  const paths = selected.map((item) => item.to);
  const save = () => {
    try {
      onSave(chosen === null ? null : paths);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Dialog
      open
      title="하단 메뉴 편집"
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className={dialogButtonClass()}
          >
            취소
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!paths.length}
            className={dialogButtonClass('blue')}
          >
            저장
          </button>
        </>
      }
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-gray-300">
        <p role="status">
          선택 {paths.length} / {MAX_TABS}
        </p>
        <button
          type="button"
          className="flex min-h-11 items-center gap-1.5 px-2 text-blue-300"
          onClick={() => setChosen(null)}
        >
          <RotateCcw size={15} /> 기본값
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ordered.map((item) => {
          const order = paths.indexOf(item.to);
          const checked = order >= 0;
          const disabled = !checked && paths.length >= MAX_TABS;
          return (
            <label
              key={item.to}
              className={`flex min-h-11 items-center gap-1.5 rounded-lg border px-2 text-xs sm:text-sm ${checked ? 'border-blue-400 bg-blue-950/60 text-blue-100' : 'border-gray-700 text-gray-300'} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                className="size-4 shrink-0 accent-blue-500"
                onChange={() =>
                  setChosen(
                    checked
                      ? selected.filter((tab) => tab.to !== item.to)
                      : [...selected, item],
                  )
                }
              />
              {item.label}
              {checked && (
                <span
                  aria-hidden="true"
                  className="ml-auto font-semibold text-blue-300"
                >
                  {order + 1}
                </span>
              )}
            </label>
          );
        })}
      </div>
      {failed && (
        <FormError message="이 브라우저에 하단 메뉴를 저장하지 못했습니다." />
      )}
    </Dialog>
  );
}
