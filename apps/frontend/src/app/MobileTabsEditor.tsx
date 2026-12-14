import { ChoiceInput } from '@/shared/ui/FormControls';
import { useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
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
  const selected =
    chosen?.filter((item) => items.includes(item)) ??
    resolveMobileTabs(items, null);
  const ordered = [
    ...selected,
    ...items.filter((item) => !selected.includes(item)),
  ];
  const paths = selected.map((item) => item.to);

  function move(index: number, offset: -1 | 1) {
    const next = index + offset;
    if (next < 0 || next >= selected.length) return;
    const updated = [...selected];
    [updated[next], updated[index]] = [updated[index], updated[next]];
    setChosen(updated);
  }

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
            className={dialogButtonClass('primary')}
          >
            저장
          </button>
        </>
      }
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-gray-300">
        <p
          role="status"
          aria-label={
            '하단 메뉴 순서: ' + selected.map((item) => item.label).join(', ')
          }
        >
          선택 {paths.length} / {Math.min(items.length, MAX_TABS)}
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
            <div
              key={item.to}
              className={`flex min-h-11 min-w-0 items-center rounded-lg border text-xs sm:text-sm ${checked ? 'col-span-2 border-amber-400 bg-blue-950/60 text-amber-200' : 'border-gray-700 text-gray-300'} ${disabled ? 'opacity-60' : ''}`}
            >
              <label
                className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 ${disabled ? '' : 'cursor-pointer'}`}
              >
                <ChoiceInput
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}

                  onChange={() =>
                    setChosen(
                      checked
                        ? selected.filter((tab) => tab.to !== item.to)
                        : [...selected, item],
                    )
                  }
                />
                {checked && (
                  <span
                    aria-hidden="true"
                    className="font-semibold text-amber-300"
                  >
                    {order + 1}
                  </span>
                )}
                {item.label}
              </label>
              {checked && selected.length > 1 && (
                <div className="flex shrink-0">
                  <button
                    type="button"
                    aria-label={item.label + ' 위로'}
                    title="위로 이동"
                    aria-disabled={order === 0}
                    onClick={() => move(order, -1)}
                    className="grid size-11 place-items-center rounded-lg text-blue-200 hover:bg-gray-800 aria-disabled:opacity-30"
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label={item.label + ' 아래로'}
                    title="아래로 이동"
                    aria-disabled={order === paths.length - 1}
                    onClick={() => move(order, 1)}
                    className="grid size-11 place-items-center rounded-lg text-blue-200 hover:bg-gray-800 aria-disabled:opacity-30"
                  >
                    <ArrowDown size={17} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {failed && (
        <FormError message="이 브라우저에 하단 메뉴를 저장하지 못했습니다." />
      )}
    </Dialog>
  );
}
