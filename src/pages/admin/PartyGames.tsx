import { cardValue } from '@engine/facedown.ts';
import { fdTotal } from '@engine/party.ts';
import { CARD_RANKS, type PartyKey } from '@engine/types.ts';
import { Check, Eye, EyeOff, ImagePlus, Minus, Plus, Save, Undo2, X, Zap } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AssetImage, AsyncButton, Button, Card, Field, PageHeader, SectionTitle } from '../../components/ui';
import { fileToDataUrl } from '../../lib/image';
import { aceLabel, cx } from '../../lib/format';
import { useAV } from './ctx';
import { GameControls, InstructionsEditor, PARTY_ORDER, ResultControls, TITLES } from './kit';

export default function PartyGames() {
  const { key } = useParams();
  const nav = useNavigate();
  const { view } = useAV();
  const k = (PARTY_ORDER.includes(key as PartyKey) ? key : view.state.party.current ?? 'silent') as PartyKey;
  return (
    <div className="space-y-5">
      <PageHeader kicker="Games" title={TITLES[k]} />
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {PARTY_ORDER.map((g, i) => {
          const gg = view.state.party.games[g];
          return (
            <button key={g} onClick={() => nav(`/admin/games/${g}`)} className={cx('flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm', g === k ? 'border-signal bg-signal/10 text-paper' : 'border-line text-steel')}>
              {i + 1}. {TITLES[g]}
              {gg.status === 'live' && <span className="h-2 w-2 rounded-full bg-crit blink" />}
              {gg.outcome && <span className={cx('h-2 w-2 rounded-full', gg.outcome === 'group' ? 'bg-emerald-400' : 'bg-crit')} />}
            </button>
          );
        })}
      </div>
      <Card className="p-4"><GameControls k={k} timer={k !== 'count' && k !== 'facedown'} /></Card>
      {k === 'silent' && <Silent />}
      {k === 'count' && <Count />}
      {k === 'taboo' && <Taboo />}
      {k === 'memory' && <Memory />}
      {k === 'facedown' && <Facedown />}
      <Card className="p-4">
        <InstructionsEditor k={k} timerLabel={k === 'taboo' ? 'Time limit (minutes, 0 = none)' : k === 'memory' ? 'Time to answer after picture B (minutes)' : k === 'silent' ? 'Time limit (minutes, 0 = none)' : undefined} />
      </Card>
    </div>
  );
}

function PlayerPick({ value, onChange, label }: { value: string | null; onChange: (id: string) => void; label: string }) {
  const { view } = useAV();
  return (
    <Field label={label}>
      <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {view.state.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </Field>
  );
}
function TargetField({ k, value, label }: { k: PartyKey; value: number; label: string }) {
  const { act } = useAV();
  return (
    <Field label={label}>
      <input type="number" className="input" defaultValue={value} onBlur={(e) => Number(e.target.value) !== value && act('p.game.config', { key: k, patch: { target: e.target.value } }, { success: 'Saved' })} />
    </Field>
  );
}

// ---------------------------------------------------------------- 1. Silent Santa
function Silent() {
  const { view, act } = useAV();
  const g = view.state.party.games.silent;
  const [list, setList] = useState<string | null>(null);
  const right = Object.values(g.results).filter((r) => r === 'right').length;
  const wrong = Object.values(g.results).filter((r) => r === 'wrong').length;
  const ph = g.phrases[g.index];
  return (
    <>
      <Card className="grid gap-3 p-4 md:grid-cols-2">
        <PlayerPick label="Listener (wears the headphones — never sees the phrase)" value={g.listenerId} onChange={(id) => act('p.silent.listener', { playerId: id || null }, { success: 'Listener set' })} />
        <TargetField k="silent" value={g.target} label="Correct guesses the group needs to win" />
      </Card>
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div className="label">Phrase {Math.min(g.index + 1, g.phrases.length)} of {g.phrases.length}</div>
          <div className="text-sm"><b className="text-emerald-300">{right}</b> right · <b className="text-crit">{wrong}</b> missed · need {g.target}</div>
        </div>
        <div className="mt-2 font-display text-3xl font-semibold">{ph ? `“${ph.text}”` : 'No more phrases'}</div>
        <p className="mt-1 text-xs text-steel">Shown on every phone except the listener’s. Never on the TV.</p>
        {g.status === 'live' && ph && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={<Check className="h-4 w-4" />} onClick={() => act('p.silent.mark', { result: 'right' })}>Guessed it</Button>
            <Button variant="danger" icon={<X className="h-4 w-4" />} onClick={() => act('p.silent.mark', { result: 'wrong' })}>Missed</Button>
            <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} disabled={g.index === 0} onClick={() => act('p.silent.undo')}>Undo</Button>
          </div>
        )}
      </Card>
      <Card className="p-4"><ResultControls k="silent" rule={`${right}/${g.target} correct`} /></Card>
      <Card className="p-4">
        <SectionTitle kicker="Configure" title="Phrases" right={list === null ? <Button size="sm" variant="secondary" onClick={() => setList(g.phrases.map((p) => p.text).join('\n'))}>Edit</Button> : <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('p.game.config', { key: 'silent', patch: { phrases: list.split('\n').map((text) => ({ text })) } }, { success: 'Phrases saved' }); setList(null); }}>Save</AsyncButton>} />
        {list !== null ? <textarea className="input min-h-[200px] text-sm" value={list} onChange={(e) => setList(e.target.value)} placeholder="One phrase per line" /> : <p className="text-sm text-steel">{g.phrases.length} phrases. One per line when editing.</p>}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- 2. 1–25
function Count() {
  const { view, act } = useAV();
  const g = view.state.party.games.count;
  return (
    <>
      <Card className="p-5 text-center">
        <div className="label">Counted to</div>
        <div className="font-display text-7xl font-semibold tabular-nums">{g.count}<span className="text-2xl text-steel"> / {g.goal}</span></div>
        <div className="mt-2 text-sm">Chances left: <b className="text-crit">{g.chances}</b> of {g.maxChances}</div>
        {g.status === 'live' && (
          <div className="mt-5 grid grid-cols-3 gap-2">
            <Button size="lg" icon={<Plus className="h-5 w-5" />} onClick={() => act('p.count.up')}>Next number</Button>
            <Button size="lg" variant="danger" icon={<Zap className="h-5 w-5" />} onClick={() => act('p.count.clash')}>Clash!</Button>
            <Button size="lg" variant="secondary" icon={<Undo2 className="h-5 w-5" />} onClick={() => act('p.count.undo')}>Undo</Button>
          </div>
        )}
        <p className="mt-3 text-xs text-steel">Tap “Next number” each time someone says the next number. “Clash!” = two people spoke at once: costs a chance and restarts from 1. Reaching {g.goal} wins for the group; running out of chances wins for the Grinch — both happen automatically.</p>
      </Card>
      <Card className="grid gap-3 p-4 md:grid-cols-2">
        <Field label="Count to"><input type="number" className="input" defaultValue={g.goal} onBlur={(e) => act('p.game.config', { key: 'count', patch: { goal: e.target.value } })} /></Field>
        <Field label="Chances"><input type="number" className="input" defaultValue={g.maxChances} onBlur={(e) => act('p.game.config', { key: 'count', patch: { maxChances: e.target.value } })} /></Field>
      </Card>
      <Card className="p-4"><ResultControls k="count" /></Card>
    </>
  );
}

// ---------------------------------------------------------------- 3. Taboo
function Taboo() {
  const { view, act } = useAV();
  const g = view.state.party.games.taboo;
  const [text, setText] = useState<string | null>(null);
  const got = Object.values(g.results).filter((r) => r === 'got').length;
  const card = g.cards[g.index];
  return (
    <>
      <Card className="grid gap-3 p-4 md:grid-cols-2">
        <PlayerPick label="Describer (shown on the TV — phones down, nothing on their phone)" value={g.describerId} onChange={(id) => act('p.taboo.describer', { playerId: id || null }, { success: 'Describer set' })} />
        <TargetField k="taboo" value={g.target} label="Words the group needs to win" />
      </Card>
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div className="label">Card {Math.min(g.index + 1, g.cards.length)} of {g.cards.length}</div>
          <div className="text-sm"><b className="text-emerald-300">{got}</b> guessed · need {g.target}</div>
        </div>
        {card ? (
          <>
            <div className="mt-2 font-display text-3xl font-semibold">{card.word}</div>
            <div className="mt-1 flex flex-wrap gap-1.5">{card.forbidden.map((w) => <span key={w} className="rounded-full border border-crit/50 px-2.5 py-0.5 text-xs text-[#f0a0a8]">{w}</span>)}</div>
          </>
        ) : <div className="mt-2 text-steel">No more cards.</div>}
        {g.status === 'live' && card && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={<Check className="h-4 w-4" />} onClick={() => act('p.taboo.mark', { result: 'got' })}>Got it</Button>
            <Button variant="secondary" onClick={() => act('p.taboo.mark', { result: 'skip' })}>Skip</Button>
            <Button variant="danger" onClick={() => act('p.taboo.mark', { result: 'buzz' })}>Forbidden word</Button>
            <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} disabled={g.index === 0} onClick={() => act('p.taboo.undo')}>Undo</Button>
          </div>
        )}
        <p className="mt-3 text-xs text-steel">The describer can also tap Got it / Skip / Oops on their own phone.</p>
      </Card>
      <Card className="p-4"><ResultControls k="taboo" rule={`${got}/${g.target} words`} /></Card>
      <Card className="p-4">
        <SectionTitle kicker="Configure" title="Cards" right={text === null ? <Button size="sm" variant="secondary" onClick={() => setText(g.cards.map((c) => `${c.word}: ${c.forbidden.join(', ')}`).join('\n'))}>Edit</Button> : <AsyncButton size="sm" icon={<Save className="h-4 w-4" />} onRun={async () => { await act('p.game.config', { key: 'taboo', patch: { cards: text.split('\n').map((l) => { const [w, f = ''] = l.split(':'); return { word: w.trim(), forbidden: f.split(',') }; }) } }, { success: 'Cards saved' }); setText(null); }}>Save</AsyncButton>} />
        {text !== null ? <textarea className="input min-h-[240px] font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="Word: forbidden, words, here" /> : <p className="text-sm text-steel">{g.cards.length} cards. One per line when editing: <span className="font-mono">Word: forbidden, words</span></p>}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- 4. The Memory Test
function Memory() {
  const { view, act, backend } = useAV();
  const g = view.state.party.games.memory;
  const [busy, setBusy] = useState('');
  const upload = async (slot: 'imageA' | 'imageB', f: File) => {
    setBusy(slot);
    try {
      const id = await backend.putAsset(await fileToDataUrl(f, 1600, 0.82));
      await act('p.game.config', { key: 'memory', patch: { [slot]: id } }, { success: 'Picture uploaded' });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const live = g.status === 'live';
  return (
    <>
      <Card className="grid gap-4 p-4 md:grid-cols-2">
        {(['imageA', 'imageB'] as const).map((slot) => (
          <div key={slot}>
            <div className="label mb-1">{slot === 'imageA' ? 'Picture A — the original' : 'Picture B — with changes'}</div>
            {g[slot] ? <AssetImage id={g[slot]} className="h-40 w-full rounded-lg border border-line !object-contain bg-ink" /> : <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-line text-sm text-steel">No picture yet</div>}
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-steel hover:border-signal">
              <ImagePlus className="h-4 w-4" /> {busy === slot ? 'Uploading…' : 'Upload'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(slot, e.target.files[0])} />
            </label>
          </div>
        ))}
      </Card>
      <Card className="p-5">
        <div className="label mb-2">On the TV now: <span className="text-signal">{{ ready: 'waiting', show: 'picture A', hidden: 'nothing (hidden)', compare: 'picture B' }[g.phase]}</span></div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!live} icon={<Eye className="h-4 w-4" />} onClick={() => act('p.memory.phase', { phase: 'show' })}>1. Show picture A ({g.showSec}s)</Button>
          <Button disabled={!live} variant="secondary" icon={<EyeOff className="h-4 w-4" />} onClick={() => act('p.memory.phase', { phase: 'hidden' })}>2. Hide</Button>
          <Button disabled={!live} icon={<Eye className="h-4 w-4" />} onClick={() => act('p.memory.phase', { phase: 'compare' })}>3. Show picture B</Button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="text-sm">Changes the group found:</span>
          <Button size="sm" variant="secondary" icon={<Minus className="h-4 w-4" />} onClick={() => act('p.memory.found', { found: g.found - 1 })} />
          <span className="w-8 text-center font-display text-2xl font-semibold">{g.found}</span>
          <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => act('p.memory.found', { found: g.found + 1 })} />
          <span className="text-sm text-steel">of {g.totalChanges} · need {g.target}</span>
        </div>
        {g.answer && <p className="mt-3 rounded-lg border border-line px-3 py-2 text-sm text-steel">Answer key (only you): {g.answer}</p>}
      </Card>
      <Card className="p-4"><ResultControls k="memory" rule={`${g.found}/${g.target} found`} /></Card>
      <Card className="grid gap-3 p-4 md:grid-cols-2">
        <Field label="Seconds picture A is shown"><input type="number" className="input" defaultValue={g.showSec} onBlur={(e) => act('p.game.config', { key: 'memory', patch: { showSec: e.target.value } })} /></Field>
        <Field label="Number of changes in picture B"><input type="number" className="input" defaultValue={g.totalChanges} onBlur={(e) => act('p.game.config', { key: 'memory', patch: { totalChanges: e.target.value } })} /></Field>
        <TargetField k="memory" value={g.target} label="Changes the group needs to find" />
        <Field label="Answer key (what changed — only you see this)"><textarea className="input min-h-[60px] text-sm" defaultValue={g.answer} onBlur={(e) => e.target.value !== g.answer && act('p.game.config', { key: 'memory', patch: { answer: e.target.value } })} /></Field>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- 5. Face Down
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
        <div className="label">Running total</div>
        <div className={cx('font-display text-6xl font-semibold tabular-nums', total > g.threshold ? 'text-crit' : 'text-paper')}>{total}</div>
        <div className="text-xs text-steel">Over {g.threshold}: the Grinch wins · {aceLabel(g.aceMode, g.aceCustom)}</div>
        {g.status === 'live' && (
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
                const v = cardValue(r, g);
                return (
                  <button key={r} onClick={() => act('p.fd.card', { rank: r, by: by || undefined })} className="flex h-16 flex-col items-center justify-center rounded-lg bg-cream text-pine shadow active:scale-95">
                    <span className="font-display text-lg font-bold">{r}</span>
                    <span className={cx('text-[10px] font-bold', v > 0 ? 'text-[#2f6b4a]' : v < 0 ? 'text-berry' : 'text-pine/50')}>{v > 0 ? `+${v}` : v}</span>
                  </button>
                );
              })}
            </div>
            <Button className="mt-3" variant="secondary" icon={<Undo2 className="h-4 w-4" />} disabled={!g.cards.length} onClick={() => act('p.fd.undo')}>Undo last card</Button>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-1.5">{g.cards.map((c) => <span key={c.id} className="rounded border border-line px-2 py-1 text-xs">{c.rank}{c.by ? ` · ${s.players.find((p) => p.id === c.by)?.name}` : ''}</span>)}</div>
      </Card>
      <Card className="p-4"><ResultControls k="facedown" rule={`total ${total}`} /></Card>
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
    </>
  );
}

