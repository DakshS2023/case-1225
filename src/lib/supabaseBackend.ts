import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Backend, Session } from './backend';

const URL = import.meta.env.VITE_SUPABASE_URL!;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY!;
const TOKEN = 'case1225.token';

/**
 * Talks only to the `case-api` Edge Function. Login is name + 4-digit PIN; the server
 * returns a signed session token kept in this browser (localStorage). The Supabase
 * client is used for the realtime "something changed" ping only.
 */
export function createSupabaseBackend(): Backend {
  const sb: SupabaseClient = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const assetCache = new Map<string, string | null>();
  const token = () => {
    try {
      return localStorage.getItem(TOKEN);
    } catch {
      return null;
    }
  };

  async function invoke<T>(action: string, payload: Record<string, unknown> = {}, anonymous = false): Promise<T> {
    const t = anonymous ? null : token();
    const res = await fetch(`${URL}/functions/v1/case-api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANON}`, apikey: ANON, ...(t ? { 'x-case-token': t } : {}) },
      body: JSON.stringify({ action, payload }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return body as T;
  }

  return {
    mode: 'supabase',
    async getSession() {
      if (!token()) return null;
      try {
        const who = await invoke<{ role: 'admin' | 'player'; playerId: string | null; name: string }>('whoami');
        return { role: who.role, playerId: who.playerId, name: who.name };
      } catch {
        localStorage.removeItem(TOKEN); // PIN changed or token invalid
        return null;
      }
    },
    async login(loginId, pin) {
      const r = await invoke<{ token: string; role: 'admin' | 'player'; playerId: string | null; name: string }>('login', { id: loginId, pin }, true);
      localStorage.setItem(TOKEN, r.token);
      return { role: r.role, playerId: r.playerId, name: r.name } as Session;
    },
    async logout() {
      localStorage.removeItem(TOKEN);
    },
    async roster() {
      return (await invoke<{ players: { id: string; name: string }[] }>('roster', {}, true)).players;
    },
    async view<T>(as: 'self' | 'display') {
      return invoke<T>('view', as === 'display' ? { as: 'display' } : {}, as === 'display');
    },
    async call<T>(action: string, payload: Record<string, unknown> = {}) {
      return (await invoke<{ result: T }>(action, payload)).result;
    },
    subscribe(cb) {
      const ch = sb.channel('case1225').on('broadcast', { event: 'changed' }, () => cb()).subscribe();
      const poll = window.setInterval(cb, 20_000);
      const onFocus = () => document.visibilityState === 'visible' && cb();
      document.addEventListener('visibilitychange', onFocus);
      return () => {
        sb.removeChannel(ch);
        clearInterval(poll);
        document.removeEventListener('visibilitychange', onFocus);
      };
    },
    async heartbeat() {
      await invoke('heartbeat').catch(() => undefined);
    },
    async getAsset(id, asDisplay = false) {
      if (assetCache.has(id)) return assetCache.get(id)!;
      const r = await invoke<{ data: string | null }>('asset.get', { id, as: asDisplay ? 'display' : undefined }, asDisplay).catch(() => ({ data: null }));
      assetCache.set(id, r.data);
      return r.data;
    },
    async putAsset(dataUrl) {
      return (await invoke<{ id: string }>('asset.put', { dataUrl })).id;
    },
    async exportCase() {
      return (await invoke<{ doc: unknown }>('case.export')).doc;
    },
    async importCase(doc) {
      await invoke('case.import', { doc });
    },
    async resetCase() {
      await invoke('case.reset');
    },
  };
}
