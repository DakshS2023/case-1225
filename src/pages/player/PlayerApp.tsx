import { AnimatePresence, motion } from 'framer-motion';
import { Gamepad2, Home as HomeIcon, KeyRound, LogOut, Radio, Trophy, Vote, Wallet } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Snow } from '../../components/Decor';
import { Logo, Spinner } from '../../components/ui';
import { cx } from '../../lib/format';
import { useSession } from '../../state/session';
import { ViewProvider } from '../../state/view';
import ArScanner from './ArScanner';
import AuctionTab from './AuctionTab';
import { usePV } from './ctx';
import DiscoverPage from './Discover';
import GameTab from './GameTab';
import Home from './Home';
import MoleTab from './MoleTab';
import PointsTab from './PointsTab';
import { GrinchTour, hasSeenGrinchTour, setSeenGrinchTour } from './GrinchTour';
import PhonesDown from './PhonesDown';
import { hasOnboarded, Onboarding, setOnboarded } from './Tutorials';
import VoteTab from './VoteTab';

export default function PlayerApp() {
  const { backend } = useSession();
  if (!backend) return <Spinner />;
  return (
    <ViewProvider backend={backend} as="self" fallback={<Spinner label="Lighting the candles" />}>
      <Shell />
    </ViewProvider>
  );
}

export const PENDING_AR = 'case1225.pendingAr';

function Shell() {
  const { view, backend } = usePV();
  const { logout } = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const party = view.party;
  // The Grinch gets their own private app tutorial instead of the standard tour.
  const isGrinch = !!view.party.mole;
  const [tour, setTour] = useState(() => (isGrinch ? !hasSeenGrinchTour(view.me.id) : !hasOnboarded(view.me.id)));
  useEffect(() => {
    const replay = () => setTour(true);
    window.addEventListener('case1225:replay-tour', replay);
    return () => window.removeEventListener('case1225:replay-tour', replay);
  }, []);
  const [incoming, setIncoming] = useState<{ subject: string; from: string } | null>(null);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    void backend.heartbeat();
    const t = setInterval(() => void backend.heartbeat(), 30_000);
    return () => clearInterval(t);
  }, [backend]);

  useEffect(() => {
    try {
      const code = sessionStorage.getItem(PENDING_AR);
      if (code) {
        sessionStorage.removeItem(PENDING_AR);
        nav(`/app/discover/scan?code=${encodeURIComponent(code)}`);
      }
    } catch {
      /* ignore */
    }
  }, [nav]);

  // Gentle banner for new messages (never on first load).
  useEffect(() => {
    const ids = new Set(view.messages.map((m) => m.id));
    if (seen.current) {
      const fresh = view.messages.filter((m) => !seen.current!.has(m.id)).pop();
      if (fresh && loc.pathname !== '/app') {
        setIncoming({ subject: fresh.subject, from: fresh.from });
        try {
          navigator.vibrate?.(50);
        } catch {
          /* needs a tap first */
        }
        const t = setTimeout(() => setIncoming(null), 5000);
        seen.current = ids;
        return () => clearTimeout(t);
      }
    }
    seen.current = ids;
  }, [view.messages, loc.pathname]);

  const unread = view.messages.filter((m) => !view.readIds.includes(m.id)).length;
  const liveGame = party.current && party.games[party.current].status === 'live';
  const auctionOpen = party.games.auction.envelopes.some((e) => e.status === 'open');
  const tabs: { to: string; label: string; icon: ReactNode; badge?: number; dot?: boolean }[] = [
    { to: '/app', label: 'Home', icon: <HomeIcon className="h-[22px] w-[22px]" />, badge: unread },
    { to: '/app/game', label: 'Game', icon: <Gamepad2 className="h-[22px] w-[22px]" />, dot: !!liveGame },
    { to: '/app/points', label: 'Points', icon: <Trophy className="h-[22px] w-[22px]" /> },
    { to: '/app/auction', label: 'Auction', icon: <Wallet className="h-[22px] w-[22px]" />, dot: auctionOpen },
    { to: '/app/vote', label: 'Vote', icon: <Vote className="h-[22px] w-[22px]" />, dot: party.vote.status === 'open' && !party.vote.mine },
  ];
  const myTeam = party.teams.find((t) => t.id === party.myTeamId);
  const moleAlert = party.mole?.powers.some((p) => p.state === 'available') || party.mole?.missions.some((m) => m.status === 'active');

  return (
    <div className="night relative min-h-[100dvh]">
      <Snow count={22} />
            <header className="sticky top-0 z-30 bg-ink/70 backdrop-blur-md safe-top">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-2 px-5">
          <button onClick={() => nav('/app')}><Logo size="sm" /></button>
          <div className="flex items-center gap-2">
            {/* Only the Grinch's phone ever renders this button (the server sends `mole` to nobody else). */}
            {party.mole && (
              <button onClick={() => nav('/app/secret')} className="relative rounded-full border border-line p-2 text-steel" aria-label="Private">
                <KeyRound className="h-4 w-4" />
                {moleAlert && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-crit" />}
              </button>
            )}
            {myTeam && (
              <span className="flex items-center gap-1.5 rounded-full border border-line bg-navy/70 px-3 py-1.5 text-xs font-semibold">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: myTeam.color }} />
                {myTeam.name.replace('Team ', '')}
              </span>
            )}
            <button
              onClick={async () => {
                await logout();
                nav('/login', { replace: true });
              }}
              className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1.5 text-xs text-steel hover:border-crit/60 hover:text-crit"
              aria-label="Log out"
            >
              <LogOut className="h-3.5 w-3.5" /> Log out
            </button>
          </div>
        </div>
        <div className="h-px bg-gradient-to-r from-transparent via-signal/40 to-transparent" />
        {view.event.status === 'paused' && <div className="bg-berry py-1 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-cream">Short pause — back soon</div>}
        {party.games.final.interruption && party.games.final.interruption.endsAt > Date.now() && (
          <div className="bg-crit px-4 py-1.5 text-center text-[13px] font-semibold text-cream">Interruption: {party.games.final.interruption.text}</div>
        )}
      </header>

      <AnimatePresence>
        {incoming && (
          <motion.button
            initial={{ y: -80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -80, opacity: 0 }}
            onClick={() => { setIncoming(null); nav('/app'); }}
            className="paper fixed inset-x-3 top-16 z-40 mx-auto flex max-w-md items-center gap-3 p-3.5 text-left"
          >
            <Radio className="h-5 w-5 shrink-0 text-berry" />
            <div className="min-w-0">
              <div className="label">{incoming.from}</div>
              <div className="truncate text-[15px] font-semibold">{incoming.subject}</div>
            </div>
          </motion.button>
        )}
      </AnimatePresence>

      <main className="relative z-10 mx-auto max-w-xl px-4 pb-32 pt-5">
        <AnimatePresence mode="wait">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <Routes location={loc}>
              <Route index element={<Home />} />
              <Route path="game" element={<GameTab />} />
              <Route path="game/:key" element={<GameTab />} />
              <Route path="points" element={<PointsTab />} />
              <Route path="auction" element={<AuctionTab />} />
              <Route path="vote" element={<VoteTab />} />
              <Route path="secret" element={party.mole ? <MoleTab /> : <Navigate to="/app" replace />} />
              <Route path="discover" element={<DiscoverPage />} />
              <Route path="discover/scan" element={<ArScanner />} />
              <Route path="*" element={<Navigate to="/app" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-signal/25 bg-ink/90 backdrop-blur-md safe-bottom">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === '/app'} className={({ isActive }) => cx('relative flex flex-col items-center gap-1 pb-2.5 pt-3 text-[11px] font-medium transition', isActive ? 'text-signal' : 'text-steel hover:text-paper')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="tab" className="absolute top-0 h-0.5 w-10 rounded-full bg-signal" />}
                  <span className="relative">
                    {t.icon}
                    {!!t.badge && <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crit px-1 text-[9px] font-bold text-cream">{t.badge}</span>}
                    {t.dot && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-crit" />}
                  </span>
                  {t.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {tour && !isGrinch && <Onboarding name={view.me.name} onDone={() => { setOnboarded(view.me.id, true); setTour(false); }} />}
      {tour && isGrinch && (
        <GrinchTour
          name={view.me.name}
          onDone={() => { setSeenGrinchTour(view.me.id, true); setOnboarded(view.me.id, true); setTour(false); }}
          onOpenSecret={() => { setSeenGrinchTour(view.me.id, true); setOnboarded(view.me.id, true); setTour(false); nav('/app/secret'); }}
        />
      )}
      {!tour && <PhonesDown />}
    </div>
  );
}
