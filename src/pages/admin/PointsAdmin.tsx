import { creditSummary, playerPoints, teamStandings } from '@engine/party.ts';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Card, Field, PageHeader, SectionTitle } from '../../components/ui';
import { cx, signed, time } from '../../lib/format';
import { useAV } from './ctx';

export default function PointsAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const [tp, setTp] = useState({ teamId: s.party.teams[0]?.id ?? '', points: 5, reason: '' });
  const [cr, setCr] = useState({ playerId: s.players[0].id, amount: 10, reason: '' });
  const [rules, setRules] = useState({ scoring: { ...s.party.scoring }, credits: { ...s.party.credits } });
  const standings = teamStandings(s);
  return (
    <div className="space-y-5">
      <PageHeader kicker="Scoring" title="Points & credits" sub="Team points decide the winning team. Auction credits are separate pocket money." />

      <div className="grid gap-3 md:grid-cols-3">
        {standings.map((r) => (
          <Card key={r.teamId} className="p-4">
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: r.color }} /><span className="font-display text-lg font-semibold">{r.name}</span></div>
            <div className="mt-1 font-display text-4xl font-semibold">{r.points}</div>
            <div className="text-xs text-steel">#{r.rank}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2 p-4">
          <div className="label">Adjust team points</div>
          <select className="input" value={tp.teamId} onChange={(e) => setTp({ ...tp, teamId: e.target.value })}>{s.party.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <div className="flex gap-2">
            <input type="number" className="input !w-24" value={tp.points} onChange={(e) => setTp({ ...tp, points: Number(e.target.value) })} />
            <input className="input" placeholder="Reason" value={tp.reason} onChange={(e) => setTp({ ...tp, reason: e.target.value })} />
          </div>
          <AsyncButton className="w-full" disabled={!tp.points} onRun={() => act('p.points.adjust', tp, { success: 'Team points updated' })}>Apply {signed(tp.points)}</AsyncButton>
        </Card>
        <Card className="space-y-2 p-4">
          <div className="label">Adjust auction credits (private to that player)</div>
          <select className="input" value={cr.playerId} onChange={(e) => setCr({ ...cr, playerId: e.target.value })}>{s.players.map((p) => <option key={p.id} value={p.id}>{p.name} · {creditSummary(s, p.id).balance} credits</option>)}</select>
          <div className="flex gap-2">
            <input type="number" className="input !w-24" value={cr.amount} onChange={(e) => setCr({ ...cr, amount: Number(e.target.value) })} />
            <input className="input" placeholder="Reason" value={cr.reason} onChange={(e) => setCr({ ...cr, reason: e.target.value })} />
          </div>
          <AsyncButton className="w-full" disabled={!cr.amount} onRun={() => act('p.credits.adjust', cr, { success: 'Credits updated' })}>Apply {signed(cr.amount)} credits</AsyncButton>
        </Card>
      </div>

      <Card>
        <div className="label border-b border-line px-4 py-3">Individual totals</div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 p-4 text-sm md:grid-cols-3">
          {s.players.map((p) => <div key={p.id} className="flex justify-between"><span>{p.name}</span><span className="tabular-nums"><b>{playerPoints(s, p.id)}</b> pts · {creditSummary(s, p.id).balance} cr</span></div>)}
        </div>
      </Card>

      <Card>
        <div className="label border-b border-line px-4 py-3">Team points ledger</div>
        <div className="max-h-[420px] divide-y divide-line/60 overflow-y-auto">
          {[...s.party.teamPoints].reverse().map((a) => (
            <div key={a.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="w-12 text-[11px] text-steel">{time(a.at)}</span>
              <span className="w-28 truncate">{s.party.teams.find((t) => t.id === a.teamId)?.name}</span>
              <span className="flex-1 truncate text-steel">{a.reason}</span>
              <span className={cx('w-12 text-right font-semibold', a.points < 0 ? 'text-crit' : 'text-signal')}>{signed(a.points)}</span>
              <button className="text-steel hover:text-crit" onClick={() => confirm('Remove this entry?') && act('p.points.remove', { id: a.id })}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          {!s.party.teamPoints.length && <p className="px-4 py-5 text-sm text-steel">No points yet.</p>}
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle kicker="Rules" title="Default scoring" right={<AsyncButton size="sm" onRun={() => act('p.scoring.config', rules, { success: 'Scoring saved' })}>Save</AsyncButton>} />
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <div className="label">Team points</div>
            {(['first', 'second', 'third', 'allChallengesBonus', 'facedownWin', 'finalWin'] as const).map((k) => (
              <Field key={k} label={{ first: '1st place', second: '2nd place', third: '3rd place', allChallengesBonus: 'All Chaos mini-challenges', facedownWin: 'Win Face Down (every team)', finalWin: 'Complete Final Mission (every team)' }[k]}>
                <input type="number" className="input !py-2" value={rules.scoring[k]} onChange={(e) => setRules({ ...rules, scoring: { ...rules.scoring, [k]: Number(e.target.value) } })} />
              </Field>
            ))}
          </div>
          <div className="space-y-2">
            <div className="label">Auction credits earned (per player)</div>
            {(['starting', 'first', 'second', 'third', 'facedownWin', 'finalWin'] as const).map((k) => (
              <Field key={k} label={{ starting: 'Starting credits', first: 'Team 1st place', second: 'Team 2nd place', third: 'Team 3rd place', facedownWin: 'Face Down win', finalWin: 'Final Mission complete' }[k]}>
                <input type="number" className="input !py-2" value={rules.credits[k]} onChange={(e) => setRules({ ...rules, credits: { ...rules.credits, [k]: Number(e.target.value) } })} />
              </Field>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
