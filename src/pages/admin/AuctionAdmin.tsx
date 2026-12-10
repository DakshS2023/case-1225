import { creditSummary } from '@engine/party.ts';
import { ENVELOPE_KINDS, type AuctionEnvelope } from '@engine/types.ts';
import { Gavel, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Badge, Button, Card, Countdown, Field, PageHeader, Sheet } from '../../components/ui';
import { cx } from '../../lib/format';
import { useAV } from './ctx';
import { GameControls, InstructionsEditor } from './kit';

const KIND_LABEL: Record<string, string> = { mole_clue: 'Genuine Grinch clue', incident: 'About the incident', red_herring: 'Red herring', advantage: 'Final Mission advantage', bonus: 'Bonus opportunity', joke: 'Useless / funny' };

export default function AuctionAdmin() {
  const { view, act, offset } = useAV();
  const s = view.state;
  const g = s.party.games.auction;
  const [edit, setEdit] = useState<Partial<AuctionEnvelope> | null>(null);
  const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? id;
  return (
    <div className="space-y-5">
      <PageHeader kicker="Game 4 · Individual" title="The Christmas Auction" sub="Auction credits are separate from team points." />
      <Card className="p-4"><GameControls k="auction" /></Card>
      <div className="space-y-2">
        {g.envelopes.map((e) => {
          const bids = Object.entries(e.bids).sort((a, b) => b[1].amount - a[1].amount || a[1].at - b[1].at);
          return (
            <Card key={e.id} className={cx('p-4', e.status === 'open' && 'border-amber/60')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-semibold">{e.label}</span>
                <Badge tone={e.status === 'open' ? 'amber' : e.status === 'sold' ? 'green' : 'steel'}>{e.status}</Badge>
                <span className="text-xs text-steel">{KIND_LABEL[e.kind]} · from {e.startingBid}{e.boost ? ` (+${e.boost} Santa’s Secret)` : ''} · steps {e.minIncrement}</span>
                {(e.endsAt || e.pausedRemainingMs !== null) && <Countdown t={e} offset={offset} className="font-semibold" />}
                <div className="ml-auto flex gap-1.5">
                  {(e.status === 'sealed' || e.status === 'unsold') && <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} disabled={g.status !== 'live'} onClick={() => act('p.env.open', { id: e.id })}>Reveal & open bids</Button>}
                  {e.status === 'open' && <AsyncButton size="sm" variant="amber" icon={<Gavel className="h-3.5 w-3.5" />} onRun={() => act('p.env.close', { id: e.id })}>Close & sell</AsyncButton>}
                  {e.status !== 'sealed' && <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => confirm('Reset this envelope? Bids are cleared and the winner is refunded.') && act('p.env.reset', { id: e.id })} />}
                  <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEdit({ ...e })} />
                </div>
              </div>
              <p className="mt-1 text-sm text-steel">{e.description}</p>
              {e.status === 'sold' && <p className="mt-1 text-sm">Sold to <b>{name(e.winnerId!)}</b> for {e.price}{e.shared ? ' · shared with everyone' : ''}</p>}
              {bids.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {bids.map(([pid, b]) => <span key={pid} className="rounded border border-line px-2 py-0.5 text-xs">{name(pid)}: {b.amount}</span>)}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit({ label: `Envelope ${String.fromCharCode(65 + g.envelopes.length)}`, kind: 'incident', startingBid: 10, minIncrement: 5, description: '', contents: '' })}>New envelope</Button>

      <Card className="grid gap-3 p-4 md:grid-cols-3">
        <Field label="Bidding time per envelope (seconds)"><input type="number" className="input" defaultValue={g.timerSec} onBlur={(e) => act('p.game.config', { key: 'auction', patch: { timerSec: e.target.value } })} /></Field>
        <Field label="Ties go to">
          <select className="input" value={g.tieBreak} onChange={(e) => act('p.game.config', { key: 'auction', patch: { tieBreak: e.target.value } })}>
            <option value="earliest">The earliest bid</option>
            <option value="random">Random draw</option>
          </select>
        </Field>
        <Field label="Santa’s Secret raises the minimum by"><input type="number" className="input" defaultValue={g.santaBoost} onBlur={(e) => act('p.game.config', { key: 'auction', patch: { santaBoost: e.target.value } })} /></Field>
      </Card>
      <Card className="p-4"><InstructionsEditor k="auction" withTimer={false} /></Card>

      <Card className="p-4">
        <div className="label mb-2">Credit balances</div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-3">
          {s.players.map((p) => <div key={p.id} className="flex justify-between"><span>{p.name}</span><b className="tabular-nums">{creditSummary(s, p.id).balance}</b></div>)}
        </div>
        <p className="mt-2 text-xs text-steel">Adjust credits on the Points page.</p>
      </Card>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.label}` : 'New envelope'} wide>
        {edit && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Label"><input className="input" value={edit.label ?? ''} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></Field>
              <Field label="Type">
                <select className="input" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as AuctionEnvelope['kind'] })}>{ENVELOPE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
              </Field>
              <Field label="Starting bid"><input type="number" className="input" value={edit.startingBid ?? 10} onChange={(e) => setEdit({ ...edit, startingBid: Number(e.target.value) })} /></Field>
              <Field label="Bid steps"><input type="number" className="input" value={edit.minIncrement ?? 5} onChange={(e) => setEdit({ ...edit, minIncrement: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Description (read out to everyone)"><textarea className="input min-h-[70px]" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <Field label="Contents (only the winner sees this)"><textarea className="input min-h-[100px]" value={edit.contents ?? ''} onChange={(e) => setEdit({ ...edit, contents: e.target.value })} /></Field>
            <div className="flex justify-between border-t border-line pt-3">
              {edit.id ? <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={async () => { if (confirm('Delete this envelope?')) { await act('p.env.delete', { id: edit.id }); setEdit(null); } }}>Delete</Button> : <span />}
              <AsyncButton onRun={async () => { const r = await act('p.env.save', { envelope: edit }, { success: 'Envelope saved' }); if (r !== undefined) setEdit(null); }}>Save envelope</AsyncButton>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
