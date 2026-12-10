/**
 * PIN login. Each guest and the host has a 4-digit PIN stored in the case document.
 * Brute force is limited: 5 wrong PINs for one name locks that name for 60 seconds.
 */
import type { CaseState } from './types.ts';
import { ADMIN_ID } from './types.ts';
import { clone } from './util.ts';

/** One shared starting PIN for everyone (host included). Change it in Host → Settings → PINs. */
export const DEFAULT_PIN = '1225';
export const DEFAULT_ADMIN_PIN = DEFAULT_PIN;
const MAX_FAILS = 5;
const LOCK_MS = 60_000;

export function randomPin(): string {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return String(a[0] % 10000).padStart(4, '0');
}

/** Fill in PINs for anyone missing one (also upgrades older saved data). */
export function ensureAuth(s: CaseState): CaseState {
  if (!s.auth) s.auth = { pins: {}, versions: {}, fails: {} };
  if (!s.auth.pins[ADMIN_ID]) s.auth.pins[ADMIN_ID] = DEFAULT_ADMIN_PIN;
  for (const p of s.players) if (!s.auth.pins[p.id]) s.auth.pins[p.id] = DEFAULT_PIN;
  return s;
}

export interface LoginResult {
  state: CaseState;
  ok: boolean;
  role?: 'admin' | 'player';
  id?: string;
  name?: string;
  version?: number;
  error?: string;
}

export function attemptLogin(prev: CaseState, rawId: string, rawPin: string, now: number): LoginResult {
  const s = ensureAuth(clone(prev));
  const id = String(rawId ?? '').trim().toLowerCase();
  const pin = String(rawPin ?? '').trim();
  const isAdmin = id === ADMIN_ID;
  const player = s.players.find((p) => p.id === id);
  if (!isAdmin && !player) return { state: prev, ok: false, error: 'Unknown name.' };
  const f = s.auth.fails[id];
  if (f && f.until > now) return { state: prev, ok: false, error: `Too many wrong PINs. Try again in ${Math.ceil((f.until - now) / 1000)} seconds.` };
  if (!/^\d{4}$/.test(pin) || s.auth.pins[id] !== pin) {
    const count = (f && f.until <= now && f.count >= MAX_FAILS ? 0 : f?.count ?? 0) + 1;
    s.auth.fails[id] = { count, until: count >= MAX_FAILS ? now + LOCK_MS : 0 };
    return { state: s, ok: false, error: count >= MAX_FAILS ? 'Too many wrong PINs. Wait a minute and try again.' : 'That PIN is not right. Ask the host if you have forgotten it.' };
  }
  delete s.auth.fails[id];
  return { state: s, ok: true, role: isAdmin ? 'admin' : 'player', id, name: isAdmin ? 'Chief Investigator' : player!.name, version: s.auth.versions[id] ?? 0 };
}

export function sessionValid(s: CaseState, id: string, version: number): boolean {
  if (id !== ADMIN_ID && !s.players.some((p) => p.id === id)) return false;
  return (s.auth?.versions[id] ?? 0) === version;
}
