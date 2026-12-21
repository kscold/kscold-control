import { describe, expect, it } from 'vitest';
import {
  KEYSYM,
  MAC_SHORTCUTS,
  chord,
  hangulKeys,
  macTyping,
  physicalKeysym,
} from './mac-keyboard';

describe('맥 원격 키 변환', () => {
  it('영문이 아닌 글자는 누른 자리의 미국 배열 키로 바꾸고 영문은 그대로 둔다', () => {
    const key = (code: string, value: string, shiftKey = false) =>
      physicalKeysym({ code, key: value, shiftKey });
    expect(key('KeyR', 'ㄱ')).toBe(0x72);
    expect(key('KeyR', 'ㄲ', true)).toBe(0x52);
    expect(key('KeyA', 'Process')).toBe(0x61);
    expect(key('Digit2', '™')).toBe(0x32);
    expect(key('Digit2', '@', true)).toBeUndefined();
    expect(key('Semicolon', 'ㅔ')).toBe(0x3b);
    expect(key('Slash', '?', true)).toBeUndefined();
    expect(key('KeyA', 'a')).toBeUndefined();
    expect(key('Enter', 'Enter')).toBeUndefined();
    expect(key('ArrowUp', 'ArrowUp')).toBeUndefined();
  });

  it('한글 글자와 자모를 두벌식 키로 바꾼다', () => {
    expect(hangulKeys('한')).toBe('gks');
    expect(hangulKeys('글')).toBe('rmf');
    expect(hangulKeys('값')).toBe('rkqt');
    expect(hangulKeys('뷁')).toBe('qnpfr');
    expect(hangulKeys('까')).toBe('Rk');
    expect(hangulKeys('ㄲ')).toBe('R');
    expect(hangulKeys('ㅘ')).toBe('hk');
    expect(hangulKeys('a')).toBeUndefined();
    expect(hangulKeys('1')).toBeUndefined();
  });

  it('대문자 키는 Shift 를 누른 채 치고, 한글이 아니면 기존 방식에 맡긴다', () => {
    expect(macTyping('까')).toEqual([
      [KEYSYM.shift, true],
      [0x52, true],
      [0x52, false],
      [KEYSYM.shift, false],
      [0x6b, true],
      [0x6b, false],
    ]);
    expect(macTyping('a')).toBeUndefined();
  });

  it('단축키는 순서대로 누르고 거꾸로 뗀다', () => {
    expect(chord([KEYSYM.control, KEYSYM.up])).toEqual([
      [KEYSYM.control, true],
      [KEYSYM.up, true],
      [KEYSYM.up, false],
      [KEYSYM.control, false],
    ]);
    const labels = MAC_SHORTCUTS.map((shortcut) => shortcut.label);
    expect(labels).toContain('한/영 전환');
    expect(labels).toContain('Mission Control');
    expect(new Set(labels).size).toBe(labels.length);
  });
});
