import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getBackend, type Backend, type Session } from '../lib/backend';

interface Ctx {
  backend: Backend | null;
  session: Session | null;
  ready: boolean;
  login(id: string, code: string): Promise<Session>;
  logout(): Promise<void>;
}
const SessionCtx = createContext<Ctx>(null as unknown as Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getBackend().then(async (b) => {
      setBackend(b);
      setSession(await b.getSession());
      setReady(true);
    });
  }, []);

  const login = useCallback(
    async (id: string, code: string) => {
      const s = await backend!.login(id, code);
      setSession(s);
      return s;
    },
    [backend],
  );
  const logout = useCallback(async () => {
    await backend?.logout();
    setSession(null);
  }, [backend]);

  return <SessionCtx.Provider value={{ backend, session, ready, login, logout }}>{children}</SessionCtx.Provider>;
}
export const useSession = () => useContext(SessionCtx);
