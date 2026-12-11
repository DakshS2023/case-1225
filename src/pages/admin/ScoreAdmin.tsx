import { scoreTotals } from '@engine/party.ts';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Badge, Card, Field, PageHeader, SectionTitle } from '../../components/ui';
import { cx, signed, time } from '../../lib/format';
import { useAV } from './ctx';

export default function ScoreAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const pub = scoreTotals(s, false);
  const all = scoreTotals(s, true);
  const [bonus, setBonus] = useState({ points: 5, reason: 'Brilliant teamwork' });
  const [adj, setAdj] = useState({ points: 5, reason: '' });
  const [rules, setRules] = useState({ ...s.party.scoring });
  return (
    <div className="space-y-5">
      <PageHeader kicker="Scoring" title="Group vs Grinch" />
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-5 text-center"><div className="label">Group points</div><div className="font-display text-5xl font-semibold text-emerald-300">{pub.group}</div></Card>
        <Card className="p-5 text-center"><div className="label">Grinch points</div><div className="font-display text-5xl font-semibold text-crit">{pub.grinch}</div><div className="text-xs text-steel">{all.grinch} including secret points</div></Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2 p-4">
          <div className="label">Bonus Group points (teamwork / sportsmanship)</div>
          <div className="flex gap-2">
            <input type="number" className="input !w-24" value={bonus.points} onChange={(e) => setBonus({ ...bonus, points: Number(e.target.value) })} />
            <input className="input" value={bonus.reason} onChange={(e) => setBonus({ ...bonus, reason: e.target.value })} />
          </div>
          <AsyncButton className="w-full" disabled={!bonus.points} onRun={() => act('p.bonus', { side: 'group', ...bonus }, { success: 'Bonus added — shown on the TV' })}>Give {signed(bonus.points)} Group points</AsyncButton>
          <p className="text-xs text-steel">Public: announced on the TV and phones.</p>
        </Card>
        <Card className="space-y-2 p-4">
          <div className="label">Adjust Grinch points (secret)</div>
          <div className="flex gap-2">
            <input type="number" className="input !w-24" value={adj.points} onChange={(e) => setAdj({ ...adj, points: Number(e.target.value) })} />
            <input className="input" placeholder="Reason (only you see it)" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} />
          </div>
          <AsyncButton className="w-full" variant="danger" disabled={!adj.points} onRun={() => act('p.bonus', { side: 'grinch', ...adj }, { success: 'Grinch points adjusted (secret)' })}>Apply {signed(adj.points)} Grinch points</AsyncButton>
          <p className="text-xs text-steel">Hidden until the reveal. Mission points are added on the Grinch page.</p>
        </Card>
      </div>

      <Card>
        <div className="label border-b border-line px-4 py-3">All points</div>
        <div className="max-h-[420px] divide-y divide-line/60 overflow-y-auto">
          {[...s.party.ledger].reverse().map((l) => (
            <div key={l.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="w-12 text-[11px] text-steel">{time(l.at)}</span>
              <span className="flex-1 truncate">{l.reason}</span>
              {l.secret && <Badge tone="crit">secret</Badge>}
              <span className={cx('w-24 text-right font-semibold', l.side === 'group' ? 'text-emerald-300' : 'text-crit')}>{signed(l.points)} {l.side === 'group' ? 'Group' : 'Grinch'}</span>
              <button className="text-steel hover:text-crit" onClick={() => confirm('Remove this line?') && act('p.score.remove', { id: l.id })}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          {!s.party.ledger.length && <p className="px-4 py-5 text-sm text-steel">No points yet.</p>}
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle kicker="Rules" title="Points per game" right={<AsyncButton size="sm" onRun={() => act('p.scoring.config', rules, { success: 'Saved' })}>Save</AsyncButton>} />
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Group wins a game"><input type="number" className="input" value={rules.groupWin} onChange={(e) => setRules({ ...rules, groupWin: Number(e.target.value) })} /></Field>
          <Field label="Grinch wins a game"><input type="number" className="input" value={rules.grinchWin} onChange={(e) => setRules({ ...rules, grinchWin: Number(e.target.value) })} /></Field>
        </div>
      </Card>
    </div>
  );
}
