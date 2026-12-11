/**
 * DEVELOPMENT MODE BACKEND — used only when Supabase is not configured.
 *
 * Runs the real game engine in the browser and persists to localStorage so you can
 * rehearse the whole event on one machine (open several tabs: each tab keeps its own
 * login in sessionStorage; tabs sync via BroadcastChannel).
 *
 * NOT SECURE: in this mode the full case document — including the solution — lives in
 * the browser. It is compiled out of production builds when VITE_SUPABASE_* are set.
 *
 * Same fixed PINs as production (see FIXED_PINS in seed.ts).
 */
import { adminView, applyAction, attemptLogin, canAccessAsset, displayView, ensureAuth, playerView, sessionValid, uid, type Actor, type CaseState } from '@engine/index.ts';
import { applyFixedPins, createSeedState, upgradeDoc } from '../../supabase/functions/_shared/seed';
import type { Backend, Session } from '../lib/backend';

const KEY = 'case1225.dev.state';
const PRES = 'case1225.dev.presence';
const SESS = 'case1225.dev.session';

function read(): CaseState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const doc = JSON.parse(raw) as CaseState;
      if (!doc.ar) doc.ar = createSeedState().ar; // upgrade v1 rehearsal data
      // Upgrade any older saved practice data to the current game format (same rule as the server).
      if (!doc.auth || (doc.party as { v?: number } | undefined)?.v !== 4) write(upgradeDoc(ensureAuth(doc)));
      applyFixedPins(doc);
      return doc;
    }
  } catch {
    /* fall through */
  }
  const s = createSeedState();
  write(s);
  return s;
}
function write(s: CaseState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function createDevBackend(): Backend {
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('case1225-dev') : null;
  const listeners = new Set<() => void>();
  const notify = (local = true) => {
    listeners.forEach((l) => l());
    if (local) chan?.postMessage('changed');
  };
  chan?.addEventListener('message', () => notify(false));
  window.addEventListener('storage', (e) => e.key === KEY && notify(false));

  const session = (): (Session & { v: number }) | null => {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESS) || 'null');
      // A changed PIN signs that person out, as on the real server.
      if (s && !sessionValid(read(), s.role === 'admin' ? 'daksh' : s.playerId, s.v ?? 0)) return null;
      return s;
    } catch {
      return null;
    }
  };
  const actor = (): Actor => {
    const s = session();
    if (!s) throw new Error('Not logged in');
    return s.role === 'admin' ? { role: 'admin' } : { role: 'player', playerId: s.playerId! };
  };
  const presence = (): Record<string, number> => JSON.parse(localStorage.getItem(PRES) || '{}');
  const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 60));

  return {
    mode: 'dev',
    async getSession() {
      return session();
    },
    async login(loginId, pin) {
      const r = attemptLogin(read(), loginId, pin, Date.now());
      if (r.state) write(r.state);
      if (!r.ok) throw new Error(r.error);
      const sess = { role: r.role!, playerId: r.role === 'player' ? r.id! : null, name: r.name!, v: r.version! };
      sessionStorage.setItem(SESS, JSON.stringify(sess));
      return delay(sess as Session);
    },
    async logout() {
      sessionStorage.removeItem(SESS);
    },
    async roster() {
      return read().players.map((p) => ({ id: p.id, name: p.name }));
    },
    async view<T>(as: 'self' | 'display') {
      const s = read();
      const now = Date.now();
      if (as === 'display') return delay(displayView(s, now) as T);
      const a = actor();
      return delay((a.role === 'admin' ? adminView(s, now, presence()) : playerView(s, a.playerId!, now)) as T);
    },
    async call<T>(action: string, payload: Record<string, unknown> = {}) {
      const out = applyAction(read(), actor(), action, payload, Date.now());
      write(out.state);
      notify();
      return delay(out.result as T);
    },
    subscribe(cb) {
      listeners.add(cb);
      const poll = setInterval(cb, 15_000);
      return () => {
        listeners.delete(cb);
        clearInterval(poll);
      };
    },
    async heartbeat() {
      const s = session();
      if (s?.role !== 'player' || !s.playerId) return;
      const p = presence();
      p[s.playerId] = Date.now();
      localStorage.setItem(PRES, JSON.stringify(p));
    },
    async getAsset(id, asDisplay = false) {
      const s = read();
      const sess = session();
      const role = asDisplay ? 'display' : sess?.role ?? 'display';
      if (!canAccessAsset(s, role, sess?.playerId ?? undefined, id)) return null;
      return localStorage.getItem(`case1225.dev.asset.${id}`);
    },
    async putAsset(dataUrl) {
      if (actor().role !== 'admin') throw new Error('Forbidden');
      const id = uid('asset');
      try {
        localStorage.setItem(`case1225.dev.asset.${id}`, dataUrl);
      } catch {
        throw new Error('Browser storage is full (dev mode). Use smaller images or connect Supabase.');
      }
      return id;
    },
    async exportCase() {
      return read();
    },
    async importCase(doc) {
      write(doc as CaseState);
      notify();
    },
    async resetCase() {
      write(createSeedState());
      localStorage.removeItem(PRES);
      notify();
    },
  };
}
