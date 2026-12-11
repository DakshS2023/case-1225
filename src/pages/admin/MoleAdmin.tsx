import { scoreTotals } from '@engine/party.ts';
import type { GrinchMission } from '@engine/types.ts';
import { Check, Plus, RotateCcw, Save, Skull, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Badge, Button, Card, PageHeader } from '../../components/ui';
import { cx } from '../../lib/format';
import { useAV } from './ctx';

export default function MoleAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const grinch = s.players.find((p) => p.id === s.story.murdererId);
  const [edit, setEdit] = useState<GrinchMission[] | null>(null);
  const secret = s.party.ledger.filter((l) => l.side === 'grinch' && l.secret).reduce((n, l) => n + l.points, 0);
  const total = scoreTotals(s, true).grinch;
  return (
    <div className="space-y-5">
      <PageHeader kicker="Top secret · host only" title="The Grinch" sub={`${grinch?.name} is the Grinch. Change who it is in Settings → Story.`} />
      <Card className="flex flex-wrap items-center gap-6 border-crit/40 p-4">
        <Skull className="h-6 w-6 text-crit" />
        <div><div className="label">Grinch points (all)</div><div className="font-display text-3xl font-semibold">{total}</div></div>
        <div><div className="label">of which secret</div><div className="font-display text-3xl font-semibold">{secret}</div></div>
        <p className="text-xs text-steel">Secret points (missions, adjustments) stay hidden from everyone until the reveal.</p>
      </Card>

      <div className="flex items-center justify-between">
        <div className="label">Secret missions</div>
        {!edit ? <Button size="sm" variant="secondary" onClick={() => setEdit(s.party.missions.map((m) => ({ ...m })))}>Edit missions</Button> : <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('p.missions.config', { missions: edit }, { success: 'Missions saved' }); setEdit(null); }}>Save</AsyncButton>}
      </div>

      {!edit &&
        s.party.missions.map((m) => (
          <Card key={m.id} className={cx('p-4', m.status === 'success' && 'border-emerald-400/40')}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-lg font-semibold">{m.name}</span>
              <Badge tone="crit">+{m.points}</Badge>
              <Badge tone={m.status === 'success' ? 'green' : m.status === 'fail' ? 'steel' : 'amber'}>{m.status === 'open' ? 'Open' : m.status === 'success' ? 'Accomplished' : 'Failed'}</Badge>
              <div className="ml-auto flex gap-1.5">
                <Button size="sm" icon={<Check className="h-3.5 w-3.5" />} disabled={m.status === 'success'} onClick={() => act('p.mission', { id: m.id, status: 'success' }, { success: `+${m.points} secret Grinch points` })}>Success</Button>
                <Button size="sm" variant="secondary" icon={<X className="h-3.5 w-3.5" />} disabled={m.status === 'fail'} onClick={() => act('p.mission', { id: m.id, status: 'fail' })}>Failed</Button>
                {m.status !== 'open' && <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => act('p.mission', { id: m.id, status: 'open' })} />}
              </div>
            </div>
            <p className="mt-2 text-sm text-steel">{m.description}</p>
          </Card>
        ))}

      {edit && (
        <div className="space-y-3">
          {edit.map((m, i) => (
            <Card key={i} className="space-y-2 p-4">
              <div className="flex gap-2">
                <input className="input !py-2 font-semibold" value={m.name} onChange={(e) => setEdit(edit.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input type="number" className="input !w-24 !py-2" value={m.points} onChange={(e) => setEdit(edit.map((x, j) => (j === i ? { ...x, points: Number(e.target.value) } : x)))} title="Points" />
                <button className="p-2 text-steel hover:text-crit" onClick={() => setEdit(edit.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
              </div>
              <textarea className="input min-h-[70px] text-sm" value={m.description} onChange={(e) => setEdit(edit.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            </Card>
          ))}
          <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit([...edit, { id: '', name: 'New mission', description: '', points: 10, status: 'open' }])}>Add mission</Button>
        </div>
      )}
      <p className="text-xs text-steel">Julie sees all missions on her secret page from the start. When you mark one, she gets a private note.</p>
    </div>
  );
}
