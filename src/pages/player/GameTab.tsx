import type { PartyPlayerView } from '@engine/party.ts';
import type { PartyKey } from '@engine/types.ts';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChevronRight, Hourglass, Lightbulb, Lock, Send } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Star } from '../../components/Decor';
import { Button, Countdown } from '../../components/ui';
import { aceLabel, cx } from '../../lib/format';
import { usePV } from './ctx';

type Games = PartyPlayerView['games'];
const ORDER: PartyKey[] = ['chaos', 'facedown', 'heist', 'auction', 'final'];
const place = (n: number | null | undefined) => (n ? ['1st', '2nd', '3rd'][n - 1] : '—');

export default function GameTab() {
  const { view } = usePV();
  const nav = useNavigate();
  const { key } = useParams();
  const party = view.party;
  const k = (ORDER.includes(key as PartyKey) ? key : party.current) as PartyKey | null;

  if (!k)
    return (
      <div className="space-y-5">
        <Title kicker="Tonight’s five games" title="Games" />
        <GameList onPick={(x) => nav(x === 'auction' ? '/app/auction' : `/app/game/${x}`)} />
      </div>
    );
  if (k === 'auction') return <Navigate to="/app/auction" replace />;
  const g = party.games[k];
  return (
    <div className="space-y-4">
      <div className="paper relative overflow-hidden p-5">
        <Star className="absolute right-4 top-4 h-6 w-6 text-[#b08a43]/60" />
        <div className="label">Game {g.number} of 5 · {g.type}</div>
        <h1 className="mt-1 pr-8 font-display text-[28px] font-semibold leading-tight">{g.title}</h1>
        <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-pine/85">{g.instructions}</p>
        <div className="mt-3 flex items-center gap-2">
          <Status s={g.status} />
          {g.status === 'live' && (g.endsAt || g.pausedRemainingMs !== null) && <Timer t={g} />}
        </div>
      </div>
      {g.status === 'upcoming' && (
        <div className="card p-6 text-center">
          <Hourglass className="mx-auto h-7 w-7 text-signal" />
          <div className="mt-2 font-display text-xl font-semibold">Not started yet</div>
          <p className="mx-auto mt-1 max-w-xs text-sm text-steel">The host will start this game. Read the instructions above, then put your phone away until then.</p>
        </div>
      )}
      {g.status !== 'upcoming' && (
        <>
          {k === 'chaos' && <Chaos g={party.games.chaos} myTeam={party.myTeamId} teams={party.teams} />}
          {k === 'facedown' && <Facedown g={party.games.facedown} />}
          {k === 'heist' && <Heist g={party.games.heist} />}
          {k === 'final' && <Final g={party.games.final} />}
        </>
      )}
      <button onClick={() => nav('/app/game/list')} className="w-full text-center text-sm text-steel hover:text-paper">All five games →</button>
      {key === 'list' && <GameList onPick={(x) => nav(x === 'auction' ? '/app/auction' : `/app/game/${x}`)} />}
    </div>
  );
}

function Title({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div>
      <div className="label !text-signal">{kicker}</div>
      <h1 className="font-display text-[30px] font-semibold">{title}</h1>
    </div>
  );
}
function Status({ s }: { s: 'upcoming' | 'live' | 'done' }) {
  return <span className={cx('rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider', s === 'live' ? 'bg-berry text-cream' : s === 'done' ? 'bg-pine/10 text-pine/70' : 'bg-pine/10 text-pine/60')}>{s === 'live' ? 'Live now' : s === 'done' ? 'Finished' : 'Coming up'}</span>;
}
function Timer({ t }: { t: { endsAt: number | null; pausedRemainingMs: number | null } }) {
  const { offset } = usePV();
  return (
    <span className="inline-flex items-center rounded-full bg-pine px-3 py-1 text-cream">
      <Countdown t={t} offset={offset} className="!text-cream font-semibold" />
    </span>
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
            <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-display text-lg font-semibold', g.status === 'done' ? 'border-transparent bg-[#2f6b4a] text-cream' : g.status === 'live' ? 'border-signal bg-signal text-pine' : 'border-line text-steel')}>
              {g.status === 'done' ? <CheckCircle2 className="h-5 w-5" /> : g.number}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-[17px] font-semibold">{g.title}</span>
              <span className="block text-xs text-steel">{g.type}{g.status === 'live' ? ' · Live now' : g.status === 'done' ? ' · Finished' : ''}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-steel" />
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- 1. Christmas Chaos
function Chaos({ g, myTeam, teams }: { g: Games['chaos']; myTeam: string | null; teams: PartyPlayerView['teams'] }) {
  const cur = g.challenges.find((c) => c.id === g.current);
  return (
    <div className="space-y-3">
      {cur && cur.status === 'live' && (
        <div className="card border-signal/60 p-5">
          <div className="label !text-signal">Now playing</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="font-display text-2xl font-semibold">{cur.name}</div>
            {(cur.endsAt || cur.pausedRemainingMs !== null) && <Timer t={cur} />}
          </div>
          <p className="mt-2 whitespace-pre-line text-[15px] text-steel">{cur.instructions}</p>
        </div>
      )}
      <div className="card divide-y divide-line/60">
        {g.challenges.map((c) => (
          <div key={c.id} className="px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-steel">{c.status === 'live' ? 'Live' : c.status === 'done' ? 'Done' : 'Coming up'}</span>
            </div>
            {c.status === 'done' && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {teams.map((t) => (
                  <span key={t.id} className={cx('rounded-full border px-2.5 py-0.5 text-xs', t.id === myTeam ? 'border-signal' : 'border-line')}>
                    {t.name.replace('Team ', '')}: {place(c.results[t.id]?.place)}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {g.awarded && <Placings placings={g.placings} teams={teams} />}
    </div>
  );
}
function Placings({ placings, teams }: { placings: Record<string, number | null>; teams: PartyPlayerView['teams'] }) {
  return (
    <div className="card p-4">
      <div className="label mb-2">Final placings</div>
      {[...teams].sort((a, b) => (placings[a.id] ?? 9) - (placings[b.id] ?? 9)).map((t) => (
        <div key={t.id} className="flex items-center gap-2 py-1">
          <span className="w-8 font-display font-semibold text-signal">{place(placings[t.id])}</span>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
          <span>{t.name}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- 2. Face Down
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
        <p className="mt-3 text-steel">Over <b className="text-paper">{g.threshold}</b> at the end: the Grinch wins. {g.threshold} or below: the investigators win.</p>
      </div>
      <div className="card p-5 text-center">
        <div className="label">Running total</div>
        <motion.div key={g.total} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className={cx('font-display text-7xl font-semibold tabular-nums', danger ? 'text-crit' : 'text-paper')}>{g.total}</motion.div>
        <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-ink">
          <motion.div className={cx('h-full', danger ? 'bg-crit' : 'bg-signal')} animate={{ width: `${pct}%` }} />
          <div className="absolute inset-y-0 w-0.5 bg-amber" style={{ left: `${(100 / 1.5).toFixed(1)}%` }} />
        </div>
      </div>
      {g.outcome && <div className={cx('rounded-2xl p-5 text-center font-display text-2xl font-semibold', g.outcome === 'mole' ? 'bg-berry text-cream' : 'bg-[#2f6b4a] text-cream')}>{g.outcome === 'mole' ? 'The Grinch wins.' : 'The investigators win!'}</div>}
      <div className="flex flex-wrap gap-2">
        <AnimatePresence>
          {g.cards.map((c) => (
            <motion.div key={c.id} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="relative flex h-20 w-14 flex-col items-center justify-center rounded-lg bg-cream text-pine shadow-lg">
              <span className="font-display text-xl font-bold">{c.rank}</span>
              <span className={cx('text-[11px] font-bold', c.value > 0 ? 'text-[#2f6b4a]' : c.value < 0 ? 'text-berry' : 'text-pine/50')}>{c.value > 0 ? `+${c.value}` : c.value}</span>
              {c.doubled && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-berry px-1.5 text-[10px] font-bold text-cream">×2</span>}
            </motion.div>
          ))}
        </AnimatePresence>
        {!g.cards.length && <p className="text-sm text-steel">Cards appear here as they are turned over at the table.</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 3. The Christmas Heist
function Heist({ g }: { g: Games['heist'] }) {
  const { act, view } = usePV();
  const [answer, setAnswer] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmHint, setConfirmHint] = useState(false);
  const mine = g.mine;
  const st = mine ? g.stages[mine.stage] : null;
  const live = g.status === 'live';
  return (
    <div className="space-y-3">
      <div className="card p-4">
        <div className="label mb-2">Race board</div>
        {g.teams.map((t) => (
          <div key={t.teamId} className="flex items-center gap-2 py-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
            <span className={cx('w-28 truncate text-sm', t.teamId === mine?.teamId && 'font-semibold')}>{t.name}</span>
            <div className="flex flex-1 gap-1">
              {Array.from({ length: g.stageCount }).map((_, i) => <span key={i} className={cx('h-2 flex-1 rounded-full', i < t.stage ? 'bg-signal' : 'bg-line')} />)}
            </div>
            {t.finished && <span className="text-xs font-semibold text-signal">Done · {place(g.placings[t.teamId])}</span>}
          </div>
        ))}
      </div>

      {!mine && <div className="card p-4 text-sm text-steel">You’re not in a team for this game.</div>}
      {mine?.finished && <div className="rounded-2xl bg-[#2f6b4a] p-5 text-center font-display text-2xl font-semibold text-cream">Your team cracked the heist!</div>}

      {mine && st && !mine.finished && (
        <div className="paper p-5">
          <div className="label">Stage {mine.stage + 1} of {g.stageCount}</div>
          <div className="mt-1 font-display text-2xl font-semibold">{st.title}</div>
          {st.instructions && <p className="mt-2 whitespace-pre-line text-[15px] text-pine/85">{st.instructions}</p>}
          {mine.hintsHere.map((h, i) => <p key={i} className="mt-3 rounded-xl bg-[#efe2c4] px-3 py-2 text-sm"><b>Hint {i + 1}:</b> {h}</p>)}
          {mine.pending ? (
            <p className="mt-4 rounded-xl bg-white/60 px-3 py-3 text-sm">“{mine.pending.answer}” sent — the host is checking it.</p>
          ) : (
            live && (
              <form
                className="mt-4 flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await act<{ correct?: boolean; pending?: boolean }>('p.heist.answer', { answer });
                  if (!r) return;
                  setMsg(r.pending ? { ok: true, text: 'Sent to the host to check.' } : r.correct ? { ok: true, text: 'Correct! Open the next envelope.' } : { ok: false, text: 'Not quite — try again.' });
                  if (r.correct || r.pending) setAnswer('');
                }}
              >
                <input className="input" placeholder="Your team’s answer" value={answer} onChange={(e) => setAnswer(e.target.value)} />
                <Button type="submit" disabled={!answer.trim()} icon={<Send className="h-4 w-4" />}>Send</Button>
              </form>
            )
          )}
          {msg && <p className={cx('mt-2 text-sm font-semibold', msg.ok ? 'text-[#2f6b4a]' : 'text-berry')}>{msg.text}</p>}
          {live && !mine.pending && (
            <div className="mt-4 border-t border-[#e2d2ac] pt-3">
              {!confirmHint ? (
                <button className="flex items-center gap-1.5 text-sm text-pine/70" onClick={() => setConfirmHint(true)}>
                  <Lightbulb className="h-4 w-4" /> Need a hint? (costs your team {g.hintCost} points)
                </button>
              ) : (
                <div className="flex items-center gap-2 text-sm">
                  <span className="flex-1">Spend {g.hintCost} team points on a hint?</span>
                  <Button size="sm" variant="secondary" className="!border-[#d8c49a] !bg-white/60 !text-pine" onClick={() => setConfirmHint(false)}>No</Button>
                  <Button size="sm" onClick={async () => { const r = await act<{ hint: string | null }>('p.heist.hint'); setConfirmHint(false); if (r && !r.hint) setMsg({ ok: true, text: 'Hint requested — the host will come over.' }); }}>Yes</Button>
                </div>
              )}
              <p className="mt-1 text-xs text-pine/50">Hints used by your team: {mine.hintsUsed}</p>
            </div>
          )}
        </div>
      )}
      {g.awarded && <Placings placings={g.placings} teams={view.party.teams} />}
    </div>
  );
}

// ---------------------------------------------------------------- 5. The Final Mission
function Final({ g }: { g: Games['final'] }) {
  const { act } = usePV();
  const [mem, setMem] = useState<Record<string, string>>({});
  const [logic, setLogic] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const live = g.status === 'live';
  const submit = async (stage: string, payload: Record<string, unknown>) => {
    const r = await act<{ correct: boolean | null; pending: boolean }>('p.final.answer', { stage, ...payload });
    if (r) setMsg(r.pending ? 'Sent — the host will confirm.' : r.correct ? 'Correct!' : 'Not right yet — keep going.');
  };
  // Called as a plain function (not <Stage/>) so inputs keep focus while typing.
  const stage = (k: 'memory' | 'logic' | 'code', n: number, title: string, children: React.ReactNode) => {
    const prevDone = n === 1 || g.stages[(['memory', 'logic', 'code'] as const)[n - 2]].done;
    return (
      <div className={cx('card p-4', g.stages[k].done && 'border-signal/50')}>
        <div className="flex items-center justify-between">
          <div className="font-display text-lg font-semibold">{n}. {title}</div>
          {g.stages[k].done ? <CheckCircle2 className="h-5 w-5 text-signal" /> : !prevDone ? <Lock className="h-4 w-4 text-steel" /> : null}
        </div>
        {!g.stages[k].done && prevDone && live && <div className="mt-3 space-y-2">{children}</div>}
      </div>
    );
  };
  return (
    <div className="space-y-3">
      {g.outcome && <div className={cx('rounded-2xl p-5 text-center font-display text-2xl font-semibold text-cream', g.outcome === 'complete' ? 'bg-[#2f6b4a]' : 'bg-berry')}>{g.outcome === 'complete' ? 'Mission complete!' : 'Mission failed.'}</div>}
      {stage('memory', 1, 'Memory', <>
        {g.memory.length === 0 && <p className="text-sm text-steel">The host will read the questions out.</p>}
        {g.memory.map((q) => (
          <label key={q.id} className="block text-sm">
            {q.question}
            <input className="input mt-1" value={mem[q.id] ?? ''} onChange={(e) => setMem({ ...mem, [q.id]: e.target.value })} />
          </label>
        ))}
        {g.memory.length > 0 && <Button className="w-full" onClick={() => submit('memory', { answers: mem })}>Send the group’s answers</Button>}
      </>)}
      {stage('logic', 2, 'Logic', <>
        {g.logic && <p className="whitespace-pre-line text-sm text-steel">{g.logic}</p>}
        <div className="flex gap-2">
          <input className="input" placeholder="Answer" value={logic} onChange={(e) => setLogic(e.target.value)} />
          <Button disabled={!logic.trim()} onClick={() => submit('logic', { answer: logic })}>Send</Button>
        </div>
      </>)}
      {stage('code', 3, 'Final Code', <>
        {g.code && <p className="whitespace-pre-line text-sm text-steel">{g.code}</p>}
        <div className="flex gap-2">
          <input className="input font-mono tracking-widest" placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button disabled={!code.trim()} onClick={() => submit('code', { answer: code })}>Try</Button>
        </div>
        <p className="text-xs text-steel">The real lock is on the table — this just records the code.</p>
      </>)}
      {msg && <p className="text-center text-sm font-semibold text-signal">{msg}</p>}
    </div>
  );
}
