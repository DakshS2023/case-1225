import { cardValue } from '@engine/facedown.ts';
import { fdTotal } from '@engine/party.ts';
import { CARD_RANKS, type ChaosChallenge, type HeistStage, type PartyKey } from '@engine/types.ts';
import { Check, Minus, Play, Plus, Save, Square, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AsyncButton, Badge, Button, Card, Countdown, Field, PageHeader, SectionTitle } from '../../components/ui';
import { aceLabel, cx, timeSec } from '../../lib/format';
import { useAV } from './ctx';
import { GameControls, InstructionsEditor, PARTY_ORDER, PlacingsEditor, StatusBadge, TITLES } from './kit';

export default function PartyGames() {
  const { key } = useParams();
  const nav = useNavigate();
  const { view } = useAV();
  const k = (PARTY_ORDER.includes(key as PartyKey) ? key : view.state.party.current ?? 'chaos') as PartyKey;
  if (k === 'auction') return <Navigate to="/admin/auction" replace />;
  return (
    <div className="space-y-5">
      <PageHeader kicker="Games" title={TITLES[k]} />
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {PARTY_ORDER.map((g, i) => (
          <button key={g} onClick={() => nav(g === 'auction' ? '/admin/auction' : `/admin/games/${g}`)} className={cx('flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm', g === k ? 'border-signal bg-signal/10 text-paper' : 'border-line text-steel')}>
            {i + 1}. {TITLES[g].replace('Operation: ', '')}
            {view.state.party.games[g].status === 'live' && <span className="h-2 w-2 rounded-full bg-crit blink" />}
          </button>
        ))}
      </div>
      <Card className="p-4"><GameControls k={k} /></Card>
      {k === 'chaos' && <Chaos />}
      {k === 'facedown' && <Facedown />}
      {k === 'heist' && <Heist />}
      {k === 'final' && <Final />}
      <Card className="p-4"><InstructionsEditor k={k} withTimer={k === 'heist' || k === 'final'} /></Card>
    </div>
  );
}

// ---------------------------------------------------------------- 1. Christmas Chaos
function Chaos() {
  const { view, act, offset } = useAV();
  const s = view.state;
  const g = s.party.games.chaos;
  const [edit, setEdit] = useState<ChaosChallenge[] | null>(null);
  return (
    <>
      {g.challenges.map((ch) => (
        <Card key={ch.id} className={cx('p-4', ch.status === 'live' && 'border-signal/60')}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-lg font-semibold">{ch.name}</span>
            <Badge tone={ch.status === 'live' ? 'crit' : 'steel'} dot={ch.status === 'live'}>{ch.status === 'live' ? 'Live' : ch.status === 'done' ? 'Done' : 'Ready'}</Badge>
            {(ch.endsAt || ch.pausedRemainingMs !== null) && <Countdown t={ch} offset={offset} className="text-lg font-semibold" />}
            <div className="ml-auto flex gap-1.5">
              {ch.status !== 'live' ? (
                <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} disabled={g.status !== 'live'} onClick={() => act('p.chaos.challenge', { id: ch.id, op: 'start' })}>Start ({Math.round(ch.timerSec / 60)} min)</Button>
              ) : (
                <Button size="sm" variant="danger" icon={<Square className="h-3.5 w-3.5" />} onClick={() => act('p.chaos.challenge', { id: ch.id, op: 'end' })}>End</Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => act('p.chaos.challenge', { id: ch.id, op: 'reset' })}>Reset</Button>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {s.party.teams.map((t) => {
              const r = ch.results[t.id];
              return (
                <div key={t.id} className="flex items-center gap-2 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
                  <span className="flex-1">{t.name}</span>
                  <select className="input !w-24 !py-1 text-xs" value={r?.place ?? ''} onChange={(e) => act('p.chaos.result', { id: ch.id, teamId: t.id, place: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">Place…</option>
                    <option value="1">1st</option>
                    <option value="2">2nd</option>
                    <option value="3">3rd</option>
                  </select>
                  <label className="flex items-center gap-1 text-xs text-steel">
                    <input type="checkbox" checked={!!r?.completed} onChange={(e) => act('p.chaos.result', { id: ch.id, teamId: t.id, completed: e.target.checked })} /> completed
                  </label>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
      <Card className="p-4"><PlacingsEditor k="chaos" suggest={() => act('p.chaos.suggest')} /></Card>
      <Card className="p-4">
        <SectionTitle kicker="Configure" title="Challenges" right={!edit ? <Button size="sm" variant="secondary" onClick={() => setEdit(g.challenges.map((c) => ({ ...c })))}>Edit</Button> : <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('p.game.config', { key: 'chaos', patch: { challenges: edit } }, { success: 'Challenges saved' }); setEdit(null); }}>Save</AsyncButton>} />
        {edit && (
          <div className="space-y-3">
            {edit.map((c, i) => (
              <div key={c.id} className="space-y-2 rounded-xl border border-line p-3">
                <div className="flex gap-2">
                  <input className="input !py-2" value={c.name} onChange={(e) => setEdit(edit.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <input type="number" className="input !w-24 !py-2" value={Math.round(c.timerSec / 60)} onChange={(e) => setEdit(edit.map((x, j) => (j === i ? { ...x, timerSec: Number(e.target.value) * 60 } : x)))} title="Minutes" />
                  <button className="p-2 text-steel hover:text-crit" onClick={() => setEdit(edit.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
                </div>
                <textarea className="input min-h-[70px] text-sm" value={c.instructions} onChange={(e) => setEdit(edit.map((x, j) => (j === i ? { ...x, instructions: e.target.value } : x)))} placeholder="Instructions" />
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit([...edit, { id: '', name: 'New challenge', instructions: '', timerSec: 300, status: 'ready', endsAt: null, pausedRemainingMs: null, results: {} }])}>Add challenge</Button>
          </div>
        )}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- 2. Face Down
function Facedown() {
  const { view, act } = useAV();
  const s = view.state;
  const g = s.party.games.facedown;
  const [by, setBy] = useState('');
  const total = fdTotal(g);
  return (
    <>
      <Card className="p-5">
        {g.aceMode === 'unset' && <p className="mb-3 rounded-lg border border-amber/50 bg-amber/10 px-3 py-2 text-sm text-amber">Ace value not set yet — Aces count 0 until you choose below.</p>}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="label">Running total</div>
            <div className={cx('font-display text-6xl font-semibold tabular-nums', total > g.threshold ? 'text-crit' : 'text-paper')}>{total}</div>
            <div className="text-xs text-steel">Over {g.threshold}: the Grinch wins · {aceLabel(g.aceMode, g.aceCustom)}</div>
          </div>
          {g.doubleNext && <Badge tone="crit" dot>Next card is DOUBLED (Double Trouble)</Badge>}
          {g.outcome && <Badge tone={g.outcome === 'mole' ? 'crit' : 'green'} className="!text-sm">{g.outcome === 'mole' ? 'Grinch wins' : 'Investigators win'}</Badge>}
        </div>
        {g.status === 'live' && !g.outcome && (
          <>
            <div className="mt-4 flex items-center gap-2">
              <span className="label">Drawn by (optional)</span>
              <select className="input !w-auto !py-1.5 text-sm" value={by} onChange={(e) => setBy(e.target.value)}>
                <option value="">—</option>
                {s.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-2 sm:grid-cols-[repeat(13,minmax(0,1fr))]">
              {CARD_RANKS.map((r) => {
                const v = cardValue(r, g) * (g.doubleNext ? 2 : 1);
                return (
                  <button key={r} onClick={() => act('p.fd.card', { rank: r, by: by || undefined })} className="flex h-16 flex-col items-center justify-center rounded-lg bg-cream text-pine shadow active:scale-95">
                    <span className="font-display text-lg font-bold">{r}</span>
                    <span className={cx('text-[10px] font-bold', v > 0 ? 'text-[#2f6b4a]' : v < 0 ? 'text-berry' : 'text-pine/50')}>{v > 0 ? `+${v}` : v}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="secondary" icon={<Undo2 className="h-4 w-4" />} disabled={!g.cards.length} onClick={() => act('p.fd.undo')}>Undo last</Button>
              <AsyncButton variant="danger" disabled={!g.cards.length} onRun={() => confirm(`Finish with total ${total}?`) && act('p.fd.resolve')}>Finish game</AsyncButton>
            </div>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {g.cards.map((c) => <span key={c.id} className="rounded border border-line px-2 py-1 text-xs">{c.rank}{c.doubled ? ' ×2' : ''}{c.by ? ` · ${s.players.find((p) => p.id === c.by)?.name}` : ''}</span>)}
        </div>
      </Card>
      <FacedownRules />
    </>
  );
}
function FacedownRules() {
  const { view, act } = useAV();
  const g = view.state.party.games.facedown;
  return (
    <Card className="grid gap-3 p-4 md:grid-cols-4">
      <Field label="Ace counts as">
        <select className="input" value={g.aceMode} onChange={(e) => act('p.game.config', { key: 'facedown', patch: { aceMode: e.target.value } })}>
          <option value="unset">Not set (0)</option>
          <option value="one">1 → odd → −1</option>
          <option value="eleven">11 → odd → −11</option>
          <option value="neutral">Neutral (0)</option>
          <option value="custom">Custom value</option>
        </select>
      </Field>
      {g.aceMode === 'custom' && <Field label="Custom Ace value"><input type="number" className="input" defaultValue={g.aceCustom} onBlur={(e) => act('p.game.config', { key: 'facedown', patch: { aceCustom: e.target.value } })} /></Field>}
      <Field label="Grinch wins if total is over"><input type="number" className="input" defaultValue={g.threshold} onBlur={(e) => act('p.game.config', { key: 'facedown', patch: { threshold: e.target.value } })} /></Field>
      <Field label="Starting total"><input type="number" className="input" defaultValue={g.startingTotal} onBlur={(e) => act('p.game.config', { key: 'facedown', patch: { startingTotal: e.target.value } })} /></Field>
    </Card>
  );
}

// ---------------------------------------------------------------- 3. The Christmas Heist
function Heist() {
  const { view, act } = useAV();
  const s = view.state;
  const g = s.party.games.heist;
  const [stages, setStages] = useState<HeistStage[] | null>(null);
  const [cost, setCost] = useState(g.hintCost);
  useEffect(() => setCost(g.hintCost), [g.hintCost]);
  return (
    <>
      <Card className="divide-y divide-line/60">
        {s.party.teams.map((t) => {
          const p = g.progress[t.id];
          const used = p ? Object.values(p.hints).reduce((n, x) => n + x, 0) : 0;
          return (
            <div key={t.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
                <span className="font-semibold">{t.name}</span>
                <span className="text-sm text-steel">stage {Math.min((p?.stage ?? 0) + 1, g.stages.length)}/{g.stages.length} · {used} hint{used === 1 ? '' : 's'} (−{used * g.hintCost})</span>
                {p?.finishedAt && <Badge tone="green">Finished {timeSec(p.finishedAt)} · {g.placings[t.id] ? ['1st', '2nd', '3rd'][g.placings[t.id]! - 1] : ''}</Badge>}
                <div className="ml-auto flex gap-1">
                  <Button size="sm" variant="ghost" icon={<Minus className="h-3.5 w-3.5" />} onClick={() => act('p.heist.set', { teamId: t.id, stage: (p?.stage ?? 0) - 1 })} />
                  <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => act('p.heist.set', { teamId: t.id, stage: (p?.stage ?? 0) + 1 })} />
                </div>
              </div>
              {p?.pending && (
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-amber/50 bg-amber/10 px-3 py-2 text-sm">
                  <span className="flex-1">Stage {p.pending.stage + 1} answer from {s.players.find((x) => x.id === p.pending!.by)?.name}: <b>“{p.pending.answer}”</b></span>
                  <Button size="sm" icon={<Check className="h-3.5 w-3.5" />} onClick={() => act('p.heist.verify', { teamId: t.id, approve: true })}>Correct</Button>
                  <Button size="sm" variant="secondary" icon={<X className="h-3.5 w-3.5" />} onClick={() => act('p.heist.verify', { teamId: t.id, approve: false })}>Wrong</Button>
                </div>
              )}
            </div>
          );
        })}
      </Card>
      <Card className="p-4"><PlacingsEditor k="heist" /></Card>
      <Card className="p-4">
        <SectionTitle
          kicker="Configure"
          title="Stages, answers & hints"
          right={
            !stages ? <Button size="sm" variant="secondary" onClick={() => setStages(g.stages.map((x) => ({ ...x })))}>Edit</Button> : <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('p.game.config', { key: 'heist', patch: { stages, hintCost: cost } }, { success: 'Heist saved' }); setStages(null); }}>Save</AsyncButton>
          }
        />
        <label className="mb-3 flex items-center gap-2 text-sm text-steel">
          Hint cost (team points)
          <input type="number" className="input !w-20 !py-1.5" value={cost} onChange={(e) => setCost(Number(e.target.value))} onBlur={() => !stages && cost !== g.hintCost && act('p.game.config', { key: 'heist', patch: { hintCost: cost } })} />
        </label>
        {!stages && (
          <ol className="space-y-1 text-sm text-steel">
            {g.stages.map((st) => <li key={st.id}><b className="text-paper">{st.title}</b> — answer: {st.answer ? <span className="font-mono text-paper">{st.answer}</span> : <i>host checks by hand</i>} · {st.hints.length} hint{st.hints.length === 1 ? '' : 's'}</li>)}
          </ol>
        )}
        {stages && (
          <div className="space-y-3">
            {stages.map((st, i) => (
              <div key={st.id} className="space-y-2 rounded-xl border border-line p-3">
                <input className="input !py-2 font-semibold" value={st.title} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <textarea className="input min-h-[70px] text-sm" placeholder="What the team sees for this stage" value={st.instructions} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, instructions: e.target.value } : x)))} />
                <input className="input !py-2" placeholder="Answer (leave empty to check by hand)" value={st.answer} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} />
                <textarea className="input min-h-[60px] text-sm" placeholder="Hints, one per line" value={st.hints.join('\n')} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, hints: e.target.value.split('\n') } : x)))} />
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setStages([...stages, { id: '', title: `Stage ${stages.length + 1}`, instructions: '', answer: '', hints: [] }])}>Add stage</Button>
          </div>
        )}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- 5. The Final Mission
function Final() {
  const { view, act } = useAV();
  const s = view.state;
  const g = s.party.games.final;
  const [cfg, setCfg] = useState<{ memory: { id: string; question: string; answer: string }[]; logic: { text: string; answer: string }; code: { text: string; answer: string }; interruptionText: string } | null>(null);
  const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? id;
  return (
    <>
      {g.interruption && g.interruption.endsAt > view.serverNow && (
        <Card className="flex items-center gap-3 border-crit/60 p-4 text-sm">
          <span className="flex-1">Interruption on screen: “{g.interruption.text}”</span>
          <Button size="sm" variant="secondary" onClick={() => act('p.final.clear')}>Clear</Button>
        </Card>
      )}
      <Card className="divide-y divide-line/60">
        {(['memory', 'logic', 'code'] as const).map((k, i) => (
          <div key={k} className="p-4">
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-semibold">{i + 1}. {k === 'code' ? 'Final Code' : k[0].toUpperCase() + k.slice(1)}</span>
              {g.stages[k].done ? <Badge tone="green">Done</Badge> : <Badge>Open</Badge>}
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => act('p.final.stage', { stage: k, done: !g.stages[k].done })}>{g.stages[k].done ? 'Mark not done' : 'Mark done'}</Button>
            </div>
            {g.stages[k].submissions.slice(-3).reverse().map((x, j) => <div key={j} className="mt-1 text-xs text-steel">{timeSec(x.at)} · {name(x.by)}: {x.answer}</div>)}
          </div>
        ))}
      </Card>
      <Card className="flex flex-wrap items-center gap-2 p-4">
        <span className="text-sm">Result: {g.outcome ? <b>{g.outcome === 'complete' ? 'Complete' : 'Failed'}</b> : 'not decided'}</span>
        <AsyncButton className="ml-auto" onRun={() => confirm('Mark the Final Mission COMPLETE and award every team?') && act('p.final.outcome', { outcome: 'complete' })}>Mission complete</AsyncButton>
        <AsyncButton variant="danger" onRun={() => confirm('Mark the Final Mission FAILED?') && act('p.final.outcome', { outcome: 'failed' })}>Mission failed</AsyncButton>
      </Card>
      <Card className="p-4">
        <SectionTitle kicker="Configure" title="Questions, puzzle & code" right={!cfg ? <Button size="sm" variant="secondary" onClick={() => setCfg({ memory: g.memory.map((q) => ({ ...q })), logic: { ...g.logic }, code: { ...g.code }, interruptionText: g.interruptionText })}>Edit</Button> : <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('p.game.config', { key: 'final', patch: cfg }, { success: 'Final Mission saved' }); setCfg(null); }}>Save</AsyncButton>} />
        {!cfg ? (
          <div className="space-y-1 text-sm text-steel">
            <div>{g.memory.length} memory question{g.memory.length === 1 ? '' : 's'}</div>
            <div>Logic: {g.logic.text ? 'set' : <i>not written</i>} · answer {g.logic.answer ? <span className="font-mono text-paper">{g.logic.answer}</span> : <i>host checks</i>}</div>
            <div>Code: {g.code.answer ? <span className="font-mono text-paper">{g.code.answer}</span> : <i>not set</i>}</div>
          </div>
        ) : (
          <div className="space-y-3">
            <span className="label">Memory questions</span>
            {cfg.memory.map((q, i) => (
              <div key={i} className="flex gap-2">
                <input className="input !py-2" placeholder="Question" value={q.question} onChange={(e) => setCfg({ ...cfg, memory: cfg.memory.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)) })} />
                <input className="input !w-40 !py-2" placeholder="Answer" value={q.answer} onChange={(e) => setCfg({ ...cfg, memory: cfg.memory.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)) })} />
                <button className="p-2 text-steel hover:text-crit" onClick={() => setCfg({ ...cfg, memory: cfg.memory.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setCfg({ ...cfg, memory: [...cfg.memory, { id: '', question: '', answer: '' }] })}>Add question</Button>
            <Field label="Logic puzzle"><textarea className="input min-h-[80px] text-sm" value={cfg.logic.text} onChange={(e) => setCfg({ ...cfg, logic: { ...cfg.logic, text: e.target.value } })} /></Field>
            <Field label="Logic answer (empty = host checks)"><input className="input" value={cfg.logic.answer} onChange={(e) => setCfg({ ...cfg, logic: { ...cfg.logic, answer: e.target.value } })} /></Field>
            <Field label="Final code — what players see"><textarea className="input min-h-[60px] text-sm" value={cfg.code.text} onChange={(e) => setCfg({ ...cfg, code: { ...cfg.code, text: e.target.value } })} /></Field>
            <Field label="Lock combination"><input className="input font-mono" value={cfg.code.answer} onChange={(e) => setCfg({ ...cfg, code: { ...cfg.code, answer: e.target.value } })} /></Field>
            <Field label="Default LAST CHRISTMAS interruption"><input className="input" value={cfg.interruptionText} onChange={(e) => setCfg({ ...cfg, interruptionText: e.target.value })} /></Field>
          </div>
        )}
      </Card>
    </>
  );
}

export { StatusBadge };
