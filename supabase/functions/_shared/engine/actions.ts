/**
 * The single authoritative reducer for CASE 1225.
 *
 *   applyAction(state, actor, type, payload, now) -> { state, result }
 *
 * Runs on the server (Supabase Edge Function) in production and in the browser only in
 * DEVELOPMENT MODE. Every permission check lives here, never in the UI:
 *   - admin.* actions require actor.role === 'admin'
 *   - player actions act ONLY on actor.playerId (no payload can target another player's data)
 *   - the display role cannot mutate anything
 * Validation failures throw EngineError, which the transport turns into a 4xx.
 */
import { ensureAuth, randomPin } from './auth.ts';
import { cardValue, faceDownOutcome, faceDownTotal } from './facedown.ts';
import { GAME_INFO } from './gameinfo.ts';
import type {
  Actor,
  CaseState,
  Classification,
  Cue,
  EvidenceItem,
  GameBase,
  GameKey,
  Message,
  MessageKind,
  PlayerRecord,
  Reward,
  ScoreKind,
  Tone,
} from './types.ts';
import { ADMIN_ID, CARD_RANKS, CLASSIFICATIONS, GAME_KEYS } from './types.ts';
import { answerMatches, clone, compact, fail, normalize, num, phraseMatches, shuffle, str, uid } from './util.ts';

export interface ActionOutcome {
  state: CaseState;
  result: unknown;
}

export type P = Record<string, any>;
export type Ctx = { s: CaseState; actor: Actor; p: P; now: number };
export type Handler = (c: Ctx) => unknown;

const SUBMIT_GRACE_MS = 3000;

// ---------------------------------------------------------------- helpers

export function audit(c: Ctx, action: string, detail = '') {
  c.s.audit.unshift({ id: uid('log'), at: c.now, actor: c.actor.role === 'admin' ? 'Chief Investigator' : c.actor.playerId ?? c.actor.role, action, detail });
  if (c.s.audit.length > 400) c.s.audit.length = 400;
}

export function send(s: CaseState, now: number, m: { kind: MessageKind; to: string | null; subject: string; body: string; from?: string; classification?: Classification }) {
  const msg: Message = {
    id: uid('msg'),
    kind: m.kind,
    toPlayerId: m.to,
    from: m.from ?? (m.kind === 'system' ? 'CASE 1225 // SYSTEM' : 'Chief Investigator'),
    subject: m.subject,
    body: m.body,
    classification: m.classification ?? 'CONFIDENTIAL',
    at: now,
  };
  s.messages.push(msg);
  if (s.messages.length > 600) s.messages.splice(0, s.messages.length - 600);
  return msg;
}

export function cue(s: CaseState, sound: Cue) {
  s.display.cue = { id: uid('cue'), sound };
}

export function announce(s: CaseState, now: number, headline: string, sub: string, tone: Tone, sound: Cue) {
  s.display.scene = 'announcement';
  s.display.announcement = { id: uid('ann'), headline, sub, tone, at: now };
  cue(s, sound);
}

/** Add points. When `ref` is given, any previous entry with the same ref is replaced (idempotent). */
function setScore(s: CaseState, now: number, e: { playerId: string; points: number; reason: string; gameKey: GameKey | null; kind: ScoreKind; ref?: string }) {
  if (e.ref) s.scores = s.scores.filter((x) => x.ref !== e.ref);
  if (!e.points) return;
  s.scores.push({ id: uid('pts'), at: now, ...e });
}
function removeScoreRef(s: CaseState, refPrefix: string) {
  s.scores = s.scores.filter((x) => !x.ref?.startsWith(refPrefix));
}

export function player(s: CaseState, id: string): PlayerRecord {
  const p = s.players.find((x) => x.id === id);
  if (!p) fail('Unknown investigator.');
  return p;
}
export const nameOf = (s: CaseState, id: string | null | undefined) => (id ? s.players.find((x) => x.id === id)?.name ?? id : '—');

function evidence(s: CaseState, id: string): EvidenceItem {
  const e = s.evidence.find((x) => x.id === id);
  if (!e) fail('Evidence not found.');
  return e;
}

export function evidenceVisibleTo(e: EvidenceItem, playerId: string): boolean {
  if (e.grantedTo.includes(playerId)) return true;
  return e.access === 'all' && e.status !== 'locked';
}

/** Evidence a player personally holds via a grant (tradeable in Evidence Exchange). */
function holds(e: EvidenceItem, playerId: string) {
  return e.access === 'granted' && e.grantedTo.includes(playerId);
}

function grant(s: CaseState, evidenceId: string | null, playerId: string) {
  if (!evidenceId) return null;
  const e = s.evidence.find((x) => x.id === evidenceId);
  if (!e) return null;
  if (!e.grantedTo.includes(playerId)) e.grantedTo.push(playerId);
  return e;
}

function applyReward(s: CaseState, now: number, pid: string, reward: Reward, gameKey: GameKey, ref: string) {
  let evidenceCode: string | null = null;
  if (reward.type === 'evidence') {
    const e = grant(s, reward.evidenceId, pid);
    evidenceCode = e ? `${e.code} — ${e.title}` : null;
  }
  if (reward.type === 'bonus' || reward.type === 'penalty') {
    const pts = reward.type === 'penalty' ? -Math.abs(reward.points) : Math.abs(reward.points);
    setScore(s, now, { playerId: pid, points: pts, reason: `${GAME_INFO[gameKey].title}: ${reward.type}`, gameKey, kind: reward.type, ref });
  }
  return { type: reward.type, text: reward.text, points: reward.type === 'penalty' ? -Math.abs(reward.points) : reward.type === 'bonus' ? Math.abs(reward.points) : 0, evidence: evidenceCode };
}

export function requireAdmin(c: Ctx) {
  if (c.actor.role !== 'admin') fail('Restricted to the Chief Investigator.', 'forbidden');
}
export function me(c: Ctx): PlayerRecord {
  if (c.actor.role !== 'player' || !c.actor.playerId) fail('Investigator login required.', 'forbidden');
  return player(c.s, c.actor.playerId);
}

/** Assert a game is accepting player input right now. */
function liveGame<K extends GameKey>(c: Ctx, key: K) {
  const g = c.s.games[key];
  if (c.s.event.status === 'paused') fail('The investigation is paused. Stand by.');
  if (g.status !== 'live') fail(`${GAME_INFO[key].title} is not active.`);
  if (g.endsAt && c.now > g.endsAt + SUBMIT_GRACE_MS) fail('Time is up for this operation.');
  return g as CaseState['games'][K];
}

function gameKeyFrom(p: P): GameKey {
  const k = p.key as GameKey;
  if (!GAME_KEYS.includes(k)) fail('Unknown operation.');
  return k;
}

export function freezeTimer(t: { endsAt: number | null; pausedRemainingMs: number | null }, now: number) {
  if (t.endsAt) {
    t.pausedRemainingMs = Math.max(0, t.endsAt - now);
    t.endsAt = null;
  }
}
export function thawTimer(t: { endsAt: number | null; pausedRemainingMs: number | null }, now: number) {
  if (t.pausedRemainingMs !== null && t.pausedRemainingMs !== undefined) {
    t.endsAt = now + t.pausedRemainingMs;
    t.pausedRemainingMs = null;
  }
}

function credits(s: CaseState, pid: string) {
  const g = s.games.auction;
  const spent = Object.values(g.sold).reduce((a, x) => (x.playerId === pid ? a + x.price : a), 0);
  return g.config.startingCredits - spent;
}

/** Fresh runtime state for a game (configuration is preserved). */
function resetRuntime(s: CaseState, key: GameKey) {
  const base: GameBase = { status: 'locked', startedAt: null, endsAt: null, pausedRemainingMs: null, resultsPublished: false, timeLimitSec: s.games[key].timeLimitSec };
  const g: any = s.games[key];
  Object.assign(g, base);
  switch (key) {
    case 'blackout': g.phase = 'memorize'; g.submissions = {}; break;
    case 'deadmans': g.players = {}; break;
    case 'facedown': g.cards = []; g.outcome = null; break;
    case 'auction': g.lot = null; g.bids = []; g.sold = {}; break;
    case 'wire': g.pairs = []; g.answers = {}; break;
    case 'presents': g.picks = []; break;
    case 'exchange': g.offers = []; break;
    case 'witness': g.plays = {}; g.tvPlayedAt = null; g.questionsOpen = false; g.answers = {}; break;
    case 'lockdown': g.progress = {}; g.firstSolverId = null; g.bonusMultiplier = 1; break;
    case 'verdict': g.submissions = {}; g.locked = false; break;
  }
  removeScoreRef(s, `${key}:`);
}

function makeWirePairs(s: CaseState) {
  const g = s.games.wire;
  const order = shuffle(s.players.map((p) => p.id));
  const msgs = shuffle(g.config.messages);
  if (!msgs.length) fail('Configure at least one Christmas Wire message first.');
  g.pairs = order.map((senderId, i) => ({ senderId, receiverId: order[(i + 1) % order.length], messageId: msgs[i % msgs.length].id }));
  g.answers = {};
  removeScoreRef(s, 'wire:');
}

// ---------------------------------------------------------------- handlers

const H: Record<string, Handler> = {};
/** Lets other engine modules (party.ts) register actions with the same checks and audit trail. */
export function defineAction(name: string, fn: Handler) {
  H[name] = fn;
}
/** Called on pause/resume so other modules can freeze their timers too. */
export const pauseHooks: ((s: CaseState, now: number, paused: boolean) => void)[] = [];

// ===== Event control (admin) =====
H['event.start'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  s.event.status = 'live';
  s.event.startedAt = s.event.startedAt ?? now;
  s.event.stageStartedAt = now;
  announce(s, now, 'CASE 1225', 'THE CHRISTMAS INCIDENT — INVESTIGATION COMMENCING', 'info', 'reveal');
  send(s, now, { kind: 'system', to: null, subject: 'Investigation active', body: 'CASE 1225 is now open. Stand by for transmissions from the Chief Investigator.' });
  audit(c, 'Event started');
};
H['event.pause'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  if (s.event.status !== 'live') fail('Event is not live.');
  s.event.status = 'paused';
  s.event.pausedAt = now;
  freezeTimer(s.timer, now);
  for (const k of GAME_KEYS) if (s.games[k].status === 'live') freezeTimer(s.games[k], now);
  if (s.games.auction.lot) freezeTimer(s.games.auction.lot, now);
  pauseHooks.forEach((h) => h(s, now, true));
  announce(s, now, 'A SHORT PAUSE', 'Timers are frozen. Back in a moment.', 'alert', 'chime');
  audit(c, 'Event paused');
};
H['event.resume'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  if (s.event.status !== 'paused') fail('Event is not paused.');
  s.event.status = 'live';
  s.event.pausedAt = null;
  thawTimer(s.timer, now);
  for (const k of GAME_KEYS) thawTimer(s.games[k], now);
  if (s.games.auction.lot) thawTimer(s.games.auction.lot, now);
  pauseHooks.forEach((h) => h(s, now, false));
  s.display.scene = 'auto';
  cue(s, 'chime');
  audit(c, 'Event resumed');
};
H['event.goto'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  const idx = Math.trunc(num(c.p, 'index', -1));
  if (idx < 0 || idx >= s.stages.length) fail('Invalid stage.');
  s.event.stageIndex = idx;
  s.event.stageStartedAt = now;
  if (s.event.status === 'standby') {
    s.event.status = 'live';
    s.event.startedAt = now;
  }
  const st = s.stages[idx];
  s.display.scene = 'auto';
  s.display.announcement = null;
  cue(s, 'chime');
  send(s, now, { kind: 'system', to: null, subject: `Stage ${idx + 1}: ${st.title}`, body: st.mission || st.tvSub });
  audit(c, 'Stage changed', `${idx + 1}. ${st.title}`);
};
H['event.next'] = (c) => H['event.goto']({ ...c, p: { index: Math.min(c.s.event.stageIndex + 1, c.s.stages.length - 1) } });
H['event.prev'] = (c) => H['event.goto']({ ...c, p: { index: Math.max(c.s.event.stageIndex - 1, 0) } });
H['event.close'] = (c) => {
  requireAdmin(c);
  c.s.event.status = 'closed';
  audit(c, 'Event closed');
};
H['event.reopen'] = (c) => {
  requireAdmin(c);
  c.s.event.status = 'live';
  audit(c, 'Event reopened');
};
H['stages.save'] = (c) => {
  requireAdmin(c);
  const list = Array.isArray(c.p.stages) ? c.p.stages : fail('Stages required.');
  c.s.stages = list.map((x: any) => ({
    id: x.id || uid('stg'),
    title: str(x, 'title', 80) || 'Untitled stage',
    kind: ['social', 'briefing', 'game', 'discover', 'break', 'finale'].includes(x.kind) ? x.kind : 'social',
    gameKey: GAME_KEYS.includes(x.gameKey) ? x.gameKey : null,
    party: ['chaos', 'facedown', 'heist', 'auction', 'final'].includes(x.party) ? x.party : null,
    plannedStart: str(x, 'plannedStart', 10),
    durationMin: Math.max(0, num(x, 'durationMin', 10)),
    tvHeadline: str(x, 'tvHeadline', 120),
    tvSub: str(x, 'tvSub', 200),
    mission: str(x, 'mission', 300),
  }));
  c.s.event.stageIndex = Math.min(c.s.event.stageIndex, c.s.stages.length - 1);
  audit(c, 'Roadmap edited', `${c.s.stages.length} stages`);
};

// ===== Timer =====
H['timer.set'] = (c) => {
  requireAdmin(c);
  const secs = Math.max(1, num(c.p, 'seconds', 60));
  c.s.timer = { label: str(c.p, 'label', 60) || 'COUNTDOWN', endsAt: c.s.event.status === 'paused' ? null : c.now + secs * 1000, pausedRemainingMs: c.s.event.status === 'paused' ? secs * 1000 : null };
  audit(c, 'Timer set', `${secs}s ${c.s.timer.label}`);
};
H['timer.add'] = (c) => {
  requireAdmin(c);
  const ms = num(c.p, 'seconds', 60) * 1000;
  if (c.s.timer.endsAt) c.s.timer.endsAt += ms;
  else if (c.s.timer.pausedRemainingMs !== null) c.s.timer.pausedRemainingMs += ms;
  audit(c, 'Timer adjusted', `${ms / 1000}s`);
};
H['timer.clear'] = (c) => {
  requireAdmin(c);
  c.s.timer = { label: '', endsAt: null, pausedRemainingMs: null };
  audit(c, 'Timer cleared');
};

// ===== TV display =====
H['display.announce'] = (c) => {
  requireAdmin(c);
  const tone = (['info', 'alert', 'critical', 'festive'].includes(c.p.tone) ? c.p.tone : 'info') as Tone;
  const headline = str(c.p, 'headline', 140);
  if (!headline) fail('Headline required.');
  announce(c.s, c.now, headline, str(c.p, 'sub', 300), tone, c.p.sound ? (tone === 'critical' ? 'alert' : 'chime') : null);
  if (c.p.alsoMessage) send(c.s, c.now, { kind: 'announcement', to: null, subject: headline, body: str(c.p, 'sub', 2000) || headline });
  audit(c, 'TV announcement', headline);
};
H['display.scene'] = (c) => {
  requireAdmin(c);
  const scene = c.p.scene;
  const d = c.s.display;
  if (scene === 'evidence') {
    const e = evidence(c.s, str(c.p, 'evidenceId'));
    // The TV is a public screen: only publicly released evidence may ever be shown.
    if (e.access !== 'all' || e.status === 'locked') fail('Only publicly released evidence can be shown on the TV.');
    d.evidenceId = e.id;
    cue(c.s, 'alert');
  } else if (scene === 'results') {
    d.resultsGame = gameKeyFrom(c.p);
    cue(c.s, 'chime');
  } else if (scene === 'leaderboard') {
    cue(c.s, 'chime');
  } else if (scene !== 'auto' && scene !== 'announcement') fail('Unknown scene.');
  d.scene = scene;
  audit(c, 'TV scene', scene);
};
H['display.cue'] = (c) => {
  requireAdmin(c);
  cue(c.s, (['chime', 'alert', 'reveal'].includes(c.p.sound) ? c.p.sound : 'chime') as Cue);
};

// ===== Communications =====
H['msg.send'] = (c) => {
  requireAdmin(c);
  const to = c.p.to ? player(c.s, String(c.p.to)).id : null;
  const subject = str(c.p, 'subject', 140);
  const body = str(c.p, 'body', 4000);
  if (!subject && !body) fail('Message is empty.');
  const classification = (CLASSIFICATIONS.includes(c.p.classification) ? c.p.classification : 'CONFIDENTIAL') as Classification;
  send(c.s, c.now, { kind: to ? 'private' : 'announcement', to, subject: subject || 'Transmission', body, classification });
  if (!to && c.p.alsoTv) announce(c.s, c.now, subject || 'ATTENTION, ALL INVESTIGATORS.', body.slice(0, 300), 'info', 'chime');
  audit(c, to ? 'Private message' : 'Global announcement', `${to ? nameOf(c.s, to) + ': ' : ''}${subject}`);
};
H['msg.read'] = (c) => {
  const m = me(c);
  const ids: string[] = Array.isArray(c.p.ids) ? c.p.ids.map(String) : [];
  const set = new Set(c.s.readMessageIds[m.id] ?? []);
  for (const id of ids) {
    const msg = c.s.messages.find((x) => x.id === id);
    if (msg && (msg.toPlayerId === null || msg.toPlayerId === m.id)) set.add(id);
  }
  c.s.readMessageIds[m.id] = [...set].slice(-800);
};

// ===== Evidence =====
H['evidence.save'] = (c) => {
  requireAdmin(c);
  const x = c.p.item ?? {};
  const existing = x.id ? c.s.evidence.find((e) => e.id === x.id) : undefined;
  const nextCode = `EV-${String(c.s.evidence.filter((e) => e.code.startsWith('EV-')).length + 1).padStart(3, '0')}`;
  const item: EvidenceItem = {
    id: existing?.id ?? uid('ev'),
    code: str(x, 'code', 20) || existing?.code || nextCode,
    title: str(x, 'title', 140) || 'Untitled evidence',
    type: x.type ?? 'report',
    classification: CLASSIFICATIONS.includes(x.classification) ? x.classification : 'CONFIDENTIAL',
    description: str(x, 'description', 500),
    body: str(x, 'body', 8000),
    discoveredAt: str(x, 'discoveredAt', 60),
    status: existing?.status ?? 'locked',
    releasedAt: existing?.releasedAt ?? null,
    suspectIds: Array.isArray(x.suspectIds) ? x.suspectIds.filter((id: string) => c.s.players.some((p) => p.id === id)) : [],
    stageId: x.stageId || null,
    gameKey: GAME_KEYS.includes(x.gameKey) ? x.gameKey : null,
    access: x.access === 'granted' ? 'granted' : 'all',
    grantedTo: Array.isArray(x.grantedTo) ? x.grantedTo.filter((id: string) => c.s.players.some((p) => p.id === id)) : existing?.grantedTo ?? [],
    imageAssetId: x.imageAssetId || null,
    audioUrl: str(x, 'audioUrl', 500) || null,
  };
  if (existing) Object.assign(existing, item);
  else c.s.evidence.push(item);
  audit(c, existing ? 'Evidence edited' : 'Evidence created', `${item.code} ${item.title}`);
  return { id: item.id };
};
H['evidence.release'] = (c) => {
  requireAdmin(c);
  const e = evidence(c.s, str(c.p, 'id'));
  e.status = 'released';
  e.releasedAt = c.now;
  if (e.access === 'all') {
    send(c.s, c.now, { kind: 'system', to: null, subject: `New evidence: ${e.code}`, body: `${e.title} has been added to the Evidence Locker.`, classification: e.classification });
    if (c.p.announce !== false) announce(c.s, c.now, 'NEW EVIDENCE HAS BEEN RECOVERED.', `${e.code} — ${e.title}`, 'alert', 'alert');
  } else {
    for (const pid of e.grantedTo) send(c.s, c.now, { kind: 'system', to: pid, subject: `Evidence assigned: ${e.code}`, body: `${e.title} is now in your locker.`, classification: e.classification });
  }
  audit(c, 'Evidence released', `${e.code} ${e.title}`);
};
H['evidence.releaseStage'] = (c) => {
  requireAdmin(c);
  const stageId = str(c.p, 'stageId');
  const items = c.s.evidence.filter((e) => e.stageId === stageId && e.status === 'locked' && e.access === 'all');
  for (const e of items) {
    e.status = 'released';
    e.releasedAt = c.now;
  }
  if (items.length) {
    send(c.s, c.now, { kind: 'system', to: null, subject: `${items.length} new evidence item${items.length > 1 ? 's' : ''}`, body: items.map((e) => `${e.code} — ${e.title}`).join('\n') });
    announce(c.s, c.now, 'NEW EVIDENCE HAS BEEN RECOVERED.', items.map((e) => e.code).join(' · '), 'alert', 'alert');
  }
  audit(c, 'Stage evidence released', `${items.length} items`);
  return { released: items.length };
};
H['evidence.lock'] = (c) => {
  requireAdmin(c);
  const e = evidence(c.s, str(c.p, 'id'));
  e.status = 'locked';
  audit(c, 'Evidence locked', e.code);
};
H['evidence.archive'] = (c) => {
  requireAdmin(c);
  const e = evidence(c.s, str(c.p, 'id'));
  e.status = 'archived';
  audit(c, 'Evidence archived', e.code);
};
H['evidence.grant'] = (c) => {
  requireAdmin(c);
  const e = evidence(c.s, str(c.p, 'id'));
  const ids: string[] = Array.isArray(c.p.playerIds) ? c.p.playerIds : [];
  if (c.p.revoke) e.grantedTo = e.grantedTo.filter((x) => !ids.includes(x));
  else for (const id of ids) grant(c.s, e.id, player(c.s, id).id);
  if (!c.p.revoke) for (const id of ids) send(c.s, c.now, { kind: 'system', to: id, subject: `Evidence assigned: ${e.code}`, body: `${e.title} is now in your locker.` });
  audit(c, c.p.revoke ? 'Evidence access revoked' : 'Evidence access granted', `${e.code} → ${ids.map((i) => nameOf(c.s, i)).join(', ')}`);
};
H['evidence.delete'] = (c) => {
  requireAdmin(c);
  const e = evidence(c.s, str(c.p, 'id'));
  c.s.evidence = c.s.evidence.filter((x) => x.id !== e.id);
  audit(c, 'Evidence deleted', e.code);
};
H['evidence.view'] = (c) => {
  const m = me(c);
  const e = evidence(c.s, str(c.p, 'id'));
  if (!evidenceVisibleTo(e, m.id)) fail('Access denied.', 'forbidden');
  const list = (c.s.evidenceViews[m.id] ??= []);
  if (!list.includes(e.id)) list.push(e.id);
};

// ===== Notes =====
H['notes.save'] = (c) => {
  const m = me(c);
  const n = (c.s.notes[m.id] ??= { general: '', evidence: {} });
  const text = str(c.p, 'text', 6000);
  const evId = str(c.p, 'evidenceId');
  if (evId) {
    const e = evidence(c.s, evId);
    if (!evidenceVisibleTo(e, m.id)) fail('Access denied.', 'forbidden');
    n.evidence[evId] = text;
  } else n.general = text;
};

// ===== Profiles / story (admin) =====
H['suspect.save'] = (c) => {
  requireAdmin(c);
  const x = c.p.profile ?? {};
  const sp = c.s.suspects.find((s) => s.playerId === x.playerId) ?? fail('Unknown suspect.');
  sp.bio = str(x, 'bio', 1000);
  sp.whereabouts = str(x, 'whereabouts', 1000);
  sp.relationship = str(x, 'relationship', 300);
  sp.timeline = str(x, 'timeline', 2000);
  sp.status = x.status ?? sp.status;
  sp.photoAssetId = x.photoAssetId || null;
  if (x.name || x.detectiveId) {
    const pl = player(c.s, sp.playerId);
    pl.name = str(x, 'name', 40) || pl.name;
    pl.detectiveId = str(x, 'detectiveId', 30) || pl.detectiveId;
  }
  audit(c, 'Suspect profile edited', nameOf(c.s, sp.playerId));
};
H['story.save'] = (c) => {
  requireAdmin(c);
  const x = c.p.story ?? {};
  const st = c.s.story;
  if (x.murdererId) st.murdererId = player(c.s, x.murdererId).id;
  for (const k of ['caseTitle', 'victim', 'motive', 'method', 'solution', 'briefing', 'murdererBrief'] as const) if (typeof x[k] === 'string') st[k] = x[k].slice(0, 6000);
  if (Array.isArray(x.keyEvidenceIds)) st.keyEvidenceIds = x.keyEvidenceIds.filter((id: string) => c.s.evidence.some((e) => e.id === id));
  audit(c, 'Story configuration edited');
};

// ===== Scoring (admin) =====
H['score.adjust'] = (c) => {
  requireAdmin(c);
  const pid = player(c.s, str(c.p, 'playerId')).id;
  const points = Math.trunc(num(c.p, 'points'));
  if (!points) fail('Points must be non-zero.');
  const kind = (['bonus', 'penalty', 'adjustment', 'game', 'deduction'].includes(c.p.kind) ? c.p.kind : points < 0 ? 'penalty' : 'bonus') as ScoreKind;
  const gameKey = GAME_KEYS.includes(c.p.gameKey) ? (c.p.gameKey as GameKey) : null;
  setScore(c.s, c.now, { playerId: pid, points, reason: str(c.p, 'reason', 140) || 'Chief Investigator adjustment', gameKey, kind });
  if (c.p.notify) send(c.s, c.now, { kind: 'private', to: pid, subject: points > 0 ? `+${points} points awarded` : `${points} points`, body: str(c.p, 'reason', 140) || 'Score adjusted by the Chief Investigator.' });
  audit(c, 'Score adjusted', `${nameOf(c.s, pid)} ${points > 0 ? '+' : ''}${points} (${str(c.p, 'reason', 140)})`);
};
H['score.awardMany'] = (c) => {
  requireAdmin(c);
  const ids: string[] = Array.isArray(c.p.playerIds) ? c.p.playerIds : [];
  for (const id of ids) H['score.adjust']({ ...c, p: { ...c.p, playerId: id } });
};
H['score.remove'] = (c) => {
  requireAdmin(c);
  const e = c.s.scores.find((x) => x.id === c.p.entryId) ?? fail('Entry not found.');
  c.s.scores = c.s.scores.filter((x) => x.id !== e.id);
  audit(c, 'Score entry removed', `${nameOf(c.s, e.playerId)} ${e.points} (${e.reason})`);
};
H['leaderboard.visible'] = (c) => {
  requireAdmin(c);
  c.s.settings.leaderboardVisible = !!c.p.visible;
  audit(c, c.p.visible ? 'Leaderboard released' : 'Leaderboard hidden');
};

// ===== Generic game control (admin) =====
H['game.config'] = (c) => {
  requireAdmin(c);
  const key = gameKeyFrom(c.p);
  const g: any = c.s.games[key];
  if (c.p.config && typeof c.p.config === 'object') g.config = { ...g.config, ...clone(c.p.config) };
  if (c.p.timeLimitSec !== undefined) g.timeLimitSec = Math.max(0, num(c.p, 'timeLimitSec'));
  audit(c, 'Operation configured', GAME_INFO[key].title);
};
H['game.start'] = (c) => {
  requireAdmin(c);
  const key = gameKeyFrom(c.p);
  const { s, now } = c;
  const g: any = s.games[key];
  if (g.status === 'live') fail('Already live.');
  if (g.status === 'closed') resetRuntime(s, key);
  g.status = 'live';
  g.startedAt = now;
  g.resultsPublished = false;
  g.pausedRemainingMs = null;
  g.endsAt = g.timeLimitSec ? now + g.timeLimitSec * 1000 : null;
  if (key === 'blackout') {
    g.phase = 'memorize';
    g.endsAt = now + Math.max(5, g.config.memorizeSec) * 1000;
  }
  if (key === 'wire' && !g.pairs.length) makeWirePairs(s);
  if (key === 'exchange') {
    for (const [pid, evId] of Object.entries(g.config.fragments as Record<string, string>)) {
      if (grant(s, evId, pid)) send(s, now, { kind: 'system', to: pid, subject: 'Your intelligence fragment', body: 'A private fragment is now in your Evidence Locker. Decide who — if anyone — deserves to see it.', classification: 'SECRET' });
    }
  }
  if (key === 'verdict') g.locked = false;
  if (s.event.status === 'paused') freezeTimer(g, now);
  const info = GAME_INFO[key];
  send(s, now, { kind: 'system', to: null, subject: `${info.operation} is now active`, body: info.brief });
  announce(s, now, `${info.operation} IS NOW ACTIVE`, info.brief, 'alert', 'alert');
  audit(c, 'Operation started', info.title);
};
H['game.end'] = (c) => {
  requireAdmin(c);
  const key = gameKeyFrom(c.p);
  const g: any = c.s.games[key];
  g.status = 'closed';
  g.endsAt = null;
  g.pausedRemainingMs = null;
  if (key === 'verdict') g.locked = true;
  if (key === 'auction') g.lot = null;
  send(c.s, c.now, { kind: 'system', to: null, subject: `${GAME_INFO[key].operation} concluded`, body: 'Submissions are closed. Results will be released by the Chief Investigator.' });
  c.s.display.scene = 'auto';
  cue(c.s, 'chime');
  audit(c, 'Operation ended', GAME_INFO[key].title);
};
H['game.reset'] = (c) => {
  requireAdmin(c);
  const key = gameKeyFrom(c.p);
  resetRuntime(c.s, key);
  audit(c, 'Operation reset', `${GAME_INFO[key].title} (submissions and points cleared)`);
};
H['game.extend'] = (c) => {
  requireAdmin(c);
  const key = gameKeyFrom(c.p);
  const g = c.s.games[key];
  const ms = num(c.p, 'seconds', 60) * 1000;
  if (g.endsAt) g.endsAt += ms;
  else if (g.pausedRemainingMs !== null) g.pausedRemainingMs += ms;
  else if (g.status === 'live') g.endsAt = c.now + ms;
  audit(c, 'Operation timer adjusted', `${GAME_INFO[key].title} ${ms / 1000}s`);
};
H['game.publish'] = (c) => {
  requireAdmin(c);
  const key = gameKeyFrom(c.p);
  c.s.games[key].resultsPublished = c.p.published !== false;
  if (c.p.published !== false && c.p.showOnTv !== false) {
    c.s.display.scene = 'results';
    c.s.display.resultsGame = key;
    cue(c.s, 'reveal');
  }
  audit(c, c.p.published === false ? 'Results hidden' : 'Results published', GAME_INFO[key].title);
};

// ===== Game 1: Christmas Blackout =====
H['blackout.answerPhase'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.blackout;
  if (g.status !== 'live') fail('Start the operation first.');
  g.phase = 'answer';
  g.endsAt = g.timeLimitSec ? c.now + g.timeLimitSec * 1000 : null;
  announce(c.s, c.now, 'THE LIGHTS ARE BACK.', 'What has changed? Submit your observations now.', 'alert', 'alert');
  audit(c, 'Blackout: answer phase opened');
};
H['blackout.submit'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'blackout');
  if (g.phase !== 'answer') fail('Observation window is still open — wait for the lights.');
  if (g.submissions[m.id]) fail('You have already submitted.');
  const picks: string[] = Array.isArray(c.p.picks) ? [...new Set(c.p.picks.map(String))] : [];
  const valid = picks.filter((x) => g.config.objects.includes(x));
  if (!valid.length) fail('Select at least one object.');
  const changed = new Set(g.config.changes.map((x) => x.object));
  const correct = valid.filter((x) => changed.has(x)).length;
  const wrong = valid.length - correct;
  const points = correct * g.config.pointsPerCorrect - wrong * Math.abs(g.config.wrongPenalty);
  g.submissions[m.id] = { picks: valid, at: c.now, correct, wrong, points };
  setScore(c.s, c.now, { playerId: m.id, points, reason: `Christmas Blackout: ${correct} correct`, gameKey: 'blackout', kind: 'game', ref: `blackout:${m.id}` });
  return { submitted: true };
};

// ===== Game 2: Dead Man's Switch =====
H['deadmans.hint'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'deadmans');
  const st = (g.players[m.id] ??= { hintsUsed: 0, attempts: 0, solvedAt: null, points: 0 });
  if (st.solvedAt) fail('Already solved.');
  if (st.hintsUsed >= g.config.hints.length) fail('No more hints available.');
  st.hintsUsed++;
  return { hint: g.config.hints[st.hintsUsed - 1] };
};
H['deadmans.solve'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'deadmans');
  const st = (g.players[m.id] ??= { hintsUsed: 0, attempts: 0, solvedAt: null, points: 0 });
  if (st.solvedAt) fail('Already solved.');
  if (g.config.maxAttempts && st.attempts >= g.config.maxAttempts) fail('No attempts remaining.');
  st.attempts++;
  if (compact(str(c.p, 'password', 200)) !== compact(g.config.password)) {
    return { correct: false, attemptsLeft: g.config.maxAttempts ? g.config.maxAttempts - st.attempts : null };
  }
  // Speed bonus by solve order: first solver gets the full bonus, decreasing linearly.
  const order = Object.values(g.players).filter((x) => x.solvedAt).length;
  const speed = Math.round(g.config.speedBonusMax * Math.max(0, 1 - order / Math.max(1, c.s.players.length)));
  const points = Math.max(0, g.config.basePoints + speed - st.hintsUsed * g.config.hintCost);
  st.solvedAt = c.now;
  st.points = points;
  setScore(c.s, c.now, { playerId: m.id, points, reason: `Dead Man's Switch decoded (#${order + 1})`, gameKey: 'deadmans', kind: 'game', ref: `deadmans:${m.id}` });
  const e = grant(c.s, g.config.unlockEvidenceId, m.id);
  if (e) send(c.s, c.now, { kind: 'system', to: m.id, subject: `Document unlocked: ${e.code}`, body: `${e.title} is now in your Evidence Locker.`, classification: 'SECRET' });
  return { correct: true, points, evidenceId: e?.id ?? null };
};

// ===== Game 3: Face Down =====
H['facedown.card'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.facedown;
  if (g.status !== 'live') fail('Start Face Down first.');
  if (g.outcome) fail('Round already resolved. Reset to play again.');
  const rank = String(c.p.rank).toUpperCase() as any;
  if (!CARD_RANKS.includes(rank)) fail('Invalid card.');
  const pid = c.p.playerId ? player(c.s, c.p.playerId).id : null;
  g.cards.push({ id: uid('card'), rank, playerId: pid, at: c.now });
  cue(c.s, null);
  audit(c, 'Face Down card recorded', `${rank} (${cardValue(rank, g.config) >= 0 ? '+' : ''}${cardValue(rank, g.config)})`);
};
H['facedown.undo'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.facedown;
  if (g.outcome) fail('Round already resolved.');
  const card = g.cards.pop();
  audit(c, 'Face Down card removed', card?.rank ?? '');
};
H['facedown.resolve'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  const g = s.games.facedown;
  if (!g.cards.length) fail('No cards recorded.');
  const total = faceDownTotal(g.cards.map((x) => x.rank), g.config, g.config.startingTotal);
  const outcome = faceDownOutcome(total, g.config.threshold);
  g.outcome = outcome;
  // Points go to EVERY player equally so the result never singles out the murderer.
  const pts = outcome === 'investigators' ? g.config.investigatorWinPoints : g.config.murdererWinPoints;
  for (const p of s.players) setScore(s, now, { playerId: p.id, points: pts, reason: `Face Down: ${outcome === 'investigators' ? 'investigators win' : 'murderer wins'}`, gameKey: 'facedown', kind: 'game', ref: `facedown:${p.id}` });
  if (outcome === 'murderer') announce(s, now, 'THE MURDERER WINS.', `Final total ${total}. The trail goes cold — for now.`, 'critical', 'alert');
  else announce(s, now, 'THE INVESTIGATORS WIN.', `Final total ${total}. The net is closing.`, 'info', 'reveal');
  send(s, now, { kind: 'system', to: null, subject: 'Face Down resolved', body: `Final total: ${total}. ${outcome === 'murderer' ? 'The murderer wins this round.' : 'The investigators win this round.'}` });
  audit(c, 'Face Down resolved', `${total} → ${outcome}`);
  return { total, outcome };
};

// ===== Game 4: Poison Auction =====
H['auction.open'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  const g = s.games.auction;
  if (g.status !== 'live') fail('Start the auction first.');
  if (g.lot) fail('A lot is already open.');
  const env = g.config.envelopes.find((x) => x.id === c.p.envelopeId) ?? fail('Unknown envelope.');
  if (g.sold[env.id]?.playerId) fail('Envelope already sold.');
  delete g.sold[env.id];
  g.bids = g.bids.filter((b) => b.envelopeId !== env.id);
  g.lot = { envelopeId: env.id, openedAt: now, endsAt: g.config.lotSec ? now + g.config.lotSec * 1000 : null, pausedRemainingMs: null };
  if (s.event.status === 'paused') freezeTimer(g.lot, now);
  announce(s, now, `NOW BIDDING: ${env.label.toUpperCase()}`, env.teaser, 'alert', 'alert');
  audit(c, 'Auction lot opened', env.label);
};
H['auction.bid'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'auction');
  const lot = g.lot ?? fail('No envelope is open for bidding.');
  if (lot.endsAt && c.now > lot.endsAt) fail('Bidding has closed for this envelope.');
  const amount = Math.trunc(num(c.p, 'amount'));
  const lotBids = g.bids.filter((b) => b.envelopeId === lot.envelopeId);
  const high = lotBids.reduce<(typeof lotBids)[number] | null>((a, b) => (!a || b.amount > a.amount ? b : a), null);
  if (high?.playerId === m.id) fail('You already hold the highest bid.');
  const min = high ? high.amount + g.config.minIncrement : Math.max(1, g.config.minIncrement);
  if (amount < min) fail(`Minimum bid is ${min}.`);
  const avail = credits(c.s, m.id);
  if (amount > avail) fail(`Insufficient credits. You have ${avail}.`);
  g.bids.push({ id: uid('bid'), envelopeId: lot.envelopeId, playerId: m.id, amount, at: c.now });
  // Anti-snipe: a late bid extends the lot to at least 10 seconds.
  if (lot.endsAt && lot.endsAt - c.now < 10_000) lot.endsAt = c.now + 10_000;
  return { ok: true };
};
H['auction.hammer'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  const g = s.games.auction;
  const lot = g.lot ?? fail('No open lot.');
  const env = g.config.envelopes.find((x) => x.id === lot.envelopeId)!;
  const lotBids = g.bids.filter((b) => b.envelopeId === lot.envelopeId).sort((a, b) => b.amount - a.amount || a.at - b.at);
  // Highest bid that the bidder can still afford wins (credits may have been spent on another lot meanwhile).
  const win = lotBids.find((b) => b.amount <= credits(s, b.playerId)) ?? null;
  g.lot = null;
  if (!win) {
    g.sold[env.id] = { playerId: null, price: 0, at: now };
    announce(s, now, 'NO SALE.', `${env.label} returns to the vault.`, 'info', 'chime');
    audit(c, 'Auction: no sale', env.label);
    return { winner: null };
  }
  g.sold[env.id] = { playerId: win.playerId, price: win.amount, at: now };
  const r = applyReward(s, now, win.playerId, env.reward, 'auction', `auction:${env.id}`);
  send(s, now, {
    kind: 'private',
    to: win.playerId,
    from: 'CASE 1225 // AUCTION HOUSE',
    subject: `Envelope opened: ${env.label}`,
    body: `${r.text}${r.evidence ? `\n\nAdded to your locker: ${r.evidence}` : ''}${r.points ? `\n\nPoints: ${r.points > 0 ? '+' : ''}${r.points}` : ''}`,
    classification: 'SECRET',
  });
  announce(s, now, `SOLD — ${nameOf(s, win.playerId).toUpperCase()}`, `${env.label} for ${win.amount} credits. Contents are classified.`, 'alert', 'reveal');
  audit(c, 'Auction: sold', `${env.label} → ${nameOf(s, win.playerId)} @ ${win.amount}`);
  return { winner: win.playerId, amount: win.amount };
};
H['auction.cancel'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.auction;
  if (!g.lot) fail('No open lot.');
  g.bids = g.bids.filter((b) => b.envelopeId !== g.lot!.envelopeId);
  g.lot = null;
  audit(c, 'Auction lot cancelled');
};

// ===== Game 5: Christmas Wire =====
H['wire.pairs'] = (c) => {
  requireAdmin(c);
  makeWirePairs(c.s);
  audit(c, 'Christmas Wire pairs generated');
};
H['wire.answer'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'wire');
  const pair = g.pairs.find((x) => x.receiverId === m.id) ?? fail('You have no incoming wire.');
  if (g.answers[m.id]) fail('You have already submitted.');
  const msg = g.config.messages.find((x) => x.id === pair.messageId)!;
  const text = str(c.p, 'text', 200);
  if (!text.trim()) fail('Type the message you received.');
  const correct = phraseMatches(text, msg.text, msg.accepted);
  g.answers[m.id] = { text, correct, at: c.now, overridden: false };
  scoreWire(c.s, c.now, pair.senderId, m.id, correct);
  return { correct };
};
function scoreWire(s: CaseState, now: number, senderId: string, receiverId: string, correct: boolean) {
  const g = s.games.wire;
  setScore(s, now, { playerId: receiverId, points: correct ? g.config.receiverPoints : 0, reason: 'Christmas Wire: message decoded', gameKey: 'wire', kind: 'game', ref: `wire:recv:${receiverId}` });
  setScore(s, now, { playerId: senderId, points: correct ? g.config.senderPoints : 0, reason: 'Christmas Wire: message delivered', gameKey: 'wire', kind: 'game', ref: `wire:send:${senderId}` });
}
H['wire.override'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.wire;
  const rid = str(c.p, 'receiverId');
  const pair = g.pairs.find((x) => x.receiverId === rid) ?? fail('No such pair.');
  const a = (g.answers[rid] ??= { text: '(marked by Chief Investigator)', correct: false, at: c.now, overridden: true });
  a.correct = !!c.p.correct;
  a.overridden = true;
  scoreWire(c.s, c.now, pair.senderId, rid, a.correct);
  audit(c, 'Christmas Wire override', `${nameOf(c.s, rid)} → ${a.correct ? 'correct' : 'incorrect'}`);
};

// ===== Game 6: Booby-Trapped Present =====
H['presents.pick'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'presents');
  const n = Math.trunc(num(c.p, 'number', -1));
  const present = g.config.presents.find((x) => x.number === n) ?? fail('No such present.');
  const mine = g.picks.filter((x) => x.playerId === m.id).length;
  if (mine >= g.config.picksPerPlayer) fail('You have already opened your present.');
  if (present.unique && g.picks.some((x) => x.number === n)) fail('That present has already been claimed.');
  if (g.picks.some((x) => x.number === n && x.playerId === m.id)) fail('You already opened this one.');
  g.picks.push({ number: n, playerId: m.id, at: c.now });
  const r = applyReward(c.s, c.now, m.id, present.reward, 'presents', `presents:${m.id}:${n}`);
  cue(c.s, 'chime');
  return { reward: r };
};

// ===== Game 7: Evidence Exchange =====
H['exchange.offer'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'exchange');
  const to = player(c.s, str(c.p, 'toId'));
  if (to.id === m.id) fail('You cannot trade with yourself.');
  const e = evidence(c.s, str(c.p, 'evidenceId'));
  if (!holds(e, m.id)) fail('You can only offer evidence you personally hold.');
  if (g.offers.some((o) => o.status === 'pending' && o.fromId === m.id && o.toId === to.id)) fail('You already have a pending offer with this investigator.');
  g.offers.push({ id: uid('trade'), fromId: m.id, toId: to.id, offerEvidenceId: e.id, returnEvidenceId: null, note: str(c.p, 'note', 200), status: 'pending', at: c.now, resolvedAt: null });
  send(c.s, c.now, { kind: 'system', to: to.id, subject: `Exchange proposal from ${m.name}`, body: `${m.name} is offering ${e.code}. Review it in Operations → Evidence Exchange.` });
};
H['exchange.respond'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'exchange');
  const o = g.offers.find((x) => x.id === c.p.offerId) ?? fail('Offer not found.');
  if (o.toId !== m.id) fail('This offer is not addressed to you.', 'forbidden');
  if (o.status !== 'pending') fail('Offer is no longer pending.');
  o.resolvedAt = c.now;
  if (!c.p.accept) {
    o.status = 'declined';
    send(c.s, c.now, { kind: 'system', to: o.fromId, subject: 'Exchange declined', body: `${m.name} declined your offer.` });
    return { status: 'declined' };
  }
  if (c.p.evidenceId) {
    const ret = evidence(c.s, String(c.p.evidenceId));
    if (!holds(ret, m.id)) fail('You can only give evidence you personally hold.');
    o.returnEvidenceId = ret.id;
    grant(c.s, ret.id, o.fromId);
  }
  grant(c.s, o.offerEvidenceId, m.id);
  o.status = 'accepted';
  for (const pid of [o.fromId, o.toId]) {
    const done = g.offers.filter((x) => x.status === 'accepted' && (x.fromId === pid || x.toId === pid)).length;
    if (done <= g.config.maxScoredTrades) setScore(c.s, c.now, { playerId: pid, points: g.config.tradePoints, reason: 'Evidence Exchange: trade completed', gameKey: 'exchange', kind: 'game', ref: `exchange:${o.id}:${pid}` });
  }
  send(c.s, c.now, { kind: 'system', to: o.fromId, subject: 'Exchange completed', body: `${m.name} accepted your offer${o.returnEvidenceId ? ' and sent evidence in return' : ''}.` });
  return { status: 'accepted' };
};
H['exchange.cancel'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'exchange');
  const o = g.offers.find((x) => x.id === c.p.offerId && x.fromId === m.id) ?? fail('Offer not found.');
  if (o.status !== 'pending') fail('Offer is no longer pending.');
  o.status = 'cancelled';
  o.resolvedAt = c.now;
};

// ===== Game 8: The Memory of a Witness =====
H['witness.play'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'witness');
  if (g.config.playback !== 'phones') fail('The statement will be played on the main screen.');
  const used = g.plays[m.id] ?? 0;
  if (used >= Math.max(1, g.config.maxPlays)) fail('You have already heard the statement.');
  g.plays[m.id] = used + 1;
  // The statement is returned ONLY in this response, never in the persistent view.
  return { text: g.config.statement, audioUrl: g.config.audioUrl, rate: g.config.voiceRate, witnessName: g.config.witnessName };
};
H['witness.tvplay'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.witness;
  if (g.status !== 'live') fail('Start the operation first.');
  g.tvPlayedAt = c.now;
  c.s.display.scene = 'witness';
  cue(c.s, null);
  audit(c, 'Witness statement played on TV');
};
H['witness.questions'] = (c) => {
  requireAdmin(c);
  const g = c.s.games.witness;
  g.questionsOpen = c.p.open !== false;
  if (g.questionsOpen && c.s.display.scene === 'witness') c.s.display.scene = 'auto';
  if (g.questionsOpen) send(c.s, c.now, { kind: 'system', to: null, subject: 'Witness questions open', body: 'Answer from memory in Operations → The Memory of a Witness.' });
  audit(c, g.questionsOpen ? 'Witness questions opened' : 'Witness questions closed');
};
H['witness.submit'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'witness');
  const canAnswer = g.questionsOpen || (g.config.playback === 'phones' && (g.plays[m.id] ?? 0) > 0);
  if (!canAnswer) fail('Questions are not open yet.');
  if (g.answers[m.id]) fail('Answers already submitted.');
  const given: Record<string, string> = {};
  let points = 0;
  let correct = 0;
  for (const q of g.config.questions) {
    const a = str(c.p.answers ?? {}, q.id, 200);
    given[q.id] = a;
    const ok = q.kind === 'mc' ? normalize(a) === normalize(q.answer) : answerMatches(a, q.answer, q.accepted);
    if (ok) {
      correct++;
      points += q.points;
    }
  }
  g.answers[m.id] = { answers: given, points, correct, at: c.now };
  setScore(c.s, c.now, { playerId: m.id, points, reason: `Witness: ${correct}/${g.config.questions.length} correct`, gameKey: 'witness', kind: 'game', ref: `witness:${m.id}` });
  return { submitted: true };
};

// ===== Game 9: Final Lockdown =====
H['lockdown.answer'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'lockdown');
  const pr = (g.progress[m.id] ??= { stage: 0, attempts: 0, finishedAt: null });
  const stage = g.config.stages[pr.stage] ?? fail('All locks are open — enter the final password.');
  pr.attempts++;
  if (!answerMatches(str(c.p, 'answer', 200), stage.answer, stage.accepted)) return { correct: false };
  setScore(c.s, c.now, { playerId: m.id, points: g.config.stagePoints, reason: `Final Lockdown: lock ${pr.stage + 1} opened`, gameKey: 'lockdown', kind: 'game', ref: `lockdown:${m.id}:stage${pr.stage}` });
  pr.stage++;
  return { correct: true, fragment: stage.fragment };
};
H['lockdown.final'] = (c) => {
  const m = me(c);
  const { s, now } = c;
  const g = liveGame(c, 'lockdown');
  const pr = g.progress[m.id] ?? fail('Solve the locks first.');
  if (pr.stage < g.config.stages.length) fail('Solve every lock first.');
  if (pr.finishedAt) fail('Vault already opened.');
  if (compact(str(c.p, 'password', 200)) !== compact(g.config.finalPassword)) {
    pr.attempts++;
    return { correct: false };
  }
  pr.finishedAt = now;
  setScore(s, now, { playerId: m.id, points: g.config.completionPoints, reason: 'Final Lockdown: vault opened', gameKey: 'lockdown', kind: 'game', ref: `lockdown:${m.id}:final` });
  let first = false;
  if (!g.firstSolverId) {
    first = true;
    g.firstSolverId = m.id;
    setScore(s, now, { playerId: m.id, points: Math.round(g.config.firstBonus * g.bonusMultiplier), reason: 'Final Lockdown: first to breach the vault', gameKey: 'lockdown', kind: 'bonus', ref: `lockdown:${m.id}:first` });
    announce(s, now, 'THE VAULT HAS BEEN BREACHED.', `${m.name.toUpperCase()} WAS FIRST THROUGH THE FINAL LOCKDOWN.`, 'critical', 'reveal');
    send(s, now, { kind: 'system', to: null, subject: 'Vault breached', body: `${m.name} was first to open the vault. The others can still finish for points.` });
  }
  return { correct: true, first };
};

// ===== Game 10: Final Verdict =====
H['verdict.submit'] = (c) => {
  const m = me(c);
  const g = liveGame(c, 'verdict');
  if (g.locked) fail('Verdicts are locked.');
  if (g.submissions[m.id]) fail('Your verdict is already locked in.');
  const suspectId = player(c.s, str(c.p, 'suspectId')).id;
  // v2: only the suspect is required; "motive" holds the player's one-line hunch.
  const fields = { motive: str(c.p, 'motive', 600), method: str(c.p, 'method', 600), evidence: str(c.p, 'evidence', 600), timeline: str(c.p, 'timeline', 600) };
  g.submissions[m.id] = { suspectId, ...fields, at: c.now, qualityPoints: null };
  send(c.s, c.now, { kind: 'system', to: m.id, subject: 'Verdict locked', body: 'Your accusation has been sealed. Await the Grand Reveal.' });
  return { locked: true };
};
H['verdict.lock'] = (c) => {
  requireAdmin(c);
  c.s.games.verdict.locked = c.p.locked !== false;
  if (c.s.games.verdict.locked) announce(c.s, c.now, 'VERDICTS ARE SEALED.', 'No further accusations will be accepted.', 'critical', 'alert');
  audit(c, c.s.games.verdict.locked ? 'Verdicts locked' : 'Verdicts unlocked');
};
H['verdict.quality'] = (c) => {
  requireAdmin(c);
  const pid = player(c.s, str(c.p, 'playerId')).id;
  const sub = c.s.games.verdict.submissions[pid] ?? fail('No verdict from this player.');
  sub.qualityPoints = Math.trunc(num(c.p, 'points'));
  setScore(c.s, c.now, { playerId: pid, points: sub.qualityPoints, reason: 'Final Verdict: reasoning quality', gameKey: 'verdict', kind: 'game', ref: `verdict:quality:${pid}` });
  audit(c, 'Verdict scored', `${nameOf(c.s, pid)} ${sub.qualityPoints}`);
};

// ===== Grand Reveal =====
H['reveal.trigger'] = (c) => {
  requireAdmin(c);
  const { s, now } = c;
  s.story.revealed = true;
  s.story.revealedAt = now;
  s.games.verdict.locked = true;
  // Separate, configurable deduction bonus for naming the right suspect.
  for (const [pid, sub] of Object.entries(s.games.verdict.submissions)) {
    setScore(s, now, { playerId: pid, points: sub.suspectId === s.story.murdererId ? s.games.verdict.config.deductionBonus : 0, reason: 'Correct accusation', gameKey: 'verdict', kind: 'deduction', ref: `verdict:deduction:${pid}` });
  }
  s.display.scene = 'reveal';
  s.display.revealStep = 0;
  cue(s, 'reveal');
  send(s, now, { kind: 'system', to: null, subject: 'CASE CLOSED', body: 'The truth has been uncovered. Look to the main screen.', classification: 'TOP SECRET' });
  audit(c, 'GRAND REVEAL triggered');
};
H['reveal.step'] = (c) => {
  requireAdmin(c);
  if (!c.s.story.revealed) fail('Trigger the reveal first.');
  c.s.display.scene = 'reveal';
  c.s.display.revealStep = Math.max(0, Math.min(3, Math.trunc(num(c.p, 'step'))));
  cue(c.s, 'reveal');
  audit(c, 'Reveal step', String(c.s.display.revealStep));
};
H['reveal.undo'] = (c) => {
  requireAdmin(c);
  c.s.story.revealed = false;
  c.s.story.revealedAt = null;
  removeScoreRef(c.s, 'verdict:deduction:');
  c.s.display.scene = 'auto';
  audit(c, 'Reveal withdrawn (rehearsal)');
};

// ===== Murderer sabotage =====
H['sabotage.config'] = (c) => {
  requireAdmin(c);
  const sb = c.s.sabotage;
  if (c.p.tokens !== undefined) sb.tokens = Math.max(0, Math.trunc(num(c.p, 'tokens')));
  if (Array.isArray(c.p.actions)) {
    sb.actions = c.p.actions.map((a: any) => ({
      id: a.id || uid('sab'),
      title: str(a, 'title', 80) || 'Sabotage',
      instructions: str(a, 'instructions', 1000),
      effect: ['none', 'anon_tip', 'lockdown_bonus_cut'].includes(a.effect) ? a.effect : 'none',
      gameKey: GAME_KEYS.includes(a.gameKey) ? a.gameKey : null,
      limit: Math.max(0, Math.trunc(num(a, 'limit', 1))),
      enabled: !!a.enabled,
      tips: Array.isArray(a.tips) ? a.tips.map((t: unknown) => String(t).slice(0, 300)).filter(Boolean) : [],
    }));
  }
  audit(c, 'Sabotage configuration edited');
};
H['sabotage.window'] = (c) => {
  requireAdmin(c);
  const w = c.s.sabotage.window;
  w.open = !!c.p.open;
  w.note = str(c.p, 'note', 300);
  w.openedAt = w.open ? c.now : null;
  if (w.open) send(c.s, c.now, { kind: 'private', to: c.s.story.murdererId, from: 'UNKNOWN SENDER', subject: 'Window of opportunity', body: w.note || 'An opportunity has opened. Check your Black File discreetly.', classification: 'TOP SECRET' });
  audit(c, w.open ? 'Sabotage window opened' : 'Sabotage window closed', w.note);
};
H['sabotage.ack'] = (c) => {
  requireAdmin(c);
  const l = c.s.sabotage.log.find((x) => x.id === c.p.logId);
  if (l) l.acknowledged = true;
};

export function sabotageAvailability(s: CaseState) {
  const sb = s.sabotage;
  const usedTotal = sb.log.length;
  return sb.actions.map((a) => {
    const used = sb.log.filter((l) => l.actionId === a.id).length;
    const gameLive = !!a.gameKey && s.games[a.gameKey].status === 'live';
    const available = a.enabled && !s.story.revealed && usedTotal < sb.tokens && used < a.limit && (sb.window.open || gameLive);
    return { ...a, used, available };
  });
}

H['sabotage.use'] = (c) => {
  const m = me(c);
  const { s, now } = c;
  // Deliberately generic error: a non-murderer probing this endpoint learns nothing.
  if (m.id !== s.story.murdererId) fail('Not available.', 'forbidden');
  if (s.event.status === 'paused') fail('The investigation is paused.');
  const a = sabotageAvailability(s).find((x) => x.id === c.p.actionId) ?? fail('Not available.');
  if (!a.available) fail('This action is not available right now.');
  let detail = str(c.p, 'note', 300);
  if (a.effect === 'anon_tip') {
    const tip = a.tips[Math.trunc(num(c.p, 'tipIndex', -1))] ?? fail('Choose an approved tip.');
    send(s, now, { kind: 'system', to: null, from: 'ANONYMOUS SOURCE', subject: 'Unverified tip received', body: tip, classification: 'RESTRICTED' });
    detail = `Tip sent: ${tip}`;
  }
  if (a.effect === 'lockdown_bonus_cut') s.games.lockdown.bonusMultiplier = 0.5;
  const stage = s.stages[s.event.stageIndex]?.title ?? '';
  s.sabotage.log.push({ id: uid('sab'), actionId: a.id, at: now, note: detail, stageTitle: stage, acknowledged: false });
  return { ok: true };
};

// ===== Augmented reality markers =====
/** Accepts a raw code ("STAR"), "CASE1225:STAR" or a URL ending in /ar/STAR. */
export function parseArCode(raw: string): string {
  const t = String(raw ?? '').trim();
  const m = t.match(/\/ar\/([A-Za-z0-9_-]+)\/?$/) ?? t.match(/^CASE1225:([A-Za-z0-9_-]+)$/i);
  return (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

H['ar.scan'] = (c) => {
  const m = me(c);
  const { s, now } = c;
  const code = parseArCode(str(c.p, 'code', 300));
  const mk = s.ar.markers.find((x) => x.code === code);
  if (!mk) fail('That marker is not part of CASE 1225.');
  if (mk.kind !== 'practice' && !s.ar.enabled) fail('The Discover experiences have not opened yet.');
  if (!mk.active) fail('This marker is still asleep. Try again later in the evening.');
  const list = (s.ar.finds[m.id] ??= []);
  const first = !list.some((f) => f.markerId === mk.id);
  if (first) list.push({ markerId: mk.id, at: now });
  if (first && mk.points) setScore(s, now, { playerId: m.id, points: mk.points, reason: `Discovered: ${mk.title}`, gameKey: null, kind: 'bonus', ref: `ar:${m.id}:${mk.id}` });
  const ev = grant(s, mk.evidenceId, m.id);
  const hidden = s.ar.markers.filter((x) => x.kind === 'hidden');
  const huntFound = hidden.filter((h) => list.some((f) => f.markerId === h.id)).length;
  const huntComplete = mk.kind === 'hidden' && first && hidden.length > 0 && huntFound === hidden.length;
  if (huntComplete && s.ar.huntBonus) setScore(s, now, { playerId: m.id, points: s.ar.huntBonus, reason: 'Found every hidden ornament', gameKey: null, kind: 'bonus', ref: `ar:${m.id}:hunt` });
  return {
    id: mk.id,
    title: mk.title,
    kind: mk.kind,
    message: mk.message,
    speaker: mk.speaker,
    first,
    points: first ? mk.points : 0,
    clue: ev ? `${ev.title}` : null,
    huntFound,
    huntTotal: hidden.length,
    huntComplete,
    huntBonus: huntComplete ? s.ar.huntBonus : 0,
  };
};
H['ar.config'] = (c) => {
  requireAdmin(c);
  const ar = c.s.ar;
  if (c.p.enabled !== undefined) ar.enabled = !!c.p.enabled;
  if (c.p.huntBonus !== undefined) ar.huntBonus = Math.max(0, Math.trunc(num(c.p, 'huntBonus')));
  if (Array.isArray(c.p.markers)) {
    const seen = new Set<string>();
    ar.markers = c.p.markers.map((x: any) => {
      const code = parseArCode(str(x, 'code', 24)) || uid('M').toUpperCase().slice(0, 8);
      if (seen.has(code)) fail(`Duplicate marker code: ${code}`);
      seen.add(code);
      return {
        id: x.id || uid('ar'),
        code,
        title: str(x, 'title', 80) || 'Marker',
        hint: str(x, 'hint', 200),
        kind: ['practice', 'clue', 'hidden', 'present', 'character', 'finale'].includes(x.kind) ? x.kind : 'clue',
        active: !!x.active,
        message: str(x, 'message', 1200),
        speaker: str(x, 'speaker', 60),
        points: Math.max(0, Math.trunc(num(x, 'points'))),
        evidenceId: x.evidenceId && c.s.evidence.some((e) => e.id === x.evidenceId) ? x.evidenceId : null,
      };
    });
  }
  audit(c, 'AR configuration edited', `${ar.markers.length} markers · ${ar.enabled ? 'open' : 'closed'}`);
};
H['ar.toggle'] = (c) => {
  requireAdmin(c);
  const mk = c.s.ar.markers.find((x) => x.id === c.p.id) ?? fail('Unknown marker.');
  mk.active = c.p.active !== false;
  if (mk.active && mk.kind === 'finale') announce(c.s, c.now, 'ONE LAST SURPRISE…', 'Open Discover and scan the final marker.', 'festive', 'reveal');
  audit(c, mk.active ? 'AR marker woken' : 'AR marker put to sleep', mk.title);
};
H['ar.reset'] = (c) => {
  requireAdmin(c);
  c.s.ar.finds = {};
  removeScoreRef(c.s, 'ar:');
  audit(c, 'AR finds reset');
};

// ===== PINs (admin only) =====
H['auth.setPin'] = (c) => {
  requireAdmin(c);
  ensureAuth(c.s);
  const id = str(c.p, 'id').toLowerCase();
  if (id !== ADMIN_ID && !c.s.players.some((p) => p.id === id)) fail('Unknown person.');
  const pin = str(c.p, 'pin', 4);
  if (!/^\d{4}$/.test(pin)) fail('A PIN must be exactly 4 digits.');
  c.s.auth.pins[id] = pin;
  c.s.auth.versions[id] = (c.s.auth.versions[id] ?? 0) + 1; // signs out that person's old sessions
  delete c.s.auth.fails[id];
  audit(c, 'PIN changed', id === ADMIN_ID ? 'Host' : nameOf(c.s, id)); // never log the PIN itself
};
H['auth.randomizePlayers'] = (c) => {
  requireAdmin(c);
  ensureAuth(c.s);
  for (const p of c.s.players) {
    c.s.auth.pins[p.id] = randomPin();
    c.s.auth.versions[p.id] = (c.s.auth.versions[p.id] ?? 0) + 1;
  }
  c.s.auth.fails = {};
  audit(c, 'All guest PINs regenerated');
};
H['auth.setAll'] = (c) => {
  requireAdmin(c);
  ensureAuth(c.s);
  const pin = str(c.p, 'pin', 4);
  if (!/^\d{4}$/.test(pin)) fail('A PIN must be exactly 4 digits.');
  const ids = [...c.s.players.map((p) => p.id), ...(c.p.includeHost ? [ADMIN_ID] : [])];
  for (const id of ids) {
    c.s.auth.pins[id] = pin;
    c.s.auth.versions[id] = (c.s.auth.versions[id] ?? 0) + 1;
  }
  c.s.auth.fails = {};
  audit(c, 'Shared PIN set', c.p.includeHost ? 'everyone incl. host' : 'all guests'); // never log the PIN itself
};
H['auth.unlock'] = (c) => {
  requireAdmin(c);
  ensureAuth(c.s);
  c.s.auth.fails = {};
  audit(c, 'PIN lockouts cleared');
};

// ---------------------------------------------------------------- entry point

export function applyAction(state: CaseState, actor: Actor, type: string, payload: P, now: number): ActionOutcome {
  const h = H[type];
  if (!h) fail(`Unknown action: ${type}`);
  if (actor.role === 'display') fail('The display is read-only.', 'forbidden');
  const s = clone(state);
  const result = h({ s, actor, p: payload ?? {}, now });
  return { state: s, result: result ?? { ok: true } };
}
