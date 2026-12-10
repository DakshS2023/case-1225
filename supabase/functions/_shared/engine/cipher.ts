import type { CipherKind } from './types.ts';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function caesar(text: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26;
  return text
    .toUpperCase()
    .split('')
    .map((ch) => {
      const i = A.indexOf(ch);
      return i < 0 ? ch : A[(i + s) % 26];
    })
    .join('');
}

export function atbash(text: string): string {
  return text
    .toUpperCase()
    .split('')
    .map((ch) => {
      const i = A.indexOf(ch);
      return i < 0 ? ch : A[25 - i];
    })
    .join('');
}

export function encode(kind: CipherKind, text: string, shift: number): string {
  if (kind === 'atbash') return atbash(text);
  if (kind === 'reverse') return text.toUpperCase().split('').reverse().join('');
  return caesar(text, shift);
}

/** Per-player shift so neighbours cannot simply copy each other's working. Always 1..25. */
export function playerShift(base: number, playerIndex: number, perPlayer: boolean): number {
  if (!perPlayer) return ((base % 26) + 26) % 26 || 3;
  return (((base + playerIndex * 3) % 25) + 25) % 25 + 1;
}
