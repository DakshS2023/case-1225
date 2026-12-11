import type { PartyPlayerView } from '@engine/party.ts';
import type { PartyKey } from '@engine/types.ts';
import { AnimatePresence, motion } from 'framer-motion';
import { Ban, Check, CheckCircle2, ChevronRight, Eye, Headphones, Heart, Hourglass, SkipForward, XCircle } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Star } from '../../components/Decor';
import { AssetImage, Button, Countdown } from '../../components/ui';
import { aceLabel, cx } from '../../lib/format';
import { usePV } from './ctx';

type Games = PartyPlayerView['games'];
const ORDER: PartyKey[] = ['silent', 'count', 'taboo', 'memory', 'facedown'];

export default function GameTab() {
  const { view } = usePV();
  const nav = useNavigate();
  const { key } = useParams();
  const party = view.party;
  const k = (ORDER.includes(key as PartyKey) ? key : party.current) as PartyKey | null;

  if (!k)
    return (
      <div className="space-y-5">
        <div>
          <div className="label !text-signal">Tonight’s five games</div>
          <h1 className="font-display text-[30px] font-semibold">Games</h1>
          <p className="text-sm text-steel">Everyone plays together. Win as a group — and watch out for the Grinch.</p>
        </div>
        <GameList onPick={(x) => nav(`/app/game/${x}`)} />
      </div>
    );
  const g = party.games[k];
  return (
    <div className="space-y-4">
      <div className="paper relative overflow-hidden p-5">
        <Star className="absolute right-4 top-4 h-6 w-6 text-[#b08a43]/60" />
        <div className="label">Game {g.number} of 5 · {g.type}</div>
        <h1 className="mt-1 pr-8 font-display text-[30px] font-semibold leading-tight">{g.title}</h1>
        <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-pine/85">{g.instructions}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className={cx('rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider', g.status === 'live' ? 'bg-berry text-cream' : 'bg-pine/10 text-pine/60')}>{g.status === 'live' ? 'Live now' : g.status === 'done' ? 'Finished' : 'Coming up'}</span>
          {g.status === 'live' && (g.endsAt || g.pausedRemainingMs !== null) && <Timer t={g} />}
        </div>
      </div>

      {g.outcome && <Outcome side={g.outcome} />}

      {g.status === 'upcoming' && (
        <div className="card p-6 text-center">
          <Hourglass className="mx-auto h-7 w-7 text-signal" />
          <div className="mt-2 font-display text-xl font-semibold">Not started yet</div>
          <p className="mx-auto mt-1 max-w-xs text-sm text-steel">The host will start this game. Read the rules above, then put your phone away until then.</p>
        </div>
      )}
      {g.status !== 'upcoming' && (
        <>
          {k === 'silent' && <Silent g={party.games.silent} />}
          {k === 'count' && <Count g={party.games.count} />}
          {k === 'taboo' && <Taboo g={party.games.taboo} />}
          {k === 'memory' && <Memory g={party.games.memory} />}
          {k === 'facedown' && <Facedown g={party.games.facedown} />}
        </>
      )}
      <button onClick={() => nav('/app/game/list')} className="w-full text-center text-sm text-steel hover:text-paper">All five games →</button>
      {key === 'list' && <GameList onPick={(x) => nav(`/app/game/${x}`)} />}
    </div>
  );
}

function Timer({ t }: { t: { endsAt: number | null; pausedRemainingMs: number | null } }) {
  const { offset } = usePV();
  return (
    <span className="inline-flex items-center rounded-full bg-pine px-3 py-1 text-cream">
      <Countdown t={t} offset={offset} className="!text-cream font-semibold" />
    </span>
  );
}
function Outcome({ side }: { side: 'group' | 'grinch' }) {
  return (
    <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cx('rounded-2xl p-5 text-center font-display text-2xl font-semibold text-cream', side === 'group' ? 'bg-[#2f6b4a]' : 'bg-berry')}>
      {side === 'group' ? 'The group wins! +10 Group points' : 'The Grinch wins. +10 Grinch points'}
    </motion.div>
  );
}
function Tally({ items }: { items: [string, number | string, string?][] }) {
  return (
    <div className="card grid divide-x divide-line/60 p-0 text-center" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(([label, value, color]) => (
        <div key={label} className="p-3">
          <div className="label">{label}</div>
          <div className={cx('font-display text-3xl font-semibold tabular-nums', color)}>{value}</div>
        </div>
      ))}
    </div>
  );
}

export function GameList({ onPick }: { onPick: (k: PartyKey) => void }) {
  const { view } = usePV();
  return (
    <div className="space-y-2">
      {ORDER.map((k) => {
        const g = view.party.games[k];
        return (
          <button key={k} onClick={() => onPick(k)} className={cx('card flex w-full items-center gap-3.5 p-4 text-left', g.status === 'live' && 'border-signal/70 bg-navy2')}>
            <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-display text-lg font-semibold', g.outcome === 'group' ? 'border-transparent bg-[#2f6b4a] text-cream' : g.outcome === 'grinch' ? 'border-transparent bg-berry text-cream' : g.status === 'live' ? 'border-signal bg-signal text-pine' : 'border-line text-steel')}>
              {g.outcome === 'group' ? <CheckCircle2 className="h-5 w-5" /> : g.outcome === 'grinch' ? <XCircle className="h-5 w-5" /> : g.number}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-[17px] font-semibold">{g.title}</span>
              <span className="block text-xs text-steel">{g.type}{g.status === 'live' ? ' · Live now' : g.outcome ? ` · ${g.outcome === 'group' ? 'Group won' : 'Grinch won'}` : ''}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-steel" />
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- 1. Silent Santa
function Silent({ g }: { g: Games['silent'] }) {
  return (
    <div className="space-y-3">
      <Tally items={[['Correct', g.right, 'text-[#9fd0a8]'], ['Missed', g.wrong, 'text-crit'], ['Needed', g.target]]} />
      {g.status === 'live' && g.amListener && (
        <div className="paper p-6 text-center">
          <Headphones className="mx-auto h-12 w-12 text-berry" />
          <div className="mt-3 font-display text-2xl font-semibold">You’re the listener</div>
          <p className="mt-2 text-[15px] text-pine/80">Headphones on, music up. Watch their lips and guess the phrase out loud.</p>
        </div>
      )}
      {g.status === 'live' && !g.amListener && (
        <AnimatePresence mode="wait">
          <motion.div key={g.index} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="paper p-6 text-center">
            <div className="label">Phrase {Math.min(g.index + 1, g.total)} of {g.total} · listener: {g.listener ?? 'not chosen yet'}</div>
            {g.phrase ? (
              <>
                <div className="mt-3 font-display text-[28px] font-semibold leading-tight">“{g.phrase}”</div>
                <p className="mt-3 text-sm text-pine/70">Say it to the listener — clearly, no shouting, no gestures. Don’t show your screen!</p>
              </>
            ) : (
              <div className="mt-3 text-pine/70">No more phrases — the host will finish the game.</div>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 2. 1–25
function Count({ g }: { g: Games['count'] }) {
  return (
    <div className="space-y-3">
      <div className="card p-6 text-center">
        <div className="label">We’ve counted to</div>
        <motion.div key={g.count} initial={{ scale: 1.2 }} animate={{ scale: 1 }} className="font-display text-8xl font-semibold tabular-nums">{g.count}</motion.div>
        <div className="text-steel">of {g.goal}</div>
        <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-ink">
          <motion.div className="h-full bg-signal" animate={{ width: `${(g.count / g.goal) * 100}%` }} />
        </div>
      </div>
      <div className="card flex items-center justify-between p-4">
        <span className="label">Chances left</span>
        <span className="flex gap-1.5">
          {Array.from({ length: g.maxChances }).map((_, i) => <Heart key={i} className={cx('h-6 w-6', i < g.chances ? 'fill-crit text-crit' : 'text-line')} />)}
        </span>
      </div>
      <p className="text-center text-sm text-steel">Put your phone down — this one is all about listening to each other.</p>
    </div>
  );
}

// ---------------------------------------------------------------- 3. Taboo
function Taboo({ g }: { g: Games['taboo'] }) {
  const { act } = usePV();
  return (
    <div className="space-y-3">
      <Tally items={[['Guessed', g.got, 'text-[#9fd0a8]'], ['Skipped', g.skipped], ['Buzzed', g.buzzed, 'text-crit'], ['Needed', g.target]]} />
      {g.status === 'live' && g.amDescriber && g.card && (
        <AnimatePresence mode="wait">
          <motion.div key={g.index} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="paper p-6 text-center">
            <div className="label">You’re describing · card {g.index + 1} of {g.total}</div>
            <div className="mt-2 font-display text-[36px] font-semibold leading-tight">{g.card.word}</div>
            <div className="mt-4 rounded-xl bg-berry/10 p-3">
              <div className="label mb-1 !text-berry">Don’t say</div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {g.card.forbidden.map((w) => <span key={w} className="rounded-full bg-berry px-3 py-1 text-sm font-semibold text-cream line-through decoration-cream/60">{w}</span>)}
              </div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <Button variant="secondary" className="!border-[#d8c49a] !bg-white/60 !text-pine" icon={<SkipForward className="h-4 w-4" />} onClick={() => act('p.taboo.mark', { result: 'skip' })}>Skip</Button>
              <Button variant="danger" icon={<Ban className="h-4 w-4" />} onClick={() => act('p.taboo.mark', { result: 'buzz' })}>Oops</Button>
              <Button icon={<Check className="h-4 w-4" />} onClick={() => act('p.taboo.mark', { result: 'got' })}>Got it!</Button>
            </div>
            <p className="mt-3 text-xs text-pine/60">“Oops” = you said a forbidden word. Keep your screen to yourself!</p>
          </motion.div>
        </AnimatePresence>
      )}
      {g.status === 'live' && g.amDescriber && !g.card && <div className="card p-5 text-center text-steel">No more cards — great job!</div>}
      {g.status === 'live' && !g.amDescriber && (
        <div className="card p-6 text-center">
          <div className="label">Describing now</div>
          <div className="font-display text-3xl font-semibold">{g.describer ?? 'Waiting for the host…'}</div>
          <p className="mt-2 text-sm text-steel">Shout out your guesses! Phone down, ears open.</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 4. The Memory Test
function Memory({ g }: { g: Games['memory'] }) {
  const text = { ready: 'Get ready — look at the TV.', show: 'Memorise every ornament!', hidden: 'The picture is gone… what do you remember?', compare: 'What has changed, been added or removed?' }[g.phase];
  return (
    <div className="space-y-3">
      <div className="card p-5 text-center">
        <Eye className="mx-auto h-7 w-7 text-signal" />
        <div className="mt-2 font-display text-xl font-semibold">{text}</div>
        {g.status === 'live' && (g.endsAt || g.pausedRemainingMs !== null) && <div className="mt-2"><Timer t={g} /></div>}
      </div>
      {g.image && <AssetImage id={g.image} className="w-full rounded-2xl border border-line !object-contain bg-ink" />}
      <Tally items={[['Spotted', g.found, 'text-[#9fd0a8]'], ['Changes', g.totalChanges], ['Needed', g.target]]} />
      <p className="text-center text-sm text-steel">Tell the host what you spot — the TV has the big picture.</p>
    </div>
  );
}

// ---------------------------------------------------------------- 5. Face Down
function Facedown({ g }: { g: Games['facedown'] }) {
  const pct = Math.max(0, Math.min(100, (g.total / (g.threshold * 1.5)) * 100));
  const danger = g.total > g.threshold;
  return (
    <div className="space-y-3">
      <div className="card p-4 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-line p-2.5"><b className="text-signal">Even</b> cards add</div>
          <div className="rounded-xl border border-line p-2.5"><b className="text-crit">Odd</b> cards subtract</div>
          <div className="rounded-xl border border-line p-2.5"><b>J Q K</b> count as zero</div>
          <div className="rounded-xl border border-line p-2.5 text-xs text-steel">{aceLabel(g.aceMode, g.aceCustom)}</div>
        </div>
        <p className="mt-3 text-steel">Over <b className="text-paper">{g.threshold}</b> at the end: the Grinch wins. {g.threshold} or below: the group wins.</p>
      </div>
      <div className="card p-5 text-center">
        <div className="label">Running total</div>
        <motion.div key={g.total} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className={cx('font-display text-7xl font-semibold tabular-nums', danger ? 'text-crit' : 'text-paper')}>{g.total}</motion.div>
        <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-ink">
          <motion.div className={cx('h-full', danger ? 'bg-crit' : 'bg-signal')} animate={{ width: `${pct}%` }} />
          <div className="absolute inset-y-0 w-0.5 bg-amber" style={{ left: `${(100 / 1.5).toFixed(1)}%` }} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {g.cards.map((c) => (
          <motion.div key={c.id} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="flex h-20 w-14 flex-col items-center justify-center rounded-lg bg-cream text-pine shadow-lg">
            <span className="font-display text-xl font-bold">{c.rank}</span>
            <span className={cx('text-[11px] font-bold', c.value > 0 ? 'text-[#2f6b4a]' : c.value < 0 ? 'text-berry' : 'text-pine/50')}>{c.value > 0 ? `+${c.value}` : c.value}</span>
          </motion.div>
        ))}
        {!g.cards.length && <p className="text-sm text-steel">Cards appear here as they are turned over at the table.</p>}
      </div>
    </div>
  );
}
