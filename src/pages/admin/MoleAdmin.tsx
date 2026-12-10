import { moleScore, PARTY_INFO } from '@engine/party.ts';
import type { PartyKey } from '@engine/types.ts';
import { Check, Save, Skull, X, Zap } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Badge, Button, Card, PageHeader } from '../../components/ui';
import { cx, time } from '../../lib/format';
import { useAV } from './ctx';
import { PARTY_ORDER } from './kit';

export default function MoleAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const m = s.party.mole;
  const mole = s.players.find((p) => p.id === s.story.murdererId);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [adj, setAdj] = useState(m.adjustment);
  return (
    <div className="space-y-5">
      <PageHeader kicker="Top secret · host only" title="The Grinch" sub={`${mole?.name} is the Grinch. Change who it is in Settings → Story.`} />
      <Card className="flex flex-wrap items-center gap-4 border-crit/40 p-4">
        <Skull className="h-6 w-6 text-crit" />
        <div>
          <div className="label">Secret Grinch score</div>
          <div className="font-display text-3xl font-semibold">{moleScore(s)}</div>
        </div>
        <div className="text-xs text-steel">{m.pointsPerMission} per successful mission</div>
        <label className="ml-auto flex items-center gap-2 text-sm text-steel">
          Manual adjustment
          <input type="number" className="input !w-20 !py-1.5" value={adj} onChange={(e) => setAdj(Number(e.target.value))} />
          <Button size="sm" variant="secondary" disabled={adj === m.adjustment} onClick={() => act('p.mole.adjust', { adjustment: adj })}>Save</Button>
        </label>
      </Card>

      {PARTY_ORDER.map((k: PartyKey) => {
        const mi = m.missions[k];
        const pw = m.powers[k];
        const reqEnv = pw.request?.envelopeId ? s.party.games.auction.envelopes.find((e) => e.id === pw.request!.envelopeId)?.label : null;
        return (
          <Card key={k} className={cx('p-4', (pw.state === 'requested' || mi.status === 'active') && 'border-crit/60')}>
            <div className="font-display text-lg font-semibold">{PARTY_INFO[k].title}</div>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <div className="label mb-1">Secret mission</div>
                <textarea className="input min-h-[70px] text-sm" value={texts[`m-${k}`] ?? mi.text} onChange={(e) => setTexts({ ...texts, [`m-${k}`]: e.target.value })} />
                {texts[`m-${k}`] !== undefined && texts[`m-${k}`] !== mi.text && <Button size="sm" variant="ghost" icon={<Save className="h-3.5 w-3.5" />} onClick={() => act('p.mole.config', { missions: { [k]: texts[`m-${k}`] } }, { success: 'Mission saved' })}>Save text</Button>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone={mi.status === 'active' ? 'crit' : mi.status === 'success' ? 'green' : 'steel'}>{mi.status}</Badge>
                  {mi.status === 'hidden' && <Button size="sm" onClick={() => act('p.mole.mission', { key: k, status: 'active' }, { success: 'Mission sent to the Grinch' })}>Activate</Button>}
                  {mi.status !== 'hidden' && (
                    <>
                      <Button size="sm" variant="secondary" icon={<Check className="h-3.5 w-3.5" />} onClick={() => act('p.mole.mission', { key: k, status: 'success' })}>Success</Button>
                      <Button size="sm" variant="secondary" icon={<X className="h-3.5 w-3.5" />} onClick={() => act('p.mole.mission', { key: k, status: 'fail' })}>Failed</Button>
                      <Button size="sm" variant="ghost" onClick={() => act('p.mole.mission', { key: k, status: 'hidden' })}>Hide</Button>
                    </>
                  )}
                </div>
              </div>
              <div>
                <div className="label mb-1 flex items-center gap-1"><Zap className="h-3 w-3" /> Special power: {pw.name}</div>
                <p className="text-sm text-steel">{pw.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone={pw.state === 'requested' ? 'crit' : pw.state === 'available' ? 'amber' : pw.state === 'used' ? 'green' : 'steel'} dot={pw.state === 'requested'}>{pw.state === 'requested' ? 'Grinch is asking to use it' : pw.state}</Badge>
                  {(pw.state === 'off' || pw.state === 'declined') && <Button size="sm" onClick={() => act('p.mole.power', { key: k, op: 'enable' }, { success: 'Power offered to the Grinch' })}>Offer to Grinch</Button>}
                  {pw.state === 'available' && <Button size="sm" variant="ghost" onClick={() => act('p.mole.power', { key: k, op: 'disable' })}>Take back</Button>}
                  {pw.state === 'requested' && (
                    <>
                      <AsyncButton size="sm" variant="danger" onRun={() => act('p.mole.power', { key: k, op: 'approve' }, { success: `${pw.name} activated` })}>Approve</AsyncButton>
                      <Button size="sm" variant="secondary" onClick={() => act('p.mole.power', { key: k, op: 'decline' })}>Decline</Button>
                    </>
                  )}
                </div>
                {pw.request && pw.state === 'requested' && (
                  <p className="mt-2 rounded-lg border border-line px-3 py-2 text-sm">
                    Asked at {time(pw.request.at)}{reqEnv ? ` · envelope: ${reqEnv}` : ''}{pw.request.text ? ` · “${pw.request.text}”` : ''}
                  </p>
                )}
                {pw.state === 'used' && pw.usedAt && <p className="mt-2 text-xs text-steel">Used at {time(pw.usedAt)}</p>}
              </div>
            </div>
          </Card>
        );
      })}
      <p className="text-xs text-steel">Powers never make a challenge impossible or change anyone’s answers. Double Trouble doubles one card; Santa’s Secret raises one minimum bid; False Trail sends one clue to the Grinch’s current team; Last Christmas shows a 60-second interruption; Christmas Mix-Up is physical (you approve it here).</p>
    </div>
  );
}
