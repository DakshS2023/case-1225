/**
 * CASE 1225 v3 — "The Grinch" party engine.
 *
 * Five games (Christmas Chaos, Face Down, The Christmas Heist, The Christmas Auction,
 * The Final Mission), three teams, TWO separate scoring systems:
 *   - team points (leaderboard): awarded to a team, credited to its members at that moment
 *   - auction credits (spendable, per player): never touch the leaderboard
 * plus the Grinch's secret missions/powers, the final vote and the reveal.
 *
 * Security boundary: partyPlayerView / partyDisplayView are allow-lists. The Grinch's identity,
 * missions, powers and score appear ONLY in the Grinch's own view and the admin view, and to
 * everyone after the host triggers the reveal. Envelope contents go only to the winner.
 */
import { announce, audit, cue, defineAction, freezeTimer, me, nameOf, pauseHooks, player, requireAdmin, send, thawTimer, type Ctx } from './actions.ts';
import { cardValue } from './facedown.ts';
import type { CaseState, FacedownPartyGame, FinalStageKey, HeistGame, PartyKey, Team, TimerBox } from './types.ts';
import { CARD_RANKS, ENVELOPE_KINDS, PARTY_KEYS } from './types.ts';
import { answerMatches, fail, num, shuffle, str, uid } from './util.ts';

export const PARTY_INFO: Record<PartyKey, { number: number; title: string; type: string; team: boolean; power: string }> = {
  chaos: { number: 1, title: 'Operation: Christmas Chaos', type: 'Team challenges', team: true, power: 'Christmas Mix-Up' },
  facedown: { number: 2, title: 'Face Down', type: 'Whole-group card game', team: false, power: 'Double Trouble' },
  heist: { number: 3, title: 'The Christmas Heist', type: 'Team escape room', team: true, power: 'False Trail' },
  auction: { number: 4, title: 'The Christmas Auction', type: 'Individual bidding', team: false, power: "Santa's Secret" },
  final: { number: 5, title: 'The Final Mission', type: 'Whole-group finale', team: false, power: 'Last Christmas' },
};

const GRACE_MS = 3000;
const FINAL_ORDER: FinalStageKey[] = ['memory', 'logic', 'code'];

// ------------------------------------------------------------------ helpers
const moleId = (s: CaseState) => s.story.murdererId;
export const teamOf = (s: CaseState, pid: string): Team | undefined => s.party.teams.find((t) => t.members.includes(pid));

export function teamStandings(s: CaseState) {
  const rows = s.party.teams.map((t) => ({ teamId: t.id, name: t.name, color: t.color, points: s.party.teamPoints.filter((a) => a.teamId === t.id).reduce((n, a) => n + a.points, 0), rank: 0 }));
  rows.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].points === r.points ? rows[i - 1].rank : i + 1));
  return rows;
}
export const playerPoints = (s: CaseState, pid: string) => s.party.teamPoints.filter((a) => a.members.includes(pid)).reduce((n, a) => n + a.points, 0);
export function creditSummary(s: CaseState, pid: string) {
  const log = s.party.creditLog.filter((c) => c.playerId === pid);
  const earned = log.filter((c) => c.amount > 0).reduce((n, c) => n + c.amount, 0);
  const spent = -log.filter((c) => c.amount < 0).reduce((n, c) => n + c.amount, 0);
  return { balance: s.party.credits.starting + earned - spent, starting: s.party.credits.starting, earned, spent, log };
}
export function moleScore(s: CaseState) {
  const m = s.party.mole;
  return PARTY_KEYS.filter((k) => m.missions[k].status === 'success').length * m.pointsPerMission + m.adjustment;
}
export function fdTotal(g: FacedownPartyGame) {
  return g.cards.reduce((t, c) => t + cardValue(c.rank, g) * (c.doubled ? 2 : 1), g.startingTotal);
}

/** Team points — idempotent by ref. Members are snapshotted so rotating teams later is fair. */
function award(s: CaseState, now: number, a: { teamId: string; points: number; reason: string; game: PartyKey | null; ref?: string }) {
  if (a.ref) s.party.teamPoints = s.party.teamPoints.filter((x) => x.ref !== a.ref);
  if (!a.points) return;
  const team = s.party.teams.find((t) => t.id === a.teamId) ?? fail('Unknown team.');
  s.party.teamPoints.push({ id: uid('tp'), at: now, members: [...team.members], ...a });
}
function credit(s: CaseState, now: number, c: { playerId: string; amount: number; reason: string; ref?: string }) {
  if (c.ref) s.party.creditLog = s.party.creditLog.filter((x) => x.ref !== c.ref);
  if (!c.amount) return;
  s.party.creditLog.push({ id: uid('cr'), at: now, ...c });
}
function dropRefs(s: CaseState, prefix: string) {
  s.party.teamPoints = s.party.teamPoints.filter((x) => !x.ref?.startsWith(prefix));
  s.party.creditLog = s.party.creditLog.filter((x) => !x.ref?.startsWith(prefix));
}

const keyFrom = (p: Record<string, unknown>): PartyKey => (PARTY_KEYS.includes(p.key as PartyKey) ? (p.key as PartyKey) : fail('Unknown game.'));
function liveGame<K extends PartyKey>(c: Ctx, k: K) {
  const g = c.s.party.games[k];
  if (c.s.event.status === 'paused') fail('A short pause — try again in a moment.');
  if (g.status !== 'live') fail(`${PARTY_INFO[k].title} is not running right now.`);
  if (g.endsAt && c.now > g.endsAt + GRACE_MS) fail('Time is up.');
  return g;
}
function setTimer(t: TimerBox, now: number, seconds: number, paused: boolean) {
  t.endsAt = seconds > 0 && !paused ? now + seconds * 1000 : null;
  t.pausedRemainingMs = seconds > 0 && paused ? seconds * 1000 : null;
}

// Freeze/thaw every running party timer with the global pause.
pauseHooks.push((s, now, paused) => {
  if (!s.party) return;
  const f = paused ? freezeTimer : thawTimer;
  for (const k of PARTY_KEYS) if (s.party.games[k].status === 'live') f(s.party.games[k], now);
  s.party.games.chaos.challenges.forEach((ch) => ch.status === 'live' && f(ch, now));
  s.party.games.auction.envelopes.forEach((e) => e.status === 'open' && f(e, now));
});

function heistPlacings(g: HeistGame) {
  const done = Object.entries(g.progress).filter(([, p]) => p.finishedAt).sort((a, b) => a[1].finishedAt! - b[1].finishedAt!);
  for (const id of Object.keys(g.placings)) g.placings[id] = null;
  done.forEach(([id], i) => (g.placings[id] = Math.min(3, i + 1)));
}

function resetGame(s: CaseState, k: PartyKey) {
  const g: any = s.party.games[k];
  Object.assign(g, { status: 'upcoming', startedAt: null, endsAt: null, pausedRemainingMs: null, awarded: false });
  for (const id of Object.keys(g.placings)) g.placings[id] = null;
  if (k === 'chaos') g.challenges.forEach((ch: any) => Object.assign(ch, { status: 'ready', endsAt: null, pausedRemainingMs: null, results: {} })), (g.current = null);
  if (k === 'facedown') Object.assign(g, { cards: [], doubleNext: false, outcome: null });
  if (k === 'heist') g.progress = {};
  if (k === 'auction') g.envelopes.forEach((e: any) => Object.assign(e, { status: 'sealed', bids: {}, winnerId: null, price: 0, shared: false, boost: 0, endsAt: null, pausedRemainingMs: null }));
  if (k === 'final') Object.assign(g, { outcome: null, interruption: null, stages: { memory: { done: false, submissions: [] }, logic: { done: false, submissions: [] }, code: { done: false, submissions: [] } } });
  dropRefs(s, `${k}:`);
  if (k === 'auction') dropRefs(s, 'auction:');
}

// ------------------------------------------------------------------ teams
defineAction('p.teams.save', (c) => {
  requireAdmin(c);
  const list: any[] = Array.isArray(c.p.teams) ? c.p.teams : fail('Teams required.');
  const seen = new Set<string>();
  c.s.party.teams = list.map((t) => ({
    id: str(t, 'id', 40) || uid('team'),
    name: str(t, 'name', 40) || 'Team',
    color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#DDBF7E',
    members: (Array.isArray(t.members) ? t.members : []).map(String).filter((id: string) => {
      player(c.s, id);
      if (seen.has(id)) fail(`${nameOf(c.s, id)} is in two teams.`);
      seen.add(id);
      return true;
    }),
  }));
  for (const k of ['chaos', 'heist'] as const) for (const t of c.s.party.teams) if (!(t.id in c.s.party.games[k].placings)) c.s.party.games[k].placings[t.id] = null;
  audit(c, 'Teams saved', c.s.party.teams.map((t) => `${t.name}: ${t.members.map((m) => nameOf(c.s, m)).join(', ')}`).join(' · '));
});
defineAction('p.teams.shuffle', (c) => {
  requireAdmin(c);
  const order = shuffle(c.s.players.map((p) => p.id));
  const n = c.s.party.teams.length || 1;
  c.s.party.teams.forEach((t, i) => (t.members = order.filter((_, j) => j % n === i)));
  send(c.s, c.now, { kind: 'system', to: null, subject: 'New teams!', body: 'The teams have been shuffled. Check Home to see your new team.' });
  audit(c, 'Teams shuffled');
});

// ------------------------------------------------------------------ generic game control
defineAction('p.game.start', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g = c.s.party.games[k];
  if (g.status === 'live') fail('Already running.');
  if (g.status === 'done') resetGame(c.s, k);
  g.status = 'live';
  g.startedAt = c.now;
  g.awarded = false;
  setTimer(g, c.now, k === 'chaos' || k === 'auction' ? 0 : g.timerSec, c.s.event.status === 'paused');
  if (k === 'heist') for (const t of c.s.party.teams) c.s.party.games.heist.progress[t.id] = { stage: 0, hints: {}, pending: null, finishedAt: null };
  c.s.party.current = k;
  const info = PARTY_INFO[k];
  announce(c.s, c.now, info.title.toUpperCase(), g.instructions.split('\n')[0].slice(0, 160), 'alert', 'alert');
  send(c.s, c.now, { kind: 'system', to: null, subject: `${info.title} has started`, body: 'Open “Game” for instructions.' });
  audit(c, 'Game started', info.title);
});
defineAction('p.game.end', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g = c.s.party.games[k];
  g.status = 'done';
  g.endsAt = null;
  g.pausedRemainingMs = null;
  if (k === 'final') c.s.party.games.final.interruption = null;
  c.s.display.scene = 'auto';
  audit(c, 'Game ended', PARTY_INFO[k].title);
});
defineAction('p.game.reset', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  resetGame(c.s, k);
  audit(c, 'Game reset', `${PARTY_INFO[k].title} — results, points and credits from it removed`);
});
defineAction('p.game.timer', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g = c.s.party.games[k];
  const secs = num(c.p, 'seconds', 60);
  if (c.p.mode === 'add') {
    if (g.endsAt) g.endsAt += secs * 1000;
    else if (g.pausedRemainingMs !== null) g.pausedRemainingMs += secs * 1000;
    else setTimer(g, c.now, Math.max(0, secs), c.s.event.status === 'paused');
  } else setTimer(g, c.now, Math.max(0, secs), c.s.event.status === 'paused');
  audit(c, 'Game timer', `${PARTY_INFO[k].title} ${c.p.mode === 'add' ? '+' : ''}${secs}s`);
});
defineAction('p.current', (c) => {
  requireAdmin(c);
  c.s.party.current = c.p.key ? keyFrom(c.p) : null;
});
defineAction('p.game.config', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g: any = c.s.party.games[k];
  const x = c.p.patch ?? {};
  if (typeof x.instructions === 'string') g.instructions = x.instructions.slice(0, 4000);
  if (x.timerSec !== undefined) g.timerSec = Math.max(0, Math.trunc(Number(x.timerSec) || 0));
  if (k === 'chaos' && Array.isArray(x.challenges)) {
    g.challenges = x.challenges.map((ch: any) => {
      const old = g.challenges.find((o: any) => o.id === ch.id);
      return { id: ch.id || uid('ch'), name: str(ch, 'name', 60) || 'Challenge', instructions: str(ch, 'instructions', 2000), timerSec: Math.max(0, num(ch, 'timerSec', 300)), status: old?.status ?? 'ready', endsAt: old?.endsAt ?? null, pausedRemainingMs: old?.pausedRemainingMs ?? null, results: old?.results ?? {} };
    });
  }
  if (k === 'facedown') {
    if (['unset', 'one', 'eleven', 'neutral', 'custom'].includes(x.aceMode)) g.aceMode = x.aceMode;
    for (const f of ['aceCustom', 'threshold', 'startingTotal']) if (x[f] !== undefined) g[f] = Math.trunc(Number(x[f]) || 0);
  }
  if (k === 'heist') {
    if (x.hintCost !== undefined) g.hintCost = Math.max(0, Math.trunc(Number(x.hintCost) || 0));
    if (Array.isArray(x.stages))
      g.stages = x.stages.map((st: any) => ({ id: st.id || uid('hs'), title: str(st, 'title', 80) || 'Stage', instructions: str(st, 'instructions', 3000), answer: str(st, 'answer', 200), hints: (Array.isArray(st.hints) ? st.hints : []).map((h: unknown) => String(h).slice(0, 500)).filter(Boolean) }));
  }
  if (k === 'auction') {
    if (['earliest', 'random'].includes(x.tieBreak)) g.tieBreak = x.tieBreak;
    if (x.santaBoost !== undefined) g.santaBoost = Math.max(0, Math.trunc(Number(x.santaBoost) || 0));
  }
  if (k === 'final') {
    if (Array.isArray(x.memory)) g.memory = x.memory.map((q: any) => ({ id: q.id || uid('mq'), question: str(q, 'question', 400), answer: str(q, 'answer', 200) })).filter((q: any) => q.question);
    if (x.logic) g.logic = { text: str(x.logic, 'text', 3000), answer: str(x.logic, 'answer', 200) };
    if (x.code) g.code = { text: str(x.code, 'text', 1000), answer: str(x.code, 'answer', 60) };
    if (typeof x.interruptionText === 'string') g.interruptionText = x.interruptionText.slice(0, 400);
  }
  audit(c, 'Game configured', PARTY_INFO[k].title);
});

// Placings (team games) and awarding points/credits
defineAction('p.placings', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  if (!PARTY_INFO[k].team) fail('Only team games have placings.');
  const pl = c.p.placings ?? {};
  for (const t of c.s.party.teams) {
    const v = pl[t.id];
    c.s.party.games[k].placings[t.id] = v === null || v === undefined || v === '' ? null : Math.max(1, Math.min(3, Math.trunc(Number(v))));
  }
  audit(c, 'Placings set', PARTY_INFO[k].title);
});
defineAction('p.award', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  if (!PARTY_INFO[k].team) fail('Use the game’s own result for whole-group games.');
  const s = c.s;
  const g = s.party.games[k];
  const sc = s.party.scoring;
  const cr = s.party.credits;
  for (const t of s.party.teams) {
    const place = g.placings[t.id];
    const pts = place === 1 ? sc.first : place === 2 ? sc.second : place === 3 ? sc.third : 0;
    award(s, c.now, { teamId: t.id, points: pts, reason: `${PARTY_INFO[k].title}: ${place ? ['1st', '2nd', '3rd'][place - 1] : 'no placing'}`, game: k, ref: `${k}:place:${t.id}` });
    const credits = place === 1 ? cr.first : place === 2 ? cr.second : place === 3 ? cr.third : 0;
    for (const m of t.members) credit(s, c.now, { playerId: m, amount: credits, reason: `${PARTY_INFO[k].title}: team placing`, ref: `${k}:credit:${m}` });
    if (k === 'chaos') {
      const all = s.party.games.chaos.challenges.length > 0 && s.party.games.chaos.challenges.every((ch) => ch.results[t.id]?.completed);
      award(s, c.now, { teamId: t.id, points: all ? sc.allChallengesBonus : 0, reason: 'Completed every mini-challenge', game: k, ref: `${k}:all:${t.id}` });
    }
    if (k === 'heist') {
      const p = s.party.games.heist.progress[t.id];
      const used = p ? Object.values(p.hints).reduce((n, x) => n + x, 0) : 0;
      award(s, c.now, { teamId: t.id, points: -used * s.party.games.heist.hintCost, reason: `Heist hints used: ${used}`, game: k, ref: `${k}:hints:${t.id}` });
    }
  }
  g.awarded = true;
  c.s.display.scene = 'leaderboard';
  cue(s, 'reveal');
  audit(c, 'Points awarded', PARTY_INFO[k].title);
});

// ------------------------------------------------------------------ 1. Christmas Chaos
defineAction('p.chaos.challenge', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.chaos;
  const ch = g.challenges.find((x) => x.id === c.p.id) ?? fail('Unknown challenge.');
  if (c.p.op === 'start') {
    if (g.status !== 'live') fail('Start Christmas Chaos first.');
    ch.status = 'live';
    setTimer(ch, c.now, ch.timerSec, c.s.event.status === 'paused');
    g.current = ch.id;
    announce(c.s, c.now, ch.name.toUpperCase(), ch.instructions.slice(0, 200), 'alert', 'alert');
  } else if (c.p.op === 'end') {
    ch.status = 'done';
    ch.endsAt = null;
    ch.pausedRemainingMs = null;
    cue(c.s, 'chime');
  } else if (c.p.op === 'reset') {
    Object.assign(ch, { status: 'ready', endsAt: null, pausedRemainingMs: null, results: {} });
  }
  audit(c, `Challenge ${c.p.op}`, ch.name);
});
defineAction('p.chaos.result', (c) => {
  requireAdmin(c);
  const ch = c.s.party.games.chaos.challenges.find((x) => x.id === c.p.id) ?? fail('Unknown challenge.');
  const tid = str(c.p, 'teamId');
  if (!c.s.party.teams.some((t) => t.id === tid)) fail('Unknown team.');
  const r = (ch.results[tid] ??= { place: null, completed: false });
  if (c.p.place !== undefined) r.place = c.p.place === null ? null : Math.max(1, Math.min(3, Math.trunc(Number(c.p.place))));
  if (c.p.completed !== undefined) r.completed = !!c.p.completed;
});
defineAction('p.chaos.suggest', (c) => {
  requireAdmin(c);
  // Suggest overall placings from challenge results: 1st=3, 2nd=2, 3rd=1.
  const g = c.s.party.games.chaos;
  const score = (tid: string) => g.challenges.reduce((n, ch) => n + ({ 1: 3, 2: 2, 3: 1 }[ch.results[tid]?.place ?? 0] ?? 0), 0);
  const ranked = [...c.s.party.teams].sort((a, b) => score(b.id) - score(a.id));
  ranked.forEach((t, i) => (g.placings[t.id] = i > 0 && score(ranked[i - 1].id) === score(t.id) ? g.placings[ranked[i - 1].id] : i + 1));
});

// ------------------------------------------------------------------ 2. Face Down
defineAction('p.fd.card', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.facedown;
  if (g.status !== 'live') fail('Start Face Down first.');
  if (g.outcome) fail('Already resolved. Reset to play again.');
  const rank = String(c.p.rank).toUpperCase() as any;
  if (!CARD_RANKS.includes(rank)) fail('Invalid card.');
  const doubled = g.doubleNext;
  g.doubleNext = false;
  g.cards.push({ id: uid('card'), rank, doubled, by: c.p.by ? player(c.s, c.p.by).id : null, at: c.now });
  cue(c.s, doubled ? 'alert' : null);
  audit(c, 'Face Down card', `${rank}${doubled ? ' (doubled)' : ''}`);
});
defineAction('p.fd.undo', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.facedown;
  if (g.outcome) fail('Already resolved.');
  const card = g.cards.pop();
  if (card?.doubled) g.doubleNext = true;
});
defineAction('p.fd.resolve', (c) => {
  requireAdmin(c);
  const s = c.s;
  const g = s.party.games.facedown;
  if (!g.cards.length) fail('No cards recorded.');
  const total = fdTotal(g);
  g.outcome = total > g.threshold ? 'mole' : 'investigators';
  const win = g.outcome === 'investigators';
  for (const t of s.party.teams) award(s, c.now, { teamId: t.id, points: win ? s.party.scoring.facedownWin : 0, reason: 'Face Down: investigators win', game: 'facedown', ref: `facedown:win:${t.id}` });
  for (const p of s.players) credit(s, c.now, { playerId: p.id, amount: win ? s.party.credits.facedownWin : 0, reason: 'Face Down win', ref: `facedown:credit:${p.id}` });
  g.status = 'done';
  announce(s, c.now, win ? 'THE INVESTIGATORS WIN.' : 'THE GRINCH WINS.', `Final total ${total}.${win ? ` +${s.party.scoring.facedownWin} to every team.` : ''}`, win ? 'festive' : 'critical', 'reveal');
  audit(c, 'Face Down resolved', `${total} → ${g.outcome}`);
  return { total, outcome: g.outcome };
});

// ------------------------------------------------------------------ 3. The Christmas Heist
function heistTeam(c: Ctx) {
  const m = me(c);
  const t = teamOf(c.s, m.id) ?? fail('You are not in a team.');
  const g = liveGame(c, 'heist');
  const p = (g.progress[t.id] ??= { stage: 0, hints: {}, pending: null, finishedAt: null });
  if (p.finishedAt) fail('Your team has already cracked the heist!');
  return { m, t, g, p };
}
function advanceHeist(c: Ctx, teamId: string) {
  const g = c.s.party.games.heist;
  const p = g.progress[teamId];
  p.stage++;
  p.pending = null;
  const team = c.s.party.teams.find((t) => t.id === teamId)!;
  if (p.stage >= g.stages.length) {
    p.finishedAt = c.now;
    heistPlacings(g);
    announce(c.s, c.now, `${team.name.toUpperCase()} HAS CRACKED THE HEIST!`, `Finished in place ${g.placings[teamId]}.`, 'festive', 'reveal');
  } else for (const m of team.members) send(c.s, c.now, { kind: 'system', to: m, subject: `Stage ${p.stage} complete`, body: `Open envelope ${p.stage + 1}: ${g.stages[p.stage].title}.` });
}
defineAction('p.heist.answer', (c) => {
  const { m, t, g, p } = heistTeam(c);
  const st = g.stages[p.stage] ?? fail('No stage to answer.');
  const answer = str(c.p, 'answer', 200).trim();
  if (!answer) fail('Type your answer.');
  if (st.answer) {
    if (!answerMatches(answer, st.answer)) return { correct: false };
    advanceHeist(c, t.id);
    return { correct: true };
  }
  p.pending = { stage: p.stage, answer, by: m.id, at: c.now };
  return { pending: true };
});
defineAction('p.heist.hint', (c) => {
  const { t, g, p } = heistTeam(c);
  const st = g.stages[p.stage] ?? fail('No stage.');
  const used = p.hints[p.stage] ?? 0;
  if (st.hints.length && used >= st.hints.length) fail('No more hints for this stage.');
  p.hints[p.stage] = used + 1;
  audit(c, 'Heist hint requested', `${t.name}, stage ${p.stage + 1}`);
  return { hint: st.hints[used] ?? null };
});
defineAction('p.heist.verify', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.heist;
  const tid = str(c.p, 'teamId');
  const p = g.progress[tid] ?? fail('No progress for that team.');
  if (!p.pending) fail('Nothing to verify.');
  if (c.p.approve) advanceHeist(c, tid);
  else {
    const team = c.s.party.teams.find((x) => x.id === tid)!;
    for (const m of team.members) send(c.s, c.now, { kind: 'system', to: m, subject: 'Not quite', body: `“${p.pending.answer}” wasn’t right. Keep going!` });
    p.pending = null;
  }
  audit(c, c.p.approve ? 'Heist answer approved' : 'Heist answer rejected', tid);
});
defineAction('p.heist.set', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.heist;
  const tid = str(c.p, 'teamId');
  if (!c.s.party.teams.some((t) => t.id === tid)) fail('Unknown team.');
  const p = (g.progress[tid] ??= { stage: 0, hints: {}, pending: null, finishedAt: null });
  p.stage = Math.max(0, Math.min(g.stages.length, Math.trunc(num(c.p, 'stage'))));
  p.pending = null;
  p.finishedAt = p.stage >= g.stages.length ? p.finishedAt ?? c.now : null;
  heistPlacings(g);
  audit(c, 'Heist progress override', `${tid} → ${p.stage}`);
});

// ------------------------------------------------------------------ 4. The Christmas Auction
defineAction('p.env.save', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.auction;
  const x = c.p.envelope ?? {};
  const old = g.envelopes.find((e) => e.id === x.id);
  const base = {
    label: str(x, 'label', 60) || 'Envelope',
    description: str(x, 'description', 600),
    contents: str(x, 'contents', 3000),
    kind: ENVELOPE_KINDS.includes(x.kind) ? x.kind : 'incident',
    startingBid: Math.max(0, Math.trunc(num(x, 'startingBid', 10))),
    minIncrement: Math.max(1, Math.trunc(num(x, 'minIncrement', 5))),
  };
  if (old) Object.assign(old, base);
  else g.envelopes.push({ id: uid('env'), ...base, boost: 0, status: 'sealed', bids: {}, winnerId: null, price: 0, shared: false, endsAt: null, pausedRemainingMs: null });
  audit(c, old ? 'Envelope edited' : 'Envelope created', base.label);
});
defineAction('p.env.delete', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.auction;
  const e = g.envelopes.find((x) => x.id === c.p.id) ?? fail('Unknown envelope.');
  if (e.status === 'open' || e.status === 'sold') fail('Reset this envelope before deleting it.');
  g.envelopes = g.envelopes.filter((x) => x.id !== e.id);
  audit(c, 'Envelope deleted', e.label);
});
defineAction('p.env.open', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.auction;
  if (g.status !== 'live') fail('Start the auction first.');
  if (g.envelopes.some((e) => e.status === 'open')) fail('Close the current envelope first.');
  const e = g.envelopes.find((x) => x.id === c.p.id) ?? fail('Unknown envelope.');
  if (e.status === 'sold') fail('Already sold.');
  e.status = 'open';
  e.bids = {};
  setTimer(e, c.now, g.timerSec, c.s.event.status === 'paused');
  announce(c.s, c.now, `NOW BIDDING: ${e.label.toUpperCase()}`, e.description, 'alert', 'alert');
  audit(c, 'Envelope opened for bids', e.label);
});
defineAction('p.bid', (c) => {
  const m = me(c);
  const g = liveGame(c, 'auction');
  const e = g.envelopes.find((x) => x.id === c.p.envelopeId && x.status === 'open') ?? fail('That envelope is not open for bids.');
  if (e.endsAt && c.now > e.endsAt + GRACE_MS) fail('Bidding has closed for this envelope.');
  const amount = Math.trunc(num(c.p, 'amount', -1));
  const min = e.startingBid + e.boost;
  if (amount < min) fail(`The minimum bid is ${min}.`);
  if ((amount - e.startingBid) % e.minIncrement !== 0) fail(`Bids go up in steps of ${e.minIncrement} from ${e.startingBid}.`);
  const bal = creditSummary(c.s, m.id).balance;
  if (amount > bal) fail(`You only have ${bal} credits.`);
  e.bids[m.id] = { amount, at: c.now };
  return { ok: true };
});
defineAction('p.env.close', (c) => {
  requireAdmin(c);
  const s = c.s;
  const g = s.party.games.auction;
  const e = g.envelopes.find((x) => x.id === c.p.id && x.status === 'open') ?? fail('That envelope is not open.');
  e.endsAt = null;
  e.pausedRemainingMs = null;
  // Highest bid that the bidder can still afford; ties by earliest bid or at random.
  const bids = Object.entries(e.bids)
    .filter(([pid, b]) => b.amount <= creditSummary(s, pid).balance)
    .map(([pid, b]) => ({ pid, ...b, r: Math.random() }))
    .sort((a, b) => b.amount - a.amount || (g.tieBreak === 'earliest' ? a.at - b.at : a.r - b.r));
  const win = bids[0];
  if (!win) {
    e.status = 'unsold';
    announce(s, c.now, 'NO SALE.', `${e.label} goes back in the box.`, 'info', 'chime');
    audit(c, 'Envelope unsold', e.label);
    return { winner: null };
  }
  e.status = 'sold';
  e.winnerId = win.pid;
  e.price = win.amount;
  credit(s, c.now, { playerId: win.pid, amount: -win.amount, reason: `Won ${e.label}`, ref: `auction:${e.id}` });
  send(s, c.now, { kind: 'private', to: win.pid, from: 'The Christmas Auction', subject: `Inside ${e.label}`, body: `${e.contents}\n\nOnly you can see this. Share it if you want to — it’s your call.`, classification: 'SECRET' });
  announce(s, c.now, `SOLD TO ${nameOf(s, win.pid).toUpperCase()}`, `${e.label} for ${win.amount} credits.`, 'festive', 'reveal');
  audit(c, 'Envelope sold', `${e.label} → ${nameOf(s, win.pid)} @ ${win.amount}`);
  return { winner: win.pid, amount: win.amount };
});
defineAction('p.env.reset', (c) => {
  requireAdmin(c);
  const e = c.s.party.games.auction.envelopes.find((x) => x.id === c.p.id) ?? fail('Unknown envelope.');
  Object.assign(e, { status: 'sealed', bids: {}, winnerId: null, price: 0, shared: false, endsAt: null, pausedRemainingMs: null });
  dropRefs(c.s, `auction:${e.id}`);
  audit(c, 'Envelope reset', e.label);
});
defineAction('p.env.share', (c) => {
  const m = me(c);
  const e = c.s.party.games.auction.envelopes.find((x) => x.id === c.p.envelopeId) ?? fail('Unknown envelope.');
  if (e.winnerId !== m.id) fail('Only the winner can share an envelope.');
  if (e.shared) fail('Already shared.');
  e.shared = true;
  send(c.s, c.now, { kind: 'announcement', to: null, from: m.name, subject: `${m.name} shares ${e.label}`, body: e.contents });
});

// ------------------------------------------------------------------ 5. The Final Mission
function finishFinal(c: Ctx, outcome: 'complete' | 'failed') {
  const s = c.s;
  const g = s.party.games.final;
  g.outcome = outcome;
  g.status = 'done';
  g.endsAt = null;
  g.pausedRemainingMs = null;
  g.interruption = null;
  const win = outcome === 'complete';
  for (const t of s.party.teams) award(s, c.now, { teamId: t.id, points: win ? s.party.scoring.finalWin : 0, reason: 'Final Mission complete', game: 'final', ref: `final:win:${t.id}` });
  for (const p of s.players) credit(s, c.now, { playerId: p.id, amount: win ? s.party.credits.finalWin : 0, reason: 'Final Mission complete', ref: `final:credit:${p.id}` });
  announce(s, c.now, win ? 'MISSION COMPLETE.' : 'MISSION FAILED.', win ? `+${s.party.scoring.finalWin} to every team.` : 'The Grinch has bought themselves time.', win ? 'festive' : 'critical', 'reveal');
}
defineAction('p.final.answer', (c) => {
  const m = me(c);
  const g = liveGame(c, 'final');
  const stage = c.p.stage as FinalStageKey;
  if (!FINAL_ORDER.includes(stage)) fail('Unknown stage.');
  const idx = FINAL_ORDER.indexOf(stage);
  if (g.stages[stage].done) fail('That stage is already done.');
  if (idx > 0 && !g.stages[FINAL_ORDER[idx - 1]].done) fail('Finish the previous stage first.');
  let correct: boolean | null = null;
  let text = '';
  if (stage === 'memory') {
    const a = c.p.answers ?? {};
    text = g.memory.map((q) => `${q.question}: ${String(a[q.id] ?? '').slice(0, 100)}`).join(' | ');
    if (g.memory.length && g.memory.every((q) => q.answer)) correct = g.memory.every((q) => answerMatches(String(a[q.id] ?? ''), q.answer));
  } else {
    text = str(c.p, 'answer', 200);
    const want = g[stage].answer;
    if (want) correct = answerMatches(text, want);
  }
  g.stages[stage].submissions.push({ by: m.id, answer: text, at: c.now });
  if (g.stages[stage].submissions.length > 60) g.stages[stage].submissions.shift();
  if (correct) {
    g.stages[stage].done = true;
    cue(c.s, 'chime');
    if (FINAL_ORDER.every((k) => g.stages[k].done)) finishFinal(c, 'complete');
  }
  return { correct, pending: correct === null };
});
defineAction('p.final.stage', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.final;
  const stage = c.p.stage as FinalStageKey;
  if (!FINAL_ORDER.includes(stage)) fail('Unknown stage.');
  g.stages[stage].done = c.p.done !== false;
  audit(c, 'Final Mission stage', `${stage} → ${g.stages[stage].done ? 'done' : 'not done'}`);
});
defineAction('p.final.outcome', (c) => {
  requireAdmin(c);
  const o = c.p.outcome === 'complete' ? 'complete' : c.p.outcome === 'failed' ? 'failed' : fail('Choose complete or failed.');
  finishFinal(c, o);
  audit(c, 'Final Mission result', o);
});
defineAction('p.final.clear', (c) => {
  requireAdmin(c);
  c.s.party.games.final.interruption = null;
});

// ------------------------------------------------------------------ points & credits (manual)
defineAction('p.points.adjust', (c) => {
  requireAdmin(c);
  const points = Math.trunc(num(c.p, 'points'));
  if (!points) fail('Points must be non-zero.');
  award(c.s, c.now, { teamId: str(c.p, 'teamId'), points, reason: str(c.p, 'reason', 120) || 'Host adjustment', game: PARTY_KEYS.includes(c.p.game) ? c.p.game : null });
  audit(c, 'Team points adjusted', `${str(c.p, 'teamId')} ${points > 0 ? '+' : ''}${points}`);
});
defineAction('p.points.remove', (c) => {
  requireAdmin(c);
  c.s.party.teamPoints = c.s.party.teamPoints.filter((a) => a.id !== c.p.id);
  audit(c, 'Team points entry removed');
});
defineAction('p.credits.adjust', (c) => {
  requireAdmin(c);
  const pid = player(c.s, str(c.p, 'playerId')).id;
  const amount = Math.trunc(num(c.p, 'amount'));
  if (!amount) fail('Amount must be non-zero.');
  credit(c.s, c.now, { playerId: pid, amount, reason: str(c.p, 'reason', 120) || 'Host bonus' });
  if (c.p.notify !== false) send(c.s, c.now, { kind: 'private', to: pid, subject: amount > 0 ? `+${amount} auction credits` : `${amount} auction credits`, body: str(c.p, 'reason', 120) || 'From the host.' });
  audit(c, 'Credits adjusted', `${nameOf(c.s, pid)} ${amount > 0 ? '+' : ''}${amount}`);
});
defineAction('p.scoring.config', (c) => {
  requireAdmin(c);
  for (const [box, keys] of [
    ['scoring', ['first', 'second', 'third', 'allChallengesBonus', 'facedownWin', 'finalWin']],
    ['credits', ['starting', 'first', 'second', 'third', 'facedownWin', 'finalWin']],
  ] as const) {
    const x = c.p[box] ?? {};
    for (const k of keys) if (x[k] !== undefined) (c.s.party as any)[box][k] = Math.trunc(Number(x[k]) || 0);
  }
  audit(c, 'Scoring rules edited');
});

// ------------------------------------------------------------------ the Grinch
function toMole(c: Ctx, subject: string, body: string) {
  send(c.s, c.now, { kind: 'private', to: moleId(c.s), from: 'UNKNOWN SENDER', subject, body, classification: 'TOP SECRET' });
}
defineAction('p.mole.config', (c) => {
  requireAdmin(c);
  const m = c.s.party.mole;
  for (const k of PARTY_KEYS) {
    const mi = c.p.missions?.[k];
    if (typeof mi === 'string') m.missions[k].text = mi.slice(0, 1000);
    const pw = c.p.powers?.[k];
    if (pw) {
      if (typeof pw.name === 'string') m.powers[k].name = pw.name.slice(0, 60);
      if (typeof pw.description === 'string') m.powers[k].description = pw.description.slice(0, 600);
    }
  }
  if (c.p.pointsPerMission !== undefined) m.pointsPerMission = Math.trunc(num(c.p, 'pointsPerMission', 20));
  audit(c, 'Grinch configuration edited');
});
defineAction('p.mole.mission', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const mi = c.s.party.mole.missions[k];
  const status = ['hidden', 'active', 'success', 'fail'].includes(c.p.status) ? c.p.status : fail('Unknown status.');
  mi.status = status;
  if (status === 'active') toMole(c, 'A new secret mission', `${PARTY_INFO[k].title}: ${mi.text}`);
  if (status === 'success') toMole(c, 'Mission accomplished', `${PARTY_INFO[k].title}: +${c.s.party.mole.pointsPerMission} Grinch points.`);
  if (status === 'fail') toMole(c, 'Mission failed', `${PARTY_INFO[k].title}: no Grinch points this time.`);
  audit(c, 'Grinch mission', `${PARTY_INFO[k].title} → ${status}`);
});
defineAction('p.mole.adjust', (c) => {
  requireAdmin(c);
  c.s.party.mole.adjustment = Math.trunc(num(c.p, 'adjustment'));
  audit(c, 'Grinch score adjusted');
});

/** Apply an approved power. Effects are limited by design: nothing auto-fails a challenge or edits answers. */
function applyPower(c: Ctx, k: PartyKey) {
  const s = c.s;
  const pw = s.party.mole.powers[k];
  const req = pw.request;
  const text = str(c.p, 'text', 400) || req?.text || '';
  if (k === 'facedown') s.party.games.facedown.doubleNext = true; // DOUBLE TROUBLE: next card counts twice
  if (k === 'auction') {
    // SANTA'S SECRET: raise one envelope's minimum (only before/while bidding)
    const id = c.p.envelopeId || req?.envelopeId;
    const e = s.party.games.auction.envelopes.find((x) => x.id === id && (x.status === 'sealed' || x.status === 'open')) ?? fail('Choose an envelope that is not sold yet.');
    e.boost += s.party.games.auction.santaBoost;
  }
  if (k === 'heist') {
    // FALSE TRAIL: a misleading clue, sent to the Grinch's current team as if it were a normal clue
    if (!text) fail('Write the misleading clue first.');
    const team = teamOf(s, moleId(s));
    for (const m of team?.members ?? []) send(s, c.now, { kind: 'system', to: m, from: 'The Christmas Heist', subject: 'A new clue has surfaced', body: text });
  }
  if (k === 'final') {
    // LAST CHRISTMAS: a 60-second interruption on the TV and every phone
    const g = s.party.games.final;
    g.interruption = { text: text || g.interruptionText, endsAt: c.now + 60_000 };
    announce(s, c.now, 'INTERRUPTION — 60 SECONDS', g.interruption.text, 'critical', 'alert');
  }
  pw.state = 'used';
  pw.usedAt = c.now;
  toMole(c, `${pw.name}: approved`, k === 'chaos' ? 'Approved. Slip your Mix-Up card in when the moment is right.' : 'It’s done. Nobody knows it was you.');
}
defineAction('p.mole.power', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const pw = c.s.party.mole.powers[k];
  switch (c.p.op) {
    case 'enable':
      pw.state = 'available';
      pw.request = null;
      toMole(c, `Special power: ${pw.name}`, `${pw.description}\n\nUse it from your secret page when the time is right. The host approves it.`);
      break;
    case 'disable':
      pw.state = 'off';
      pw.request = null;
      break;
    case 'approve':
    case 'activate':
      if (pw.state === 'used') fail('Already used this game.');
      applyPower(c, k);
      break;
    case 'decline':
      pw.state = 'declined';
      toMole(c, `${pw.name}: not now`, 'The host has held this power back. It may be offered again later.');
      break;
    default:
      fail('Unknown operation.');
  }
  audit(c, `Grinch power ${c.p.op}`, `${pw.name}`);
});
defineAction('p.mole.use', (c) => {
  const m = me(c);
  // Deliberately generic: a non-Grinch probing this endpoint learns nothing.
  if (m.id !== moleId(c.s)) fail('Not available.', 'forbidden');
  const k = keyFrom(c.p);
  const pw = c.s.party.mole.powers[k];
  if (pw.state !== 'available') fail('That power is not available right now.');
  pw.state = 'requested';
  pw.request = { text: str(c.p, 'text', 400), envelopeId: c.p.envelopeId ? String(c.p.envelopeId) : null, at: c.now };
  return { requested: true };
});

// ------------------------------------------------------------------ final vote & reveal
defineAction('p.vote.status', (c) => {
  requireAdmin(c);
  const st = ['closed', 'open', 'locked'].includes(c.p.status) ? c.p.status : fail('Unknown status.');
  c.s.party.vote.status = st;
  if (st === 'open') {
    announce(c.s, c.now, 'WHO IS THE GRINCH?', 'Cast your secret vote on your phone.', 'critical', 'alert');
    send(c.s, c.now, { kind: 'system', to: null, subject: 'The final vote is open', body: 'Open “Vote” and choose who you think the Grinch is. Nobody can see your vote.' });
  }
  if (st === 'locked') announce(c.s, c.now, 'THE VOTES ARE IN.', 'The truth is about to be revealed.', 'critical', 'chime');
  audit(c, 'Vote', st);
});
defineAction('p.vote', (c) => {
  const m = me(c);
  const v = c.s.party.vote;
  if (v.status !== 'open') fail('Voting is not open.');
  if (v.ballots[m.id]) fail('You have already voted.');
  const suspect = player(c.s, str(c.p, 'suspectId')).id;
  if (suspect === m.id) fail('You can’t vote for yourself.');
  v.ballots[m.id] = { suspectId: suspect, reason: str(c.p, 'reason', 400), at: c.now };
  return { voted: true };
});
defineAction('p.reveal', (c) => {
  requireAdmin(c);
  const s = c.s;
  if (!s.story.revealed) {
    s.story.revealed = true;
    s.story.revealedAt = c.now;
    s.party.vote.status = 'locked';
  }
  s.display.scene = 'reveal';
  s.display.revealStep = Math.max(0, Math.min(5, Math.trunc(num(c.p, 'step', 0))));
  cue(s, 'reveal');
  if (s.display.revealStep === 0) send(s, c.now, { kind: 'system', to: null, subject: 'The Grand Reveal', body: 'Look at the big screen.' });
  audit(c, 'Reveal step', String(s.display.revealStep));
});
defineAction('p.reveal.undo', (c) => {
  requireAdmin(c);
  c.s.story.revealed = false;
  c.s.story.revealedAt = null;
  c.s.display.scene = 'auto';
  audit(c, 'Reveal withdrawn (rehearsal)');
});

// ------------------------------------------------------------------ views
export function partyReveal(s: CaseState) {
  if (!s.story.revealed) return null;
  const mid = moleId(s);
  const ballots = Object.entries(s.party.vote.ballots);
  const counts = s.players.map((p) => ({ id: p.id, name: p.name, votes: ballots.filter(([, b]) => b.suspectId === p.id).length })).filter((r) => r.votes > 0).sort((a, b) => b.votes - a.votes);
  const correct = ballots.filter(([, b]) => b.suspectId === mid).map(([pid]) => nameOf(s, pid));
  const standings = teamStandings(s);
  return {
    moleId: mid,
    moleName: nameOf(s, mid),
    counts,
    correct,
    correctCount: correct.length,
    totalVotes: ballots.length,
    threshold: s.party.vote.threshold,
    outcome: correct.length >= s.party.vote.threshold ? ('investigators' as const) : ('mole' as const),
    missions: PARTY_KEYS.map((k) => ({ game: PARTY_INFO[k].title, text: s.party.mole.missions[k].text, status: s.party.mole.missions[k].status })),
    powersUsed: PARTY_KEYS.filter((k) => s.party.mole.powers[k].state === 'used').map((k) => s.party.mole.powers[k].name),
    moleScore: moleScore(s),
    standings,
    winningTeam: standings[0] ?? null,
  };
}

function publicGames(s: CaseState, pid: string | null) {
  const G = s.party.games;
  const base = (k: PartyKey) => {
    const g = G[k];
    const { number, title, type, team } = PARTY_INFO[k]; // never the power name — players must not learn powers exist
    return { key: k, number, title, type, team, status: g.status, instructions: g.instructions, timerSec: g.timerSec, endsAt: g.endsAt, pausedRemainingMs: g.pausedRemainingMs, placings: { ...g.placings }, awarded: g.awarded };
  };
  const myTeam = pid ? teamOf(s, pid) : undefined;
  const hp = myTeam ? G.heist.progress[myTeam.id] : undefined;
  const fd = G.facedown;
  return {
    chaos: { ...base('chaos'), current: G.chaos.current, challenges: G.chaos.challenges.map((ch) => ({ id: ch.id, name: ch.name, instructions: ch.instructions, timerSec: ch.timerSec, status: ch.status, endsAt: ch.endsAt, pausedRemainingMs: ch.pausedRemainingMs, results: JSON.parse(JSON.stringify(ch.results)) as typeof ch.results })) },
    facedown: { ...base('facedown'), aceMode: fd.aceMode, aceCustom: fd.aceCustom, threshold: fd.threshold, startingTotal: fd.startingTotal, cards: fd.cards.map((x) => ({ id: x.id, rank: x.rank, doubled: x.doubled, value: cardValue(x.rank, fd) * (x.doubled ? 2 : 1), by: x.by ? nameOf(s, x.by) : null })), total: fdTotal(fd), outcome: fd.outcome },
    heist: {
      ...base('heist'),
      hintCost: G.heist.hintCost,
      stageCount: G.heist.stages.length,
      // Stage text: titles are public; instructions only for stages the team has reached.
      stages: G.heist.stages.map((st, i) => ({ id: st.id, title: st.title, instructions: hp && i <= hp.stage ? st.instructions : null, hasAnswer: !!st.answer, hintCount: st.hints.length })),
      mine: hp && myTeam ? { teamId: myTeam.id, stage: hp.stage, finished: !!hp.finishedAt, pending: hp.pending ? { answer: hp.pending.answer } : null, hintsUsed: Object.values(hp.hints).reduce((n, x) => n + x, 0), hintsHere: G.heist.stages[hp.stage]?.hints.slice(0, hp.hints[hp.stage] ?? 0) ?? [], hintRequestsHere: hp.hints[hp.stage] ?? 0 } : null,
      teams: s.party.teams.map((t) => ({ teamId: t.id, name: t.name, color: t.color, stage: G.heist.progress[t.id]?.stage ?? 0, finished: !!G.heist.progress[t.id]?.finishedAt })),
    },
    auction: {
      ...base('auction'),
      tieBreak: G.auction.tieBreak,
      envelopes: G.auction.envelopes.map((e) => ({
        id: e.id,
        label: e.label,
        description: e.description,
        status: e.status,
        minBid: e.startingBid + e.boost,
        startingBid: e.startingBid,
        minIncrement: e.minIncrement,
        endsAt: e.endsAt,
        pausedRemainingMs: e.pausedRemainingMs,
        bidCount: Object.keys(e.bids).length,
        myBid: pid ? e.bids[pid]?.amount ?? null : null,
        winner: e.winnerId ? nameOf(s, e.winnerId) : null,
        mine: !!pid && e.winnerId === pid,
        price: e.status === 'sold' ? e.price : null,
        shared: e.shared,
        contents: (pid && e.winnerId === pid) || e.shared ? e.contents : null,
      })),
    },
    final: {
      ...base('final'),
      memory: G.final.status === 'upcoming' ? [] : G.final.memory.map((q) => ({ id: q.id, question: q.question })),
      logic: G.final.status === 'upcoming' ? null : G.final.logic.text,
      code: G.final.status === 'upcoming' ? null : G.final.code.text,
      stages: Object.fromEntries((['memory', 'logic', 'code'] as const).map((k) => [k, { done: G.final.stages[k].done, submitted: G.final.stages[k].submissions.length }])) as Record<FinalStageKey, { done: boolean; submitted: number }>,
      outcome: G.final.outcome,
      interruption: G.final.interruption && G.final.interruption.endsAt > Date.now() - 1000 ? { ...G.final.interruption } : null,
    },
  };
}

export function partyPlayerView(s: CaseState, pid: string) {
  const myTeam = teamOf(s, pid);
  const isMole = moleId(s) === pid;
  const m = s.party.mole;
  return {
    current: s.party.current,
    teams: s.party.teams.map((t) => ({ id: t.id, name: t.name, color: t.color, members: t.members.map((id) => ({ id, name: nameOf(s, id) })) })),
    myTeamId: myTeam?.id ?? null,
    standings: teamStandings(s),
    myPoints: playerPoints(s, pid),
    myPointsLog: s.party.teamPoints.filter((a) => a.members.includes(pid)).map((a) => ({ id: a.id, points: a.points, reason: a.reason, at: a.at, team: s.party.teams.find((t) => t.id === a.teamId)?.name ?? '' })),
    credits: creditSummary(s, pid),
    games: publicGames(s, pid),
    vote: { status: s.party.vote.status, mine: s.party.vote.ballots[pid] ?? null, submitted: Object.keys(s.party.vote.ballots).length, total: s.players.length, threshold: s.party.vote.threshold },
    // The Grinch's private file — present in the response ONLY for the Grinch.
    mole: isMole
      ? {
          missions: PARTY_KEYS.map((k) => ({ key: k, game: PARTY_INFO[k].title, status: m.missions[k].status, text: m.missions[k].status === 'hidden' ? null : m.missions[k].text })),
          powers: PARTY_KEYS.map((k) => ({ key: k, game: PARTY_INFO[k].title, name: m.powers[k].name, description: m.powers[k].description, state: m.powers[k].state })),
          score: moleScore(s),
          pointsPerMission: m.pointsPerMission,
        }
      : null,
    reveal: partyReveal(s),
  };
}

export function partyDisplayView(s: CaseState) {
  return {
    current: s.party.current,
    teams: s.party.teams.map((t) => ({ id: t.id, name: t.name, color: t.color, members: t.members.map((id) => nameOf(s, id)) })),
    standings: teamStandings(s),
    games: publicGames(s, null),
    vote: { status: s.party.vote.status, submitted: Object.keys(s.party.vote.ballots).length, total: s.players.length },
    reveal: partyReveal(s),
  };
}

export type PartyPlayerView = ReturnType<typeof partyPlayerView>;
export type PartyDisplayView = ReturnType<typeof partyDisplayView>;
export type PartyReveal = NonNullable<ReturnType<typeof partyReveal>>;
