import { Coins, LogOut, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Divider } from '../../components/Decor';
import { cx, signed, time } from '../../lib/format';
import { useSession } from '../../state/session';
import { usePV } from './ctx';

export default function PointsTab() {
  const { view } = usePV();
  const { logout } = useSession();
  const nav = useNavigate();
  const p = view.party;
  return (
    <div className="space-y-5">
      <div>
        <div className="label !text-signal">{view.me.detectiveId}</div>
        <h1 className="font-display text-[30px] font-semibold">My Points</h1>
      </div>

      <div>
        <div className="label mb-2 flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5" /> Team leaderboard</div>
        <div className="space-y-2">
          {p.standings.map((r) => (
            <div key={r.teamId} className={cx('card flex items-center gap-3 p-4', r.teamId === p.myTeamId && 'border-signal/60')}>
              <span className={cx('w-6 font-display text-xl font-semibold', r.rank === 1 ? 'text-amber' : 'text-steel')}>{r.rank}</span>
              <span className="h-3 w-3 rounded-full" style={{ background: r.color }} />
              <span className="flex-1 font-display text-lg font-semibold">{r.name}{r.teamId === p.myTeamId && <span className="ml-2 font-sans text-xs font-normal text-signal">your team</span>}</span>
              <span className="text-lg font-semibold tabular-nums">{r.points}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="paper p-4 text-center">
          <div className="label">My team points</div>
          <div className="font-display text-4xl font-semibold">{p.myPoints}</div>
          <div className="text-[11px] text-pine/60">earned with my teams</div>
        </div>
        <div className="paper p-4 text-center">
          <div className="label">Auction credits</div>
          <div className="font-display text-4xl font-semibold">{p.credits.balance}</div>
          <div className="text-[11px] text-pine/60">spend in the auction</div>
        </div>
      </div>
      <p className="text-center text-xs text-steel">Team points and auction credits are separate — spending credits never costs your team points.</p>

      <div>
        <div className="label mb-2">Team points history</div>
        <div className="card divide-y divide-line/60">
          {p.myPointsLog.length === 0 && <p className="px-4 py-4 text-sm text-steel">No points yet.</p>}
          {[...p.myPointsLog].reverse().map((e) => (
            <div key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="w-11 text-[11px] text-steel">{time(e.at)}</span>
              <span className="flex-1">{e.reason}<span className="ml-1 text-xs text-steel">· {e.team}</span></span>
              <span className={cx('font-semibold tabular-nums', e.points < 0 ? 'text-crit' : 'text-signal')}>{signed(e.points)}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="label mb-2 flex items-center gap-1.5"><Coins className="h-3.5 w-3.5" /> Credits — {p.credits.starting} to start · +{p.credits.earned} earned · −{p.credits.spent} spent</div>
        <div className="card divide-y divide-line/60">
          {p.credits.log.length === 0 && <p className="px-4 py-4 text-sm text-steel">You start with {p.credits.starting} credits. Earn more by winning games.</p>}
          {[...p.credits.log].reverse().map((e) => (
            <div key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="w-11 text-[11px] text-steel">{time(e.at)}</span>
              <span className="flex-1">{e.reason}</span>
              <span className={cx('font-semibold tabular-nums', e.amount < 0 ? 'text-crit' : 'text-amber')}>{signed(e.amount)}</span>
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
