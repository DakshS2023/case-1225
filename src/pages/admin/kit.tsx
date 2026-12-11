import type { PartyKey } from '@engine/types.ts';
import { Play, RotateCcw, Square, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AsyncButton, Badge, Button, Countdown } from '../../components/ui';
import { useAV } from './ctx';

export const PARTY_ORDER: PartyKey[] = ['silent', 'count', 'taboo', 'memory', 'facedown'];
export const TITLES: Record<PartyKey, string> = { silent: 'Silent Santa', count: '1–25', taboo: 'Taboo', memory: 'The Memory Test', facedown: 'Face Down' };

export function StatusBadge({ s }: { s: 'upcoming' | 'live' | 'done' }) {
  return s === 'live' ? <Badge tone="crit" dot>Live</Badge> : s === 'done' ? <Badge>Finished</Badge> : <Badge>Upcoming</Badge>;
}

/** Start / end / reset + timer, shared by every game. */
export function GameControls({ k, timer = true }: { k: PartyKey; timer?: boolean }) {
  const { view, act, offset } = useAV();
  const g = view.state.party.games[k];
  const [mins, setMins] = useState(Math.max(1, Math.round(g.timerSec / 60)) || 3);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge s={g.status} />
      {g.status !== 'live' ? (
        <AsyncButton icon={<Play className="h-4 w-4" />} onRun={() => (g.status === 'done' && !confirm('Restart? This game’s result and points are cleared.') ? undefined : act('p.game.start', { key: k }, { success: `${TITLES[k]} started` }))}>
          {g.status === 'done' ? 'Restart' : 'Start game'}
        </AsyncButton>
      ) : (
        <AsyncButton variant="secondary" icon={<Square className="h-4 w-4" />} onRun={() => act('p.game.end', { key: k })}>Stop (no result)</AsyncButton>
      )}
      {timer && g.status === 'live' && (
        <>
          {(g.endsAt || g.pausedRemainingMs !== null) && <Countdown t={g} offset={offset} className="ml-1 text-lg font-semibold" />}
          <span className="ml-auto flex items-center gap-1">
            <input type="number" className="input !w-16 !py-1.5 text-sm" value={mins} onChange={(e) => setMins(Number(e.target.value))} aria-label="Minutes" />
            <Button size="sm" variant="secondary" icon={<Timer className="h-3.5 w-3.5" />} onClick={() => act('p.game.timer', { key: k, seconds: mins * 60 })}>Set min</Button>
            <Button size="sm" variant="ghost" onClick={() => act('p.game.timer', { key: k, seconds: 60, mode: 'add' })}>+1</Button>
          </span>
        </>
      )}
      <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => confirm(`Reset ${TITLES[k]}? Its result and points are removed.`) && act('p.game.reset', { key: k }, { success: 'Reset' })}>Reset</Button>
    </div>
  );
}

/** Who won: finish by the game's rule, or decide by hand. */
export function ResultControls({ k, rule }: { k: PartyKey; rule?: string }) {
  const { view, act } = useAV();
  const g = view.state.party.games[k];
  const s = view.state.party.scoring;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="label">Result</span>
        {g.outcome ? <Badge tone={g.outcome === 'group' ? 'green' : 'crit'}>{g.outcome === 'group' ? `Group won (+${s.groupWin})` : `Grinch won (+${s.grinchWin})`}</Badge> : <span className="text-sm text-steel">not decided</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {rule && <AsyncButton disabled={g.status === 'upcoming'} onRun={() => act('p.game.finish', { key: k })}>Finish: {rule}</AsyncButton>}
        <AsyncButton variant="secondary" onRun={() => confirm('The GROUP wins this game?') && act('p.outcome', { key: k, outcome: 'group' })}>Group wins</AsyncButton>
        <AsyncButton variant="danger" onRun={() => confirm('The GRINCH wins this game?') && act('p.outcome', { key: k, outcome: 'grinch' })}>Grinch wins</AsyncButton>
      </div>
    </div>
  );
}

/** Instructions + timer length editor. */
export function InstructionsEditor({ k, timerLabel }: { k: PartyKey; timerLabel?: string }) {
  const { view, act } = useAV();
  const g = view.state.party.games[k];
  const [text, setText] = useState(g.instructions);
  const [mins, setMins] = useState(g.timerSec / 60);
  useEffect(() => setText(g.instructions), [g.instructions]);
  const dirty = text !== g.instructions || (timerLabel !== undefined && mins * 60 !== g.timerSec);
  return (
    <div className="space-y-2">
      <span className="label">Rules (shown on phones and the TV)</span>
      <textarea className="input min-h-[100px] text-sm" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        {timerLabel !== undefined && (
          <label className="flex items-center gap-2 text-sm text-steel">
            {timerLabel}
            <input type="number" step="0.5" className="input !w-20 !py-1.5" value={mins} onChange={(e) => setMins(Number(e.target.value))} />
          </label>
        )}
        <AsyncButton size="sm" className="ml-auto" disabled={!dirty} onRun={() => act('p.game.config', { key: k, patch: { instructions: text, ...(timerLabel !== undefined ? { timerSec: Math.round(mins * 60) } : {}) } }, { success: 'Saved' })}>Save</AsyncButton>
      </div>
    </div>
  );
}
