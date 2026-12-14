// 대화상자 버튼·입력칸 모양. 컴포넌트 파일과 나눠 두어 빠른 새로고침(HMR)이 깨지지 않게 한다

const TONE_CLASS = {
  neutral:
    'border border-gray-700 bg-gray-800 text-gray-200 hover:bg-gray-700 hover:text-white',
  primary: 'form-primary',
  danger: 'bg-rose-700 text-white hover:bg-rose-800',
} as const;

export type DialogButtonTone = keyof typeof TONE_CLASS;

/**
 * 대화상자 아래 버튼 줄의 버튼 모양.
 * 휴대폰에서는 버튼들이 줄을 나눠 꽉 채우고, 넓은 화면에서는 오른쪽에 제 크기로 붙는다.
 */
export function dialogButtonClass(tone: DialogButtonTone = 'neutral') {
  return `inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium motion-safe:transition-colors active:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none ${TONE_CLASS[tone]}`;
}

export const DIALOG_LABEL_CLASS = 'form-label';
