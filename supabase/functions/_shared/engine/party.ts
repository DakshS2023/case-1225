/**
 * CASE 1225 v4 — five whole-group games. Everyone plays together; the Grinch secretly sabotages.
 *
 * Scores: Group points vs Grinch points.
 *   - a game won by the group  → +scoring.groupWin to the Group
 *   - a game won by the Grinch → +scoring.grinchWin to the Grinch (public — everyone saw it)
 *   - secret missions          → bonus Grinch points, SECRET until the reveal
 *   - teamwork / sportsmanship → host bonus Group points
 *
 * Security boundary (allow-list views):
 *   - Silent Santa: the phrase is never sent to the listener's phone or the TV.
 *   - Taboo: the card (word + forbidden words) goes only to the describer's phone.
 *   - Missions and secret Grinch points go only to the Grinch (and the host) until the reveal.
 */
import { announce, audit, cue, defineAction, freezeTimer, me, nameOf, pauseHooks, player, requireAdmin, send, thawTimer, type Ctx } from './actions.ts';
import { cardValue } from './facedown.ts';
import type { CaseState, FacedownPartyGame, PartyKey, Side, TimerBox } from './types.ts';
import { CARD_RANKS, PARTY_KEYS } from './types.ts';
import { fail, num, str, uid } from './util.ts';

export const PARTY_INFO: Record<PartyKey, { number: number; title: string; type: string }> = {
  silent: { number: 1, title: 'Silent Santa', type: 'Lip-reading' },
  count: { number: 2, title: '1–25', type: 'Count together' },
  taboo: { number: 3, title: 'Taboo', type: 'Describe the word' },
  memory: { number: 4, title: 'The Memory Test', type: 'Spot the changes' },
  facedown: { number: 5, title: 'Face Down', type: 'Card game' },
};

const GRACE_MS = 3000;
const grinchId = (s: CaseState) => s.story.murdererId;

// ------------------------------------------------------------------ scores
export function scoreTotals(s: CaseState, includeSecret: boolean) {
  const sum = (side: Side) => s.party.ledger.filter((l) => l.side === side && (includeSecret || !l.secret)).reduce((n, l) => n + l.points, 0);
  return { group: sum('group'), grinch: sum('grinch') };
}
export function fdTotal(g: FacedownPartyGame) {
  return g.cards.reduce((t, c) => t + cardValue(c.rank, g) * (c.doubled ? 2 : 1), g.startingTotal);
}
function addLine(s: CaseState, now: number, l: { side: Side; points: number; reason: string; game: PartyKey | null; secret?: boolean; ref?: string }) {
  if (l.ref) s.party.ledger = s.party.ledger.filter((x) => x.ref !== l.ref);
  if (!l.points) return;
  s.party.ledger.push({ id: uid('sc'), at: now, secret: false, ...l });
}

const keyFrom = (p: Record<string, unknown>): PartyKey => (PARTY_KEYS.includes(p.key as PartyKey) ? (p.key as PartyKey) : fail('Unknown game.'));
function setTimer(t: TimerBox, now: number, seconds: number, paused: boolean) {
  t.endsAt = seconds > 0 && !paused ? now + seconds * 1000 : null;
  t.pausedRemainingMs = seconds > 0 && paused ? seconds * 1000 : null;
}
function liveGame<K extends PartyKey>(c: Ctx, k: K) {
  const g = c.s.party.games[k];
  if (c.s.event.status === 'paused') fail('A short pause — try again in a moment.');
  if (g.status !== 'live') fail(`${PARTY_INFO[k].title} is not running right now.`);
  return g;
}

pauseHooks.push((s, now, paused) => {
  if (!s.party?.games) return;
  for (const k of PARTY_KEYS) if (s.party.games[k]?.status === 'live') (paused ? freezeTimer : thawTimer)(s.party.games[k], now);
});

/** Decide a game: award the winner's points (idempotent), close it, tell everyone. */
function decide(c: Ctx, k: PartyKey, outcome: Side, detail: string) {
  const s = c.s;
  const g = s.party.games[k];
  g.outcome = outcome;
  g.status = 'done';
  g.endsAt = null;
  g.pausedRemainingMs = null;
  addLine(s, c.now, { side: 'group', points: outcome === 'group' ? s.party.scoring.groupWin : 0, reason: `${PARTY_INFO[k].title}: the group won`, game: k, ref: `${k}:win:group` });
  addLine(s, c.now, { side: 'grinch', points: outcome === 'grinch' ? s.party.scoring.grinchWin : 0, reason: `${PARTY_INFO[k].title}: the Grinch won`, game: k, ref: `${k}:win:grinch` });
  if (outcome === 'group') announce(s, c.now, 'THE GROUP WINS!', `${PARTY_INFO[k].title} — ${detail} +${s.party.scoring.groupWin} Group points.`, 'festive', 'reveal');
  else announce(s, c.now, 'THE GRINCH WINS.', `${PARTY_INFO[k].title} — ${detail} +${s.party.scoring.grinchWin} Grinch points.`, 'critical', 'alert');
  send(s, c.now, { kind: 'system', to: null, subject: outcome === 'group' ? `${PARTY_INFO[k].title}: the group wins!` : `${PARTY_INFO[k].title}: the Grinch wins`, body: detail });
  audit(c, 'Game decided', `${PARTY_INFO[k].title} → ${outcome}`);
}

function resetGame(s: CaseState, k: PartyKey) {
  const g: any = s.party.games[k];
  Object.assign(g, { status: 'upcoming', startedAt: null, endsAt: null, pausedRemainingMs: null, outcome: null });
  if (k === 'silent' || k === 'taboo') Object.assign(g, { index: 0, results: {} });
  if (k === 'count') Object.assign(g, { count: 0, chances: g.maxChances, log: [] });
  if (k === 'memory') Object.assign(g, { phase: 'ready', found: 0 });
  if (k === 'facedown') Object.assign(g, { cards: [], doubleNext: false });
  s.party.ledger = s.party.ledger.filter((l) => !l.ref?.startsWith(`${k}:`));
}

// ------------------------------------------------------------------ generic control
defineAction('p.game.start', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g = c.s.party.games[k];
  if (g.status === 'live') fail('Already running.');
  if (g.status === 'done') resetGame(c.s, k);
  g.status = 'live';
  g.startedAt = c.now;
  setTimer(g, c.now, k === 'memory' ? 0 : g.timerSec, c.s.event.status === 'paused');
  c.s.party.current = k;
  announce(c.s, c.now, PARTY_INFO[k].title.toUpperCase(), g.instructions.split('\n')[0].slice(0, 180), 'alert', 'alert');
  audit(c, 'Game started', PARTY_INFO[k].title);
});
defineAction('p.game.end', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g = c.s.party.games[k];
  g.status = 'done';
  g.endsAt = null;
  g.pausedRemainingMs = null;
  c.s.display.scene = 'auto';
  audit(c, 'Game ended', PARTY_INFO[k].title);
});
defineAction('p.game.reset', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  resetGame(c.s, k);
  audit(c, 'Game reset', PARTY_INFO[k].title);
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
});
/** The host can always decide a game by hand (the physical world wins). */
defineAction('p.outcome', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const o = c.p.outcome === 'group' || c.p.outcome === 'grinch' ? (c.p.outcome as Side) : fail('Choose group or grinch.');
  decide(c, k, o, c.p.note ? String(c.p.note).slice(0, 120) : 'Decided by the host.');
});
/** Finish using the game's own rule (targets, totals). */
defineAction('p.game.finish', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const G = c.s.party.games;
  if (k === 'silent') {
    const right = Object.values(G.silent.results).filter((r) => r === 'right').length;
    decide(c, k, right >= G.silent.target ? 'group' : 'grinch', `${right} correct (needed ${G.silent.target}).`);
  } else if (k === 'taboo') {
    const got = Object.values(G.taboo.results).filter((r) => r === 'got').length;
    decide(c, k, got >= G.taboo.target ? 'group' : 'grinch', `${got} words guessed (needed ${G.taboo.target}).`);
  } else if (k === 'memory') {
    decide(c, k, G.memory.found >= G.memory.target ? 'group' : 'grinch', `${G.memory.found} of ${G.memory.totalChanges} changes spotted (needed ${G.memory.target}).`);
  } else if (k === 'count') {
    decide(c, k, G.count.count >= G.count.goal ? 'group' : 'grinch', `Reached ${G.count.count} of ${G.count.goal}.`);
  } else {
    const total = fdTotal(G.facedown);
    decide(c, k, total > G.facedown.threshold ? 'grinch' : 'group', `Final total ${total}.`);
  }
});
defineAction('p.game.config', (c) => {
  requireAdmin(c);
  const k = keyFrom(c.p);
  const g: any = c.s.party.games[k];
  const x = c.p.patch ?? {};
  if (typeof x.instructions === 'string') g.instructions = x.instructions.slice(0, 4000);
  if (x.timerSec !== undefined) g.timerSec = Math.max(0, Math.trunc(Number(x.timerSec) || 0));
  if (x.target !== undefined && 'target' in g) g.target = Math.max(0, Math.trunc(Number(x.target) || 0));
  if (k === 'silent' && Array.isArray(x.phrases)) g.phrases = x.phrases.map((p: any) => ({ id: p.id || uid('ph'), text: str(p, 'text', 200) })).filter((p: any) => p.text.trim());
  if (k === 'taboo' && Array.isArray(x.cards))
    g.cards = x.cards.map((cd: any) => ({ id: cd.id || uid('tb'), word: str(cd, 'word', 60), forbidden: (Array.isArray(cd.forbidden) ? cd.forbidden : []).map((w: unknown) => String(w).trim().slice(0, 40)).filter(Boolean).slice(0, 8) })).filter((cd: any) => cd.word.trim());
  if (k === 'count') {
    if (x.goal !== undefined) g.goal = Math.max(2, Math.trunc(Number(x.goal) || 25));
    if (x.maxChances !== undefined) {
      g.maxChances = Math.max(1, Math.trunc(Number(x.maxChances) || 4));
      if (g.status === 'upcoming') g.chances = g.maxChances;
    }
  }
  if (k === 'memory') {
    if (x.imageA !== undefined) g.imageA = x.imageA || null;
    if (x.imageB !== undefined) g.imageB = x.imageB || null;
    if (x.showSec !== undefined) g.showSec = Math.max(3, Math.trunc(Number(x.showSec) || 30));
    if (typeof x.answer === 'string') g.answer = x.answer.slice(0, 2000);
    if (x.totalChanges !== undefined) g.totalChanges = Math.max(0, Math.trunc(Number(x.totalChanges) || 0));
  }
  if (k === 'facedown') {
    if (['unset', 'one', 'eleven', 'neutral', 'custom'].includes(x.aceMode)) g.aceMode = x.aceMode;
    for (const f of ['aceCustom', 'threshold', 'startingTotal']) if (x[f] !== undefined) g[f] = Math.trunc(Number(x[f]) || 0);
  }
  audit(c, 'Game configured', PARTY_INFO[k].title);
});

// ------------------------------------------------------------------ 1. Silent Santa
defineAction('p.silent.listener', (c) => {
  requireAdmin(c);
  c.s.party.games.silent.listenerId = c.p.playerId ? player(c.s, String(c.p.playerId)).id : null;
  audit(c, 'Silent Santa listener', nameOf(c.s, c.s.party.games.silent.listenerId));
});
defineAction('p.silent.mark', (c) => {
  requireAdmin(c);
  const g = liveGame(c, 'silent');
  const ph = g.phrases[g.index] ?? fail('No phrases left — finish the game.');
  g.results[ph.id] = c.p.result === 'right' ? 'right' : 'wrong';
  g.index++;
  cue(c.s, c.p.result === 'right' ? 'chime' : null);
});
defineAction('p.silent.undo', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.silent;
  if (g.index <= 0) return;
  g.index--;
  delete g.results[g.phrases[g.index].id];
});

// ------------------------------------------------------------------ 2. 1–25
defineAction('p.count.up', (c) => {
  requireAdmin(c);
  const g = liveGame(c, 'count');
  g.count = Math.min(g.goal, g.count + 1);
  g.log.push({ type: 'up', at: c.now });
  if (g.count >= g.goal) decide(c, 'count', 'group', `Counted all the way to ${g.goal}!`);
});
defineAction('p.count.clash', (c) => {
  requireAdmin(c);
  const g = liveGame(c, 'count');
  g.chances = Math.max(0, g.chances - 1);
  g.count = 0; // a clash sends the group back to the start
  g.log.push({ type: 'clash', at: c.now });
  cue(c.s, 'alert');
  if (g.chances <= 0) decide(c, 'count', 'grinch', 'All chances used up.');
});
defineAction('p.count.undo', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.count;
  if (g.status !== 'live') fail('Only while the game is running.');
  const last = g.log.pop();
  if (!last) return;
  if (last.type === 'clash') g.chances = Math.min(g.maxChances, g.chances + 1);
  // recompute the count from the log (a clash resets it to 0)
  let n = 0;
  for (const e of g.log) n = e.type === 'up' ? n + 1 : 0;
  g.count = n;
});

// ------------------------------------------------------------------ 3. Taboo
defineAction('p.taboo.describer', (c) => {
  requireAdmin(c);
  c.s.party.games.taboo.describerId = c.p.playerId ? player(c.s, String(c.p.playerId)).id : null;
  audit(c, 'Taboo describer', nameOf(c.s, c.s.party.games.taboo.describerId));
});
defineAction('p.taboo.mark', (c) => {
  // The host OR the current describer can score a card.
  const g = c.s.party.games.taboo;
  if (c.actor.role !== 'admin') {
    const m = me(c);
    if (m.id !== g.describerId) fail('Only the describer can do that.', 'forbidden');
  }
  liveGame(c, 'taboo');
  if (g.endsAt && c.now > g.endsAt + GRACE_MS) fail('Time is up.');
  const card = g.cards[g.index] ?? fail('No cards left.');
  g.results[card.id] = c.p.result === 'got' ? 'got' : c.p.result === 'buzz' ? 'buzz' : 'skip';
  g.index++;
  cue(c.s, c.p.result === 'got' ? 'chime' : null);
});
defineAction('p.taboo.undo', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.taboo;
  if (g.index <= 0) return;
  g.index--;
  delete g.results[g.cards[g.index].id];
});

// ------------------------------------------------------------------ 4. The Memory Test
defineAction('p.memory.phase', (c) => {
  requireAdmin(c);
  const g = liveGame(c, 'memory');
  const ph = c.p.phase;
  if (!['ready', 'show', 'hidden', 'compare'].includes(ph)) fail('Unknown phase.');
  if (ph === 'show' && !g.imageA) fail('Upload picture A first.');
  if (ph === 'compare' && !g.imageB) fail('Upload picture B first.');
  g.phase = ph;
  setTimer(g, c.now, ph === 'show' ? g.showSec : ph === 'compare' ? g.timerSec : 0, c.s.event.status === 'paused');
  if (ph === 'compare') announce(c.s, c.now, 'WHAT HAS CHANGED?', 'Find every ornament that was changed, added or removed.', 'alert', 'alert');
  cue(c.s, 'chime');
});
defineAction('p.memory.found', (c) => {
  requireAdmin(c);
  c.s.party.games.memory.found = Math.max(0, Math.trunc(num(c.p, 'found')));
});

// ------------------------------------------------------------------ 5. Face Down
defineAction('p.fd.card', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.facedown;
  if (g.status !== 'live') fail('Start Face Down first.');
  const rank = String(c.p.rank).toUpperCase() as any;
  if (!CARD_RANKS.includes(rank)) fail('Invalid card.');
  g.cards.push({ id: uid('card'), rank, doubled: false, by: c.p.by ? player(c.s, c.p.by).id : null, at: c.now });
  cue(c.s, null);
});
defineAction('p.fd.undo', (c) => {
  requireAdmin(c);
  const g = c.s.party.games.facedown;
  if (g.status !== 'live') fail('Only while the game is running.');
  g.cards.pop();
});

// ------------------------------------------------------------------ scores, bonuses, missions
defineAction('p.bonus', (c) => {
  requireAdmin(c);
  const side: Side = c.p.side === 'grinch' ? 'grinch' : 'group';
  const points = Math.trunc(num(c.p, 'points'));
  if (!points) fail('Points must be non-zero.');
  // Grinch adjustments are secret; Group bonuses (teamwork/sportsmanship) are public.
  addLine(c.s, c.now, { side, points, reason: str(c.p, 'reason', 120) || (side === 'group' ? 'Teamwork bonus' : 'Host adjustment'), game: PARTY_KEYS.includes(c.p.game) ? c.p.game : null, secret: side === 'grinch' });
  if (side === 'group') announce(c.s, c.now, `+${points} GROUP POINTS`, str(c.p, 'reason', 120) || 'For brilliant teamwork!', 'festive', 'chime');
  audit(c, side === 'group' ? 'Group bonus' : 'Grinch adjustment', `${points > 0 ? '+' : ''}${points}`);
});
defineAction('p.score.remove', (c) => {
  requireAdmin(c);
  c.s.party.ledger = c.s.party.ledger.filter((l) => l.id !== c.p.id);
  audit(c, 'Score line removed');
});
defineAction('p.scoring.config', (c) => {
  requireAdmin(c);
  if (c.p.groupWin !== undefined) c.s.party.scoring.groupWin = Math.trunc(num(c.p, 'groupWin', 10));
  if (c.p.grinchWin !== undefined) c.s.party.scoring.grinchWin = Math.trunc(num(c.p, 'grinchWin', 10));
  audit(c, 'Scoring edited');
});
defineAction('p.missions.config', (c) => {
  requireAdmin(c);
  const list: any[] = Array.isArray(c.p.missions) ? c.p.missions : fail('Missions required.');
  c.s.party.missions = list.map((m) => {
    const old = c.s.party.missions.find((o) => o.id === m.id);
    return { id: m.id || uid('ms'), name: str(m, 'name', 80) || 'Mission', description: str(m, 'description', 800), points: Math.trunc(num(m, 'points', 10)), status: old?.status ?? 'open' };
  });
  audit(c, 'Missions edited');
});
defineAction('p.mission', (c) => {
  requireAdmin(c);
  const m = c.s.party.missions.find((x) => x.id === c.p.id) ?? fail('Unknown mission.');
  const status = ['open', 'success', 'fail'].includes(c.p.status) ? c.p.status : fail('Unknown status.');
  m.status = status;
  addLine(c.s, c.now, { side: 'grinch', points: status === 'success' ? m.points : 0, reason: `Secret mission: ${m.name}`, game: null, secret: true, ref: `mission:${m.id}` });
  if (status !== 'open') send(c.s, c.now, { kind: 'private', to: grinchId(c.s), from: 'UNKNOWN SENDER', subject: status === 'success' ? `Mission accomplished: ${m.name}` : `Mission failed: ${m.name}`, body: status === 'success' ? `+${m.points} secret Grinch points.` : 'No points this time.', classification: 'TOP SECRET' });
  audit(c, 'Mission', `${m.name} → ${status}`);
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
  const gid = grinchId(s);
  const ballots = Object.entries(s.party.vote.ballots);
  const counts = s.players.map((p) => ({ id: p.id, name: p.name, votes: ballots.filter(([, b]) => b.suspectId === p.id).length })).filter((r) => r.votes > 0).sort((a, b) => b.votes - a.votes);
  const correct = ballots.filter(([, b]) => b.suspectId === gid).map(([pid]) => nameOf(s, pid));
  const totals = scoreTotals(s, true);
  return {
    grinchId: gid,
    grinchName: nameOf(s, gid),
    counts,
    correct,
    correctCount: correct.length,
    totalVotes: ballots.length,
    threshold: s.party.vote.threshold,
    caught: correct.length >= s.party.vote.threshold,
    missions: s.party.missions.map((m) => ({ name: m.name, description: m.description, points: m.points, status: m.status })),
    games: PARTY_KEYS.map((k) => ({ title: PARTY_INFO[k].title, outcome: s.party.games[k].outcome })),
    groupPoints: totals.group,
    grinchPoints: totals.grinch,
    pointsWinner: totals.group > totals.grinch ? ('group' as const) : totals.grinch > totals.group ? ('grinch' as const) : ('tie' as const),
  };
}

function publicGames(s: CaseState, pid: string | null) {
  const G = s.party.games;
  const base = (k: PartyKey) => {
    const g = G[k];
    return { key: k, ...PARTY_INFO[k], status: g.status, instructions: g.instructions, timerSec: g.timerSec, endsAt: g.endsAt, pausedRemainingMs: g.pausedRemainingMs, outcome: g.outcome };
  };
  const sil = G.silent;
  const tab = G.taboo;
  const mem = G.memory;
  const fd = G.facedown;
  const tally = (r: Record<string, string>, v: string) => Object.values(r).filter((x) => x === v).length;
  const isListener = !!pid && pid === sil.listenerId;
  const isDescriber = !!pid && pid === tab.describerId;
  return {
    silent: {
      ...base('silent'),
      target: sil.target,
      total: sil.phrases.length,
      index: sil.index,
      right: tally(sil.results, 'right'),
      wrong: tally(sil.results, 'wrong'),
      listener: sil.listenerId ? nameOf(s, sil.listenerId) : null,
      amListener: isListener,
      // Speakers' phones only — never the listener, never the TV (pid null).
      phrase: pid && !isListener && sil.status === 'live' ? sil.phrases[sil.index]?.text ?? null : null,
    },
    count: { ...base('count'), goal: G.count.goal, maxChances: G.count.maxChances, count: G.count.count, chances: G.count.chances, clashes: G.count.log.filter((e) => e.type === 'clash').length },
    taboo: {
      ...base('taboo'),
      target: tab.target,
      total: tab.cards.length,
      index: tab.index,
      got: tally(tab.results, 'got'),
      skipped: tally(tab.results, 'skip'),
      buzzed: tally(tab.results, 'buzz'),
      describer: tab.describerId ? nameOf(s, tab.describerId) : null,
      amDescriber: isDescriber,
      // The card goes to the describer's phone only.
      card: isDescriber && tab.status === 'live' && tab.cards[tab.index] ? { word: tab.cards[tab.index].word, forbidden: [...tab.cards[tab.index].forbidden] } : null,
    },
    memory: {
      ...base('memory'),
      phase: mem.phase,
      image: mem.status === 'live' ? (mem.phase === 'show' ? mem.imageA : mem.phase === 'compare' ? mem.imageB : null) : null,
      totalChanges: mem.totalChanges,
      found: mem.found,
      target: mem.target,
    },
    facedown: { ...base('facedown'), aceMode: fd.aceMode, aceCustom: fd.aceCustom, threshold: fd.threshold, startingTotal: fd.startingTotal, cards: fd.cards.map((x) => ({ id: x.id, rank: x.rank, doubled: x.doubled, value: cardValue(x.rank, fd) * (x.doubled ? 2 : 1), by: x.by ? nameOf(s, x.by) : null })), total: fdTotal(fd) },
  };
}

function publicScore(s: CaseState) {
  const t = scoreTotals(s, false);
  return { group: t.group, grinch: t.grinch, lines: s.party.ledger.filter((l) => !l.secret).map((l) => ({ id: l.id, side: l.side, points: l.points, reason: l.reason, at: l.at })) };
}

export function partyPlayerView(s: CaseState, pid: string) {
  const isGrinch = grinchId(s) === pid;
  return {
    current: s.party.current,
    games: publicGames(s, pid),
    score: publicScore(s),
    vote: { status: s.party.vote.status, mine: s.party.vote.ballots[pid] ?? null, submitted: Object.keys(s.party.vote.ballots).length, total: s.players.length, threshold: s.party.vote.threshold },
    // The Grinch's private file — present ONLY in the Grinch's own response.
    mole: isGrinch
      ? {
          missions: s.party.missions.map((m) => ({ id: m.id, name: m.name, description: m.description, points: m.points, status: m.status })),
          secretPoints: s.party.ledger.filter((l) => l.side === 'grinch' && l.secret).reduce((n, l) => n + l.points, 0),
          totalPoints: scoreTotals(s, true).grinch,
        }
      : null,
    reveal: partyReveal(s),
  };
}

export function partyDisplayView(s: CaseState) {
  return {
    current: s.party.current,
    games: publicGames(s, null),
    score: publicScore(s),
    vote: { status: s.party.vote.status, submitted: Object.keys(s.party.vote.ballots).length, total: s.players.length },
    reveal: partyReveal(s),
  };
}

/** Uploaded Memory Test pictures are visible only while that picture is on screen. */
export function memoryAssetVisible(s: CaseState, assetId: string) {
  const m = s.party?.games?.memory;
  if (!m || m.status !== 'live') return false;
  return (m.phase === 'show' && m.imageA === assetId) || (m.phase === 'compare' && m.imageB === assetId);
}

export type PartyPlayerView = ReturnType<typeof partyPlayerView>;
export type PartyDisplayView = ReturnType<typeof partyDisplayView>;
export type PartyReveal = NonNullable<ReturnType<typeof partyReveal>>;
