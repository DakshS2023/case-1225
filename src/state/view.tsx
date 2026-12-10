import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Backend } from '../lib/backend';
import { useToast } from '../components/Toast';

/**
 * Holds the current role-filtered view, keeps it fresh via realtime pings, and
 * exposes `act()` for sending actions with toast feedback.
 */
interface ViewCtx<T> {
  view: T;
  offset: number; // serverNow - localNow
  refresh(): Promise<void>;
  act<R = any>(action: string, payload?: Record<string, unknown>, opts?: { success?: string; silent?: boolean }): Promise<R | undefined>;
  backend: Backend;
}
const Ctx = createContext<ViewCtx<any> | null>(null);

export function ViewProvider<T extends { serverNow: number }>({ backend, as, children, fallback }: { backend: Backend; as: 'self' | 'display'; children: ReactNode; fallback: ReactNode }) {
  const [view, setView] = useState<T | null>(null);
  const [offset, setOffset] = useState(0);
  const toast = useToast();
  const seq = useRef(0);
  const timer = useRef<number | undefined>();

  const refresh = useCallback(async () => {
    const my = ++seq.current;
    const sent = Date.now();
    try {
      const v = await backend.view<T>(as);
      if (my !== seq.current) return; // a newer refresh superseded this one
      const rtt = Date.now() - sent;
      setOffset(v.serverNow - (sent + rtt / 2));
      setView(v);
    } catch (e) {
      if (my === seq.current) console.warn('view refresh failed', e);
    }
  }, [backend, as]);

  useEffect(() => {
    void refresh();
    // Debounce bursts of change pings; jitter spreads 13 phones' refetches.
    const unsub = backend.subscribe(() => {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void refresh(), 120 + Math.random() * 250);
    });
    return () => {
      unsub();
      clearTimeout(timer.current);
    };
  }, [backend, refresh]);

  const act = useCallback(
    async (action: string, payload: Record<string, unknown> = {}, opts: { success?: string; silent?: boolean } = {}) => {
      try {
        const r = await backend.call(action, payload);
        if (opts.success) toast.show(opts.success, 'ok');
        void refresh();
        return r as any;
      } catch (e) {
        if (!opts.silent) toast.show((e as Error).message, 'error');
        return undefined;
      }
    },
    [backend, refresh, toast],
  );

  if (!view) return <>{fallback}</>;
  return <Ctx.Provider value={{ view, offset, refresh, act, backend }}>{children}</Ctx.Provider>;
}

export function useView<T>(): ViewCtx<T> {
  const c = useContext(Ctx);
  if (!c) throw new Error('useView outside ViewProvider');
  return c as ViewCtx<T>;
}
