/** Small dependency-free helpers shared by browser and Deno. */

export class EngineError extends Error {
  constructor(message: string, public code: string = 'invalid') {
    super(message);
  }
}

export function fail(message: string, code = 'invalid'): never {
  throw new EngineError(message, code);
}

let counter = 0;
export function uid(prefix = 'id'): string {
  counter = (counter + 1) % 1_000_000;
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rnd}`;
}

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

/** Uppercase, strip accents/punctuation, collapse whitespace. */
export function normalize(s: string): string {
  return (s ?? '')
    .toString()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compact form: no spaces at all ("SILENT NIGHT" == "SILENTNIGHT"). */
export function compact(s: string): string {
  return normalize(s).replace(/ /g, '');
}

/**
 * Lenient answer check used for typed answers.
 * Correct when the compact input equals the answer or any accepted alias,
 * or (for aliases of 4+ chars) when the input contains that alias as a word.
 */
export function answerMatches(input: string, answer: string, accepted: string[] = []): boolean {
  const c = compact(input);
  if (!c) return false;
  const all = [answer, ...accepted].filter(Boolean);
  if (all.some((a) => compact(a) === c)) return true;
  const words = ` ${normalize(input)} `;
  return accepted.some((a) => normalize(a).length >= 4 && words.includes(` ${normalize(a)} `));
}

const STOP = new Set(['THE', 'A', 'AN', 'IS', 'WAS', 'WERE', 'AT', 'BY', 'TO', 'OF', 'IN', 'ME', 'HAD', 'ON', 'AND']);
/** Fuzzy phrase match for Christmas Wire: >= 70% of the key words present (or exact alias). */
export function phraseMatches(input: string, target: string, accepted: string[] = []): boolean {
  if (answerMatches(input, target, accepted)) return true;
  const key = normalize(target).split(' ').filter((w) => w && !STOP.has(w));
  if (!key.length) return false;
  const got = new Set(normalize(input).split(' ').map(stem));
  const hit = key.filter((w) => got.has(stem(w))).length;
  return hit / key.length >= 0.7;
}
function stem(w: string): string {
  return w.replace(/(ING|ED|ES|S)$/, '');
}

export function shuffle<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function str(p: Record<string, unknown>, key: string, max = 4000): string {
  const v = p?.[key];
  if (v === undefined || v === null) return '';
  return String(v).slice(0, max);
}
export function num(p: Record<string, unknown>, key: string, fallback = 0): number {
  const v = Number(p?.[key]);
  return Number.isFinite(v) ? v : fallback;
}
