import type { PartyKey } from '@engine/types.ts';
import { Play, RotateCcw, Square, Timer } from 'lucide-react';
import { useState } from 'react';
import { AsyncButton, Badge, Button, Countdown } from '../../components/ui';
import { useAV } from './ctx';

export const PARTY_ORDER: PartyKey[] = ['chaos', 'facedown', 'heist', 'auction', 'final'];
export const TITLES: Record<PartyKey, string> = { chaos: 'Operation: Christmas Chaos', facedown: 'Face Down', heist: 'The Christmas Heist', auction: 'The Christmas Auction', final: 'The Final Mission' };
export const placeLabel = (n: number | null | undefined) => (n ? ['1st', '2nd', '3rd'][n - 1] : '—');

export function StatusBadge({ s }: { s: 'upcoming' | 'live' | 'done' }) {
  return s === 'live' ? <Badge tone="crit" dot>Live</Badge> : s === 'done' ? <Badge>Finished</Badge> : <Badge>Upcoming</Badge>;
}

/** Start / end / reset + timer controls shared by every game. */
export function GameControls({ k }: { k: PartyKey }) {
  const { view, act, offset } = useAV();
  const g = view.state.party.games[k];
  const [mins, setMins] = useState(5);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge s={g.status} />
      {g.status !== 'live' ? (
        <AsyncButton icon={<Play className="h-4 w-4" />} onRun={() => (g.status === 'done' && !confirm('Restarting clears this game’s results, points and credits. Continue?') ? undefined : act('p.game.start', { key: k }, { success: `${TITLES[k]} started` }))}>
          {g.status === 'done' ? 'Restart' : 'Start game'}
        </AsyncButton>
      ) : (
        <AsyncButton variant="danger" icon={<Square className="h-4 w-4" />} onRun={() => act('p.game.end', { key: k })}>End game</AsyncButton>
      )}
      {k !== 'chaos' && k !== 'auction' && (
        <>
          {(g.endsAt || g.pausedRemainingMs !== null) && <Countdown t={g} offset={offset} className="ml-1 text-lg font-semibold" />}
          <span className="ml-auto flex items-center gap-1">
            <input type="number" className="input !w-16 !py-1.5 text-sm" value={mins} onChange={(e) => setMins(Number(e.target.value))} aria-label="Minutes" />
            <Button size="sm" variant="secondary" icon={<Timer className="h-3.5 w-3.5" />} onClick={() => act('p.game.timer', { key: k, seconds: mins * 60 })}>Set min</Button>
            <Button size="sm" variant="ghost" onClick={() => act('p.game.timer', { key: k, seconds: 60, mode: 'add' })}>+1</Button>
          </span>
        </>
      )}
      <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => confirm(`Reset ${TITLES[k]}? Its results, points and credits are removed.`) && act('p.game.reset', { key: k }, { success: 'Reset' })}>Reset</Button>
    </div>
  );
}

/** Editable instructions + timer length (minutes). */
export function InstructionsEditor({ k, withTimer = true }: { k: PartyKey; withTimer?: boolean }) {
  const { view, act } = useAV();
  const g = view.state.party.games[k];
  const [text, setText] = useState(g.instructions);
  const [mins, setMins] = useState(Math.round(g.timerSec / 60));
  const dirty = text !== g.instructions || (withTimer && mins * 60 !== g.timerSec);
  return (
    <div className="space-y-2">
      <span className="label">Instructions (shown on phones and the TV)</span>
      <textarea className="input min-h-[100px] text-sm" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex items-center gap-2">
        {withTimer && (
          <label className="flex items-center gap-2 text-sm text-steel">
            Timer length (minutes, 0 = none)
            <input type="number" className="input !w-20 !py-1.5" value={mins} onChange={(e) => setMins(Number(e.target.value))} />
          </label>
        )}
        <AsyncButton size="sm" className="ml-auto" disabled={!dirty} onRun={() => act('p.game.config', { key: k, patch: { instructions: text, ...(withTimer ? { timerSec: mins * 60 } : {}) } }, { success: 'Saved' })}>Save</AsyncButton>
      </div>
    </div>
  );
}

/** Overall placings (team games) + award button. */
export function PlacingsEditor({ k, suggest }: { k: 'chaos' | 'heist'; suggest?: () => void }) {
  const { view, act } = useAV();
  const s = view.state;
  const g = s.party.games[k];
  const sc = s.party.scoring;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="label">Final placings</span>
        {suggest && <Button size="sm" variant="ghost" onClick={suggest}>Suggest from results</Button>}
      </div>
      {s.party.teams.map((t) => (
        <div key={t.id} className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
          <span className="flex-1 text-sm">{t.name}</span>
          <select className="input !w-28 !py-1.5 text-sm" value={g.placings[t.id] ?? ''} onChange={(e) => act('p.placings', { key: k, placings: { ...g.placings, [t.id]: e.target.value === '' ? null : Number(e.target.value) } })}>
            <option value="">—</option>
            <option value="1">1st</option>
            <option value="2">2nd</option>
            <option value="3">3rd</option>
          </select>
        </div>
      ))}
      <AsyncButton className="w-full" onRun={() => act('p.award', { key: k }, { success: 'Points awarded — leaderboard on TV' })}>
        {g.awarded ? 'Re-award points' : 'Award points'} ({sc.first}/{sc.second}/{sc.third}{k === 'chaos' ? ` +${sc.allChallengesBonus} all-challenge bonus` : ' − hint costs'})
      </AsyncButton>
    </div>
  );
}
