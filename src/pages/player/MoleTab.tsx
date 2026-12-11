import { EyeOff, Fingerprint, KeyRound, PlayCircle, Zap } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Sheet } from '../../components/ui';
import { cx, time } from '../../lib/format';
import { usePV } from './ctx';
import GrinchHandbook from './GrinchHandbook';

/** Only the Grinch ever receives `party.mole` from the server, so only the Grinch can render this page. */
export default function MoleTab() {
  const { view, act } = usePV();
  const nav = useNavigate();
  const m = view.party.mole!;
  const [open, setOpen] = useState(false);
  const [use, setUse] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [env, setEnv] = useState('');
  const power = m.powers.find((p) => p.key === use);
  const notes = view.messages.filter((x) => x.toPlayerId === view.me.id && x.from === 'UNKNOWN SENDER').sort((a, b) => b.at - a.at);

  if (!open)
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <KeyRound className="mb-4 h-10 w-10 text-steel" />
        <div className="font-display text-xl font-semibold">Private page</div>
        <p className="mt-2 max-w-xs text-sm text-steel">Check nobody can see your screen.</p>
        <Button className="mt-6" variant="secondary" icon={<Fingerprint className="h-4 w-4" />} onClick={() => setOpen(true)}>Open</Button>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="label !text-crit">You are the Grinch</div>
          <h1 className="font-display text-[28px] font-semibold">Secret orders</h1>
        </div>
        <Button size="sm" variant="secondary" icon={<EyeOff className="h-4 w-4" />} onClick={() => nav('/app', { replace: true })}>Hide</Button>
      </div>
      <div className="paper flex items-center justify-between p-4">
        <div>
          <div className="label">Secret Grinch points</div>
          <div className="font-display text-4xl font-semibold">{m.score}</div>
        </div>
        <p className="max-w-[55%] text-right text-xs text-pine/70">+{m.pointsPerMission} for each successful mission. Nobody sees this until the reveal.</p>
      </div>
      <GrinchHandbook threshold={view.party.vote.threshold} perMission={m.pointsPerMission} />
      <Button variant="secondary" className="w-full" icon={<PlayCircle className="h-4 w-4" />} onClick={() => window.dispatchEvent(new Event('case1225:replay-tour'))}>Replay my app guide</Button>
      <div className="label pt-2">Your missions and powers, game by game</div>

      {m.missions.map((mi) => {
        const pw = m.powers.find((p) => p.key === mi.key)!;
        return (
          <div key={mi.key} className={cx('card p-4', mi.status === 'active' && 'border-crit/60')}>
            <div className="flex items-center justify-between">
              <div className="font-display text-lg font-semibold">{mi.game}</div>
              <Badge tone={mi.status === 'active' ? 'crit' : mi.status === 'success' ? 'green' : 'steel'}>{mi.status === 'hidden' ? 'Not yet' : mi.status === 'active' ? 'Mission active' : mi.status === 'success' ? 'Accomplished' : 'Failed'}</Badge>
            </div>
            {mi.text && <p className="mt-2 text-sm text-paper/90">{mi.text}</p>}
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
              <Zap className={cx('h-4 w-4', pw.state === 'available' ? 'text-amber' : 'text-steel')} />
              <div className="flex-1">
                <div className="text-sm font-semibold">{pw.name}</div>
                <div className="text-xs text-steel">{pw.state === 'off' ? 'Locked for now' : pw.state === 'available' ? pw.description : pw.state === 'requested' ? 'Waiting for the host…' : pw.state === 'used' ? 'Used' : 'Held back by the host'}</div>
              </div>
              {pw.state === 'available' && <Button size="sm" variant="danger" onClick={() => { setUse(pw.key); setText(''); setEnv(''); }}>Use</Button>}
            </div>
          </div>
        );
      })}

      {notes.length > 0 && (
        <div>
          <div className="label mb-2">Private notes</div>
          <div className="card divide-y divide-line/60">
            {notes.map((n) => (
              <div key={n.id} className="px-4 py-2.5 text-sm"><span className="text-[11px] text-steel">{time(n.at)}</span> <b>{n.subject}</b><div className="whitespace-pre-line text-steel">{n.body}</div></div>
            ))}
          </div>
        </div>
      )}

      <Sheet open={!!power} onClose={() => setUse(null)} title={<span className="font-display">{power?.name}</span>}>
        {power && (
          <div className="space-y-4">
            <p className="text-sm text-steel">{power.description}</p>
            {power.key === 'auction' && (
              <select className="input" value={env} onChange={(e) => setEnv(e.target.value)}>
                <option value="">Choose an envelope…</option>
                {view.party.games.auction.envelopes.filter((e) => e.status === 'sealed' || e.status === 'open').map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </select>
            )}
            {(power.key === 'heist' || power.key === 'final' || power.key === 'chaos') && (
              <textarea className="input min-h-[90px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={power.key === 'heist' ? 'Write the misleading clue' : power.key === 'final' ? 'Your interruption (optional)' : 'What does your Mix-Up card say? (optional)'} />
            )}
            <Button variant="danger" size="lg" className="w-full" disabled={(power.key === 'auction' && !env) || (power.key === 'heist' && !text.trim())} onClick={async () => { await act('p.mole.use', { key: power.key, text, envelopeId: env || undefined }, { success: 'Sent to the host for approval' }); setUse(null); }}>
              Ask the host to approve
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
