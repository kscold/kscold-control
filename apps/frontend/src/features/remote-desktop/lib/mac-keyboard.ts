// 맥(VNC) 원격 키 입력 보조. 라이브러리 없이 시험할 수 있게 분리함.
//
// 맥 화면 공유는 한글 같은 글자를 직접 받지 못하고, 받은 키를 원격 맥의 입력 소스로 다시 해석함.
// 그래서 내 컴퓨터 입력기가 만든 글자 대신 누른 자리의 영문 키를 보내고,
// 한글 조합은 원격 맥 입력기(두벌식)에 맡김.

// 키 누름·뗌 순서. [keysym, 누름 여부]
export type KeyEvent = readonly [keysym: number, down: boolean];

// X11 keysym
export const KEYSYM = {
  shift: 0xffe1,
  control: 0xffe3,
  // 맥 화면 공유는 Alt 를 ⌘로 받음. noVNC 도 맥 브라우저의 ⌘를 이 값으로 보냄
  command: 0xffe9,
  space: 0x20,
  tab: 0xff09,
  left: 0xff51,
  up: 0xff52,
  right: 0xff53,
  down: 0xff54,
  f3: 0xffc0,
} as const;

// 미국 배열 기준 키 자리(KeyboardEvent.code) → [그냥 누름, Shift 누름]
const US_KEYS: Record<string, readonly [string, string]> = {
  Backquote: ['`', '~'],
  Minus: ['-', '_'],
  Equal: ['=', '+'],
  BracketLeft: ['[', '{'],
  BracketRight: [']', '}'],
  Backslash: ['\\', '|'],
  Semicolon: [';', ':'],
  Quote: ["'", '"'],
  Comma: [',', '<'],
  Period: ['.', '>'],
  Slash: ['/', '?'],
};
const SHIFTED_DIGITS = ')!@#$%^&*(';
for (let digit = 0; digit < 10; digit += 1)
  US_KEYS[`Digit${digit}`] = [String(digit), SHIFTED_DIGITS[digit]];
for (const letter of 'abcdefghijklmnopqrstuvwxyz')
  US_KEYS[`Key${letter.toUpperCase()}`] = [letter, letter.toUpperCase()];

// 내 입력기가 영문(ASCII)이 아닌 값을 만들면(한글 자모, 조합 중 Process, ⌥ 특수 문자 등)
// 누른 자리의 영문 키 keysym 을 돌려줌. 영문이면 noVNC 가 그대로 처리하도록 undefined.
export function physicalKeysym(
  event: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey'>,
): number | undefined {
  const pair = US_KEYS[event.code];
  if (!pair || /^[\x20-\x7e]$/.test(event.key)) return undefined;
  return (event.shiftKey ? pair[1] : pair[0]).charCodeAt(0);
}

// 내 컴퓨터의 한/영 전환 키. 윈도우 한글 자판의 한/영 키와, 맥·윈도우에서 한/영으로 쓰는 Caps Lock.
// 그대로 보내면 원격 맥은 대문자 잠금만 바꾸므로 원격 맥 입력 소스 전환으로 바꿔 보냄
export function isInputSwitchKey(
  event: Pick<KeyboardEvent, 'code' | 'key'>,
): boolean {
  return (
    event.code === 'CapsLock' ||
    event.code === 'Lang1' ||
    event.key === 'HangulMode'
  );
}

// 같이 누르는 키 묶음: 순서대로 누르고 거꾸로 뗌
export function chord(keysyms: readonly number[]): KeyEvent[] {
  return [
    ...keysyms.map((keysym): KeyEvent => [keysym, true]),
    ...[...keysyms].reverse().map((keysym): KeyEvent => [keysym, false]),
  ];
}

// 두벌식 자판에서 자모를 칠 때 누르는 영문 키. 대문자는 Shift 와 함께 누름
// ㄱ(U+3131)~ㅎ(U+314E), 겹받침 포함 30개
const CONSONANT_KEYS =
  'r R rt s sw sg e E f fr fa fq ft fx fv fg a q Q qt t T d w W c z x v g'.split(
    ' ',
  );
// ㅏ(U+314F)~ㅣ(U+3163) 21개. 완성형 글자의 가운뎃소리 순서와 같음
const VOWEL_KEYS = 'k o i O j p u P h hk ho hl y n nj np nl b m ml l'.split(
  ' ',
);
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const FINALS = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';

function jamoKeys(char: string): string | undefined {
  const code = char.charCodeAt(0);
  if (code >= 0x3131 && code <= 0x314e) return CONSONANT_KEYS[code - 0x3131];
  if (code >= 0x314f && code <= 0x3163) return VOWEL_KEYS[code - 0x314f];
  return undefined;
}

// 한글 한 글자를 두벌식으로 칠 때 누르는 영문 키. 한글이 아니면 undefined
export function hangulKeys(char: string): string | undefined {
  const code = char.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return jamoKeys(char);
  const index = code - 0xac00;
  const final = index % 28;
  return [
    jamoKeys(INITIALS[Math.floor(index / 588)]),
    VOWEL_KEYS[Math.floor((index % 588) / 28)],
    final ? jamoKeys(FINALS[final - 1]) : '',
  ].join('');
}

// 화면 키보드에서 받은 글자를 맥 화면 공유로 칠 키 순서. 한글만 두벌식 키로 바꾸고
// 나머지는 undefined (기존 keysym 그대로 보냄). 원격 맥이 한글 입력 상태여야 한글이 됨
export function macTyping(char: string): KeyEvent[] | undefined {
  const keys = hangulKeys(char);
  if (!keys) return undefined;
  return [...keys].flatMap((key) => {
    const keysym = key.charCodeAt(0);
    return key === key.toLowerCase()
      ? chord([keysym])
      : chord([KEYSYM.shift, keysym]);
  });
}

export interface MacShortcut {
  label: string;
  // 화면에 보여 줄 실제 키 조합
  keys: string;
  keysyms: readonly number[];
}

// 원격 맥 입력 소스 전환. 맥 기본값인 "이전 입력 소스 선택"(⌃ Space)
export const MAC_INPUT_SWITCH: MacShortcut = {
  label: '한/영 전환',
  keys: '⌃ Space',
  keysyms: [KEYSYM.control, KEYSYM.space],
};

// 같은 맥에서 접속하면 내 맥이 먼저 가져가서 원격으로 못 보내는 단축키
// 자동 가림 Dock 은 원격 화면 맨 아래 끝에 마우스가 닿지 않으면 안 나와서 키로 띄움
export const MAC_DOCK: MacShortcut = {
  label: 'Dock 보기',
  keys: '⌃ F3',
  keysyms: [KEYSYM.control, KEYSYM.f3],
};

export const MAC_SHORTCUTS: readonly MacShortcut[] = [
  MAC_INPUT_SWITCH,
  MAC_DOCK,
  {
    label: 'Mission Control',
    keys: '⌃ ↑',
    keysyms: [KEYSYM.control, KEYSYM.up],
  },
  {
    label: '앱 창 모아 보기',
    keys: '⌃ ↓',
    keysyms: [KEYSYM.control, KEYSYM.down],
  },
  {
    label: '왼쪽 데스크톱',
    keys: '⌃ ←',
    keysyms: [KEYSYM.control, KEYSYM.left],
  },
  {
    label: '오른쪽 데스크톱',
    keys: '⌃ →',
    keysyms: [KEYSYM.control, KEYSYM.right],
  },
  {
    label: '앱 전환',
    keys: '⌘ Tab',
    keysyms: [KEYSYM.command, KEYSYM.tab],
  },
  {
    label: 'Spotlight 검색',
    keys: '⌘ Space',
    keysyms: [KEYSYM.command, KEYSYM.space],
  },
];
