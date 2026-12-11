import { CheckCircle2, Circle, EyeOff, Fingerprint, KeyRound, PlayCircle, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { cx, time } from '../../lib/format';
import { usePV } from './ctx';
import GrinchHandbook from './GrinchHandbook';

/** Only the Grinch ever receives `party.mole` from the server, so only the Grinch can render this page. */
export default function MoleTab() {
  const { view, act } = usePV();
  const nav = useNavigate();
  const m = view.party.mole!;
  const [open, setOpen] = useState(false);
  const notes = view.messages.filter((x) => x.toPlayerId === view.me.id && x.from === 'UNKNOWN SENDER').sort((a, b) => b.at - a.at);
  const unread = notes.filter((n) => !view.readIds.includes(n.id)).map((n) => n.id);
  useEffect(() => {
    if (open && unread.length) void act('msg.read', { ids: unread }, { silent: true });
  }, [open, unread.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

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

      <div className="grid grid-cols-2 gap-3">
        <div className="paper p-4">
          <div className="label">Your Grinch points</div>
          <div className="font-display text-4xl font-semibold">{m.totalPoints}</div>
          <div className="text-[11px] text-pine/60">games won + missions</div>
        </div>
        <div className="paper p-4">
          <div className="label">Secret mission points</div>
          <div className="font-display text-4xl font-semibold">{m.secretPoints}</div>
          <div className="text-[11px] text-pine/60">nobody sees these yet</div>
        </div>
      </div>

      <div className="label pt-1">Your secret missions</div>
      {m.missions.map((mi) => (
        <div key={mi.id} className={cx('card p-4', mi.status === 'success' && 'border-emerald-400/40', mi.status === 'fail' && 'opacity-60')}>
          <div className="flex items-start gap-3">
            {mi.status === 'success' ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" /> : mi.status === 'fail' ? <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-crit" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-steel" />}
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-lg font-semibold">{mi.name}</span>
                <span className="rounded-full bg-crit/20 px-2.5 py-0.5 text-xs font-semibold text-[#f0a0a8]">+{mi.points}</span>
              </div>
              <p className="mt-1 text-sm text-paper/90">{mi.description}</p>
              <div className="mt-1 text-[11px] uppercase tracking-wider text-steel">{mi.status === 'success' ? 'Accomplished' : mi.status === 'fail' ? 'Failed' : 'Open — the host will judge it'}</div>
            </div>
          </div>
        </div>
      ))}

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

      <GrinchHandbook threshold={view.party.vote.threshold} />
      <Button variant="secondary" className="w-full" icon={<PlayCircle className="h-4 w-4" />} onClick={() => window.dispatchEvent(new Event('case1225:replay-tour'))}>Replay my app guide</Button>
    </div>
  );
}
