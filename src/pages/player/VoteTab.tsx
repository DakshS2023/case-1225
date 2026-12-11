import { motion } from 'framer-motion';
import { CheckCircle2, Lock, Vote, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button, Sheet } from '../../components/ui';
import { cx } from '../../lib/format';
import { usePV } from './ctx';

export default function VoteTab() {
  const { view, act } = usePV();
  const v = view.party.vote;
  const r = view.party.reveal;
  const [pick, setPick] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (r) {
    const mine = v.mine;
    const right = mine?.suspectId === r.grinchId;
    return (
      <div className="space-y-4">
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="rounded-2xl bg-gradient-to-br from-berry to-[#4d1019] p-6 text-center">
          <div className="label !text-amber">The Grinch was</div>
          <div className="mt-1 font-display text-5xl font-semibold">{r.grinchName}</div>
          <div className="mt-3 text-cream/85">{r.correctCount} of {r.totalVotes} guessed right — {r.caught ? 'the Grinch was caught!' : `the Grinch got away (needed ${r.threshold}).`}</div>
        </motion.div>
        {mine && (
          <div className="card flex items-center gap-3 p-4">
            {right ? <CheckCircle2 className="h-6 w-6 text-emerald-300" /> : <XCircle className="h-6 w-6 text-crit" />}
            <div className="font-medium">{right ? 'You found the Grinch!' : `You voted for ${view.players.find((p) => p.id === mine.suspectId)?.name}.`}</div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="paper p-4 text-center"><div className="label">Group points</div><div className="font-display text-4xl font-semibold text-[#2f6b4a]">{r.groupPoints}</div></div>
          <div className="paper p-4 text-center"><div className="label">Grinch points</div><div className="font-display text-4xl font-semibold text-berry">{r.grinchPoints}</div></div>
        </div>
        <div className="paper p-5">
          <div className="label mb-2">The votes</div>
          {r.counts.map((c) => (
            <div key={c.id} className="flex items-center gap-2 py-1">
              <span className={cx('flex-1', c.id === r.grinchId && 'font-semibold text-berry')}>{c.name}</span>
              <span className="h-2 rounded-full bg-[#b08a43]" style={{ width: `${c.votes * 14}px` }} />
              <span className="w-6 text-right font-semibold">{c.votes}</span>
            </div>
          ))}
        </div>
        <div className="card p-5">
          <div className="label mb-2">The Grinch’s secret missions</div>
          {r.missions.map((m) => (
            <div key={m.name} className="border-b border-line/60 py-2 text-sm last:border-0">
              <div className="flex justify-between"><b>{m.name}</b><span className={m.status === 'success' ? 'text-crit' : 'text-steel'}>{m.status === 'success' ? `Done · +${m.points}` : m.status === 'fail' ? 'Failed' : 'Not done'}</span></div>
              <div className="text-steel">{m.description}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="label !text-signal">The finale</div>
        <h1 className="font-display text-[30px] font-semibold">Who is the Grinch?</h1>
        <p className="mt-1 text-sm text-steel">Your vote is secret. If 7 or more of you name the Grinch, the Grinch is caught.</p>
      </div>
      {v.mine ? (
        <div className="card p-6 text-center">
          <Lock className="mx-auto h-6 w-6 text-signal" />
          <div className="mt-2 text-sm text-steel">Your vote is locked in</div>
          <div className="font-display text-4xl font-semibold">{view.players.find((p) => p.id === v.mine!.suspectId)?.name}</div>
          <p className="mt-3 text-sm text-steel">{v.submitted} of {v.total} votes in. Watch the big screen.</p>
        </div>
      ) : v.status !== 'open' ? (
        <div className="card p-6 text-center">
          <Vote className="mx-auto h-7 w-7 text-signal" />
          <div className="mt-2 font-display text-xl font-semibold">{v.status === 'locked' ? 'Voting is closed' : 'Voting opens after the last game'}</div>
          <p className="mt-1 text-sm text-steel">Keep watching everyone until then.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {view.players.filter((p) => p.id !== view.me.id).map((p) => (
              <button key={p.id} onClick={() => setPick(p.id)} className={cx('rounded-xl border px-2 py-3.5 text-[15px] font-medium', pick === p.id ? 'border-signal bg-berry text-cream' : 'border-line bg-navy/70')}>{p.name}</button>
            ))}
          </div>
          <textarea className="input min-h-[90px]" maxLength={400} placeholder="Why do you think it’s them?" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button size="lg" className="w-full" disabled={!pick} icon={<Vote className="h-5 w-5" />} onClick={() => setConfirm(true)}>Lock in my vote</Button>
          <p className="text-center text-xs text-steel">{v.submitted} of {v.total} votes in</p>
        </div>
      )}
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={<span className="font-display">Final answer?</span>}>
        <p className="text-steel">You’re voting for <b className="text-paper">{view.players.find((p) => p.id === pick)?.name}</b>. You can’t change it.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)}>Not yet</Button>
          <Button loading={busy} onClick={async () => { setBusy(true); await act('p.vote', { suspectId: pick, reason }, { success: 'Vote locked in' }); setBusy(false); setConfirm(false); }}>Lock it in</Button>
        </div>
      </Sheet>
    </div>
  );
}
