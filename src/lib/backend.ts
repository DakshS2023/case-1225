/**
 * Transport abstraction. The UI never talks to tables directly — it asks the backend
 * for its role-filtered VIEW and sends ACTIONS. Two implementations:
 *   - supabaseBackend: Supabase Auth + `case-api` Edge Function + Realtime broadcast
 *   - devBackend: DEVELOPMENT MODE, runs the same engine in the browser (localStorage)
 */
export interface Session {
  role: 'admin' | 'player';
  playerId: string | null;
  name: string;
}

export interface Backend {
  mode: 'dev' | 'supabase';
  getSession(): Promise<Session | null>;
  login(loginId: string, code: string): Promise<Session>;
  logout(): Promise<void>;
  roster(): Promise<{ id: string; name: string }[]>;
  view<T>(as: 'self' | 'display'): Promise<T>;
  call<T = unknown>(action: string, payload?: Record<string, unknown>): Promise<T>;
  subscribe(cb: () => void): () => void;
  heartbeat(): Promise<void>;
  getAsset(id: string, asDisplay?: boolean): Promise<string | null>;
  putAsset(dataUrl: string): Promise<string>;
  exportCase(): Promise<unknown>;
  importCase(doc: unknown): Promise<void>;
  resetCase(): Promise<void>;
}

let promise: Promise<Backend> | null = null;
export function getBackend(): Promise<Backend> {
  if (!promise) {
    promise = __DEV_BACKEND__
      ? import('../dev/devBackend').then((m) => m.createDevBackend())
      : import('./supabaseBackend').then((m) => m.createSupabaseBackend());
  }
  return promise;
}

export const IS_DEV_MODE = __DEV_BACKEND__;
