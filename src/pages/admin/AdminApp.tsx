import { Crosshair, Gavel, LogOut, Monitor, Pause, Play, Settings, Skull, SkipForward, Sparkles, Trophy, Users, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AsyncButton, DevBanner, Logo, Spinner } from '../../components/ui';
import { IS_DEV_MODE } from '../../lib/backend';
import { cx } from '../../lib/format';
import { useSession } from '../../state/session';
import { ViewProvider } from '../../state/view';
import ArAdmin from './ArAdmin';
import AuditPage from './Audit';
import { useAV } from './ctx';
import EventAdmin from './Event';
import AuctionAdmin from './AuctionAdmin';
import FinaleAdmin from './FinaleAdmin';
import MoleAdmin from './MoleAdmin';
import PartyGames from './PartyGames';
import PinsAdmin from './Pins';
import PointsAdmin from './PointsAdmin';
import StoryAdmin from './Story';
import Teams from './Teams';
import Tonight from './Tonight';

export default function AdminApp() {
  const { backend } = useSession();
  if (!backend) return <Spinner />;
  return (
    <ViewProvider backend={backend} as="self" fallback={<Spinner label="Opening the host panel" />}>
      <Shell />
    </ViewProvider>
  );
}

const NAV: { to: string; label: string; icon: ReactNode }[] = [
  { to: '', label: 'Tonight', icon: <Sparkles className="h-4 w-4" /> },
  { to: 'teams', label: 'Teams', icon: <Users className="h-4 w-4" /> },
  { to: 'games', label: 'Games', icon: <Crosshair className="h-4 w-4" /> },
  { to: 'auction', label: 'Auction', icon: <Wallet className="h-4 w-4" /> },
  { to: 'mole', label: 'Mole', icon: <Skull className="h-4 w-4" /> },
  { to: 'points', label: 'Points', icon: <Trophy className="h-4 w-4" /> },
  { to: 'finale', label: 'Finale', icon: <Gavel className="h-4 w-4" /> },
  { to: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
];

function Shell() {
  const { view, act } = useAV();
  const { logout } = useSession();
  const nav = useNavigate();
  const s = view.state;
  const pendingSabotage = Object.values(s.party.mole.powers).filter((p) => p.state === 'requested').length;

  return (
    <div className="night min-h-[100dvh]">
      {IS_DEV_MODE && <DevBanner />}
      <header className="sticky top-0 z-30 border-b border-signal/20 bg-ink/90 backdrop-blur-md safe-top">
        <div className="flex h-14 items-center gap-3 px-4">
          <Logo size="sm" />
          <span className="hidden text-xs text-steel sm:inline">Host panel</span>
          <div className="ml-auto flex items-center gap-1.5">
            {s.event.status === 'live' && <AsyncButton size="sm" variant="amber" icon={<Pause className="h-4 w-4" />} onRun={() => act('event.pause')}>Pause</AsyncButton>}
            {s.event.status === 'paused' && <AsyncButton size="sm" icon={<Play className="h-4 w-4" />} onRun={() => act('event.resume')}>Resume</AsyncButton>}
            {s.event.status !== 'standby' && (
              <AsyncButton size="sm" variant="secondary" icon={<SkipForward className="h-4 w-4" />} disabled={s.event.stageIndex >= s.stages.length - 1} onRun={() => act('event.next')}>
                <span className="hidden sm:inline">Next</span>
              </AsyncButton>
            )}
            <a href="/display" target="_blank" rel="noreferrer" className="rounded-full p-2 text-steel hover:text-paper" title="Open TV screen"><Monitor className="h-4 w-4" /></a>
            <button onClick={async () => { await logout(); nav('/login'); }} className="rounded-full p-2 text-steel hover:text-crit" title="Sign out"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-2">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === ''} className={({ isActive }) => cx('flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13.5px]', isActive ? 'border-signal text-paper' : 'border-transparent text-steel')}>
              {n.icon}
              {n.label}
              {n.to === 'mole' && pendingSabotage > 0 && <span className="rounded-full bg-crit px-1.5 text-[10px] text-cream">{pendingSabotage}</span>}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-5">
        <Routes>
          <Route index element={<Tonight />} />
          <Route path="schedule" element={<EventAdmin />} />
          <Route path="teams" element={<Teams />} />
          <Route path="games" element={<PartyGames />} />
          <Route path="games/:key" element={<PartyGames />} />
          <Route path="auction" element={<AuctionAdmin />} />
          <Route path="mole" element={<MoleAdmin />} />
          <Route path="points" element={<PointsAdmin />} />
          <Route path="finale" element={<FinaleAdmin />} />
          <Route path="ar" element={<ArAdmin />} />
          <Route path="settings" element={<div className="space-y-12"><PinsAdmin /><StoryAdmin /><AuditPage /></div>} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}
