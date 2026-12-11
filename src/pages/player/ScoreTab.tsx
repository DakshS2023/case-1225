import { CheckCircle2, LogOut, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Divider } from '../../components/Decor';
import { cx, signed, time } from '../../lib/format';
import { useSession } from '../../state/session';
import { usePV } from './ctx';

export default function ScoreTab() {
  const { view } = usePV();
  const { logout } = useSession();
  const nav = useNavigate();
  const p = view.party;
  const games = Object.values(p.games).sort((a, b) => a.number - b.number);
  return (
    <div className="space-y-5">
      <div>
        <div className="label !text-signal">Everyone together</div>
        <h1 className="font-display text-[30px] font-semibold">Group vs Grinch</h1>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="paper p-5 text-center">
          <div className="label">Group points</div>
          <div className="font-display text-5xl font-semibold text-[#2f6b4a]">{p.score.group}</div>
        </div>
        <div className="paper p-5 text-center">
          <div className="label">Grinch points</div>
          <div className="font-display text-5xl font-semibold text-berry">{p.score.grinch}</div>
        </div>
      </div>
      <p className="text-center text-xs text-steel">+10 to whoever wins each game. The Grinch may also have secret points — revealed at the end.</p>

      <div>
        <div className="label mb-2">The five games</div>
        <div className="card divide-y divide-line/60">
          {games.map((g) => (
            <div key={g.key} className="flex items-center gap-3 px-4 py-3">
              <span className="w-5 font-display font-semibold text-steel">{g.number}</span>
              <span className="flex-1">{g.title}</span>
              {g.outcome === 'group' ? <span className="flex items-center gap-1 text-sm text-[#9fd0a8]"><CheckCircle2 className="h-4 w-4" /> Group</span> : g.outcome === 'grinch' ? <span className="flex items-center gap-1 text-sm text-crit"><XCircle className="h-4 w-4" /> Grinch</span> : <span className="text-xs text-steel">{g.status === 'live' ? 'Playing now' : 'Coming up'}</span>}
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="label mb-2">Points history</div>
        <div className="card divide-y divide-line/60">
          {p.score.lines.length === 0 && <p className="px-4 py-4 text-sm text-steel">No points yet.</p>}
          {[...p.score.lines].reverse().map((l) => (
            <div key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="w-11 text-[11px] text-steel">{time(l.at)}</span>
              <span className="flex-1">{l.reason}</span>
              <span className={cx('font-semibold tabular-nums', l.side === 'group' ? 'text-[#9fd0a8]' : 'text-crit')}>{signed(l.points)} {l.side === 'group' ? 'Group' : 'Grinch'}</span>
            </div>
          ))}
        </div>
      </div>

      <Divider />
      <button onClick={async () => { await logout(); nav('/login', { replace: true }); }} className="mx-auto flex items-center gap-1.5 text-sm text-steel hover:text-crit">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );
}
