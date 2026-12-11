import { partyReveal } from '@engine/party.ts';
import { Lock, RotateCcw, Sparkles, Vote } from 'lucide-react';
import { AsyncButton, Badge, Button, Card, PageHeader } from '../../components/ui';
import { cx, time } from '../../lib/format';
import { useAV } from './ctx';

const STEPS = ['Case closed', 'The votes', 'Unmask the Grinch', 'The secret missions', 'Final score', 'Who won'];

export default function FinaleAdmin() {
  const { view, act } = useAV();
  const s = view.state;
  const v = s.party.vote;
  const ballots = Object.entries(v.ballots);
  const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? id;
  const r = partyReveal({ ...s, story: { ...s.story, revealed: true } });
  return (
    <div className="space-y-5">
      <PageHeader kicker="Finale" title="Final vote & Grand Reveal" sub={`${ballots.length}/12 votes · ${r?.correctCount ?? 0} name the Grinch (needs ${v.threshold})`} />
      <Card className="flex flex-wrap items-center gap-2 p-4">
        <Badge tone={v.status === 'open' ? 'crit' : 'steel'} dot={v.status === 'open'}>Voting {v.status}</Badge>
        <div className="ml-auto flex gap-2">
          {v.status !== 'open' && !s.story.revealed && <AsyncButton icon={<Vote className="h-4 w-4" />} onRun={() => act('p.vote.status', { status: 'open' }, { success: 'Voting is open' })}>Open voting</AsyncButton>}
          {v.status === 'open' && <AsyncButton variant="amber" icon={<Lock className="h-4 w-4" />} onRun={() => act('p.vote.status', { status: 'locked' })}>Lock voting</AsyncButton>}
          {v.status === 'locked' && !s.story.revealed && <Button variant="ghost" onClick={() => act('p.vote.status', { status: 'open' })}>Reopen</Button>}
        </div>
      </Card>

      <Card className={cx('p-5', s.story.revealed ? 'border-crit/50' : 'border-amber/40')}>
        <div className="label mb-2">Grand Reveal on the TV — step through in order</div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {STEPS.map((t, i) => (
            <button key={t} onClick={() => (s.story.revealed || i > 0 || confirm('Start the Grand Reveal? Everyone will learn who the Grinch is.')) && act('p.reveal', { step: i })} className={cx('rounded-lg border px-3 py-3 text-left text-sm', s.story.revealed && s.display.revealStep === i && s.display.scene === 'reveal' ? 'border-crit bg-crit/15' : 'border-line')}>
              <div className="text-[10px] uppercase tracking-wider text-steel">Step {i + 1}</div>
              {t}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-signal" />
          <span className="text-sm text-steel">If revealed now: <b className="text-paper">{r?.caught ? 'the Grinch is caught' : 'the Grinch gets away'}</b> · score <b className="text-paper">Group {r?.groupPoints} – Grinch {r?.grinchPoints}</b></span>
          {s.story.revealed && <Button size="sm" variant="ghost" className="ml-auto" icon={<RotateCcw className="h-4 w-4" />} onClick={() => confirm('Withdraw the reveal (rehearsal only)?') && act('p.reveal.undo')}>Withdraw</Button>}
        </div>
      </Card>

      <Card>
        <div className="label border-b border-line px-4 py-3">Ballots (only you can see these)</div>
        <div className="divide-y divide-line/60">
          {ballots.map(([pid, b]) => (
            <div key={pid} className="flex gap-3 px-4 py-2.5 text-sm">
              <span className="w-12 text-[11px] text-steel">{time(b.at)}</span>
              <span className="w-24 font-medium">{name(pid)}</span>
              <span className={cx('w-24', b.suspectId === s.story.murdererId ? 'text-crit' : '')}>→ {name(b.suspectId)}</span>
              <span className="flex-1 text-steel">{b.reason}</span>
            </div>
          ))}
          {!ballots.length && <p className="px-4 py-5 text-sm text-steel">No votes yet.</p>}
        </div>
        <div className="border-t border-line px-4 py-3 text-xs text-steel">Not voted yet: {s.players.filter((p) => !v.ballots[p.id]).map((p) => p.name).join(', ') || 'everyone has voted'}</div>
      </Card>
    </div>
  );
}
