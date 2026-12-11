/**
 * Role-specific projections of the case document. THIS IS THE SECURITY BOUNDARY.
 *
 * - playerView: only the requesting player's own private data, only evidence they may see,
 *   no answers, no murderer identity (except the murderer's own "black file"), no sabotage
 *   data for anyone else. The story solution appears ONLY after the admin triggers the reveal.
 * - displayView: public information only — safe for an unauthenticated TV.
 * - adminView: everything.
 * Every field is copied explicitly (allow-list), never spread from the source objects.
 */
import { evidenceVisibleTo, sabotageAvailability } from './actions.ts';
import { encode, playerShift } from './cipher.ts';
import { cardValue, faceDownTotal } from './facedown.ts';
import { GAME_INFO } from './gameinfo.ts';
import { gameTop, leaderboard, type LeaderRow } from './scoring.ts';
import type {
  AceMode,
  Announcement,
  CardRank,
  CaseState,
  Classification,
  DisplayScene,
  EvidenceItem,
  EventState,
  GameKey,
  Message,
  RewardType,
  ScoreEntry,
  SuspectStatus,
  Timer,
  VerdictSubmission,
  WitnessQuestion,
  LockdownStage,
  SabotageAction,
} from './types.ts';
import { GAME_KEYS } from './types.ts';
import { memoryAssetVisible, partyDisplayView, partyPlayerView, type PartyDisplayView, type PartyPlayerView } from './party.ts';

export type { LeaderRow };

export interface PublicStage {
  id: string;
  title: string;
  kind: string;
  gameKey: GameKey | null;
  plannedStart: string;
  durationMin: number;
  tvHeadline: string;
  tvSub: string;
  mission: string;
}
export interface PublicPlayer {
  id: string;
  name: string;
  detectiveId: string;
}
export interface PublicSuspect extends PublicPlayer {
  bio: string;
  whereabouts: string;
  relationship: string;
  timeline: string;
  status: SuspectStatus;
  photoAssetId: string | null;
}
export interface PlayerEvidence {
  id: string;
  code: string;
  title: string;
  type: string;
  classification: Classification;
  description: string;
  body: string;
  discoveredAt: string;
  status: 'released' | 'archived' | 'locked';
  releasedAt: number | null;
  suspectIds: string[];
  gameKey: GameKey | null;
  imageAssetId: string | null;
  audioUrl: string | null;
  viewed: boolean;
  personal: boolean; // held privately (reward/fragment) rather than public
}
export interface GameCommon {
  key: GameKey;
  status: 'locked' | 'live' | 'closed';
  startedAt: number | null;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  resultsPublished: boolean;
  timeLimitSec: number;
}
export interface RewardView {
  type: RewardType;
  text: string;
  points: number;
  evidence: string | null;
}

export interface PlayerGames {
  blackout: GameCommon & {
    phase: 'memorize' | 'answer';
    objects: string[] | null;
    showObjectsOnPhones: boolean;
    pointsPerCorrect: number;
    wrongPenalty: number;
    mine: { picks: string[]; correct: number; wrong: number; points: number } | null;
    answerKey: { object: string; change: string; note: string }[] | null;
  };
  deadmans: GameCommon & {
    ciphertext: string | null;
    cipher: string;
    hints: string[];
    hintsTotal: number;
    hintCost: number;
    basePoints: number;
    speedBonusMax: number;
    attempts: number;
    maxAttempts: number;
    solved: boolean;
    points: number;
  };
  facedown: GameCommon & {
    aceMode: AceMode;
    aceCustom: number;
    startingTotal: number;
    threshold: number;
    investigatorWinPoints: number;
    murdererWinPoints: number;
    cards: { id: string; rank: CardRank; value: number; by: string | null }[];
    total: number;
    outcome: 'murderer' | 'investigators' | null;
  };
  auction: GameCommon & {
    credits: number;
    startingCredits: number;
    minIncrement: number;
    lot: { envelopeId: string; label: string; teaser: string; endsAt: number | null; pausedRemainingMs: number | null; high: { amount: number; name: string; mine: boolean } | null; bids: { name: string; amount: number; at: number }[] } | null;
    envelopes: { id: string; label: string; teaser: string; status: 'available' | 'sold' | 'passed'; winner: string | null; price: number | null }[];
    won: { envelopeId: string; label: string; price: number }[];
  };
  wire: GameCommon & {
    rules: string;
    senderPoints: number;
    receiverPoints: number;
    sending: { toName: string; text: string; restricted: string[] } | null;
    receiving: { fromName: string; submitted: { text: string; correct: boolean } | null } | null;
  };
  presents: GameCommon & {
    picksPerPlayer: number;
    presents: { number: number; taken: boolean; mine: boolean }[];
    myPicks: { number: number; reward: RewardView }[];
  };
  exchange: GameCommon & {
    tradePoints: number;
    fragmentId: string | null;
    holdings: { id: string; code: string; title: string }[];
    incoming: { id: string; fromName: string; offer: { code: string; title: string }; note: string; at: number }[];
    outgoing: { id: string; toName: string; offer: { code: string; title: string }; note: string; status: string; at: number }[];
    history: { id: string; with: string; direction: 'sent' | 'received'; status: string; at: number }[];
  };
  witness: GameCommon & {
    playback: 'phones' | 'tv';
    witnessName: string;
    maxPlays: number;
    playsUsed: number;
    hasAudio: boolean;
    questionsOpen: boolean;
    questions: { id: string; kind: 'mc' | 'short'; prompt: string; options: string[]; points: number }[] | null;
    mine: { answers: Record<string, string>; points: number; correct: number } | null;
    answerKey: Record<string, string> | null;
  };
  lockdown: GameCommon & {
    stagePoints: number;
    completionPoints: number;
    firstBonus: number;
    stages: { id: string; kind: LockdownStage['kind']; title: string; prompt: string | null; solved: boolean; fragment: string | null }[];
    current: number;
    finalReady: boolean;
    finished: boolean;
    firstSolver: string | null;
  };
  verdict: GameCommon & {
    locked: boolean;
    deductionBonus: number;
    mine: VerdictSubmission | null;
  };
}

export interface BlackFile {
  brief: string;
  tokens: number;
  tokensUsed: number;
  window: { open: boolean; note: string };
  actions: (Pick<SabotageAction, 'id' | 'title' | 'instructions' | 'effect' | 'gameKey' | 'limit' | 'tips'> & { used: number; available: boolean })[];
  log: { id: string; title: string; at: number; note: string }[];
}

export interface RevealView {
  murdererId: string;
  murdererName: string;
  victim: string;
  motive: string;
  method: string;
  solution: string;
  keyEvidence: { code: string; title: string }[];
  correctAccusers: string[];
  top: LeaderRow[];
}

export interface PlayerAr {
  enabled: boolean;
  huntBonus: number;
  huntFound: number;
  huntTotal: number;
  markers: { id: string; title: string; hint: string; kind: string; active: boolean; found: boolean; foundAt: number | null; message: string | null; speaker: string | null; points: number }[];
}

export interface PlayerView {
  role: 'player';
  serverNow: number;
  caseTitle: string;
  victim: string;
  briefing: string;
  me: PublicPlayer;
  blackFile: BlackFile | null;
  event: EventState;
  timer: Timer;
  stages: PublicStage[];
  players: PublicPlayer[];
  suspects: PublicSuspect[];
  evidence: PlayerEvidence[];
  lockedEvidenceCount: number;
  messages: Message[];
  readIds: string[];
  notes: { general: string; evidence: Record<string, string> };
  games: PlayerGames;
  score: { total: number; rank: number; of: number; entries: ScoreEntry[] };
  leaderboard: LeaderRow[] | null;
  reveal: RevealView | null;
  ar: PlayerAr;
  party: PartyPlayerView;
}

export interface DisplayView {
  role: 'display';
  serverNow: number;
  caseTitle: string;
  victim: string;
  event: EventState;
  timer: Timer;
  stages: PublicStage[];
  scene: DisplayScene;
  announcement: Announcement | null;
  cue: { id: string; sound: 'chime' | 'alert' | 'reveal' | null } | null;
  revealStep: number;
  leaderboard: LeaderRow[] | null;
  evidence: { code: string; title: string; classification: Classification; description: string; type: string; imageAssetId: string | null } | null;
  results: { key: GameKey; title: string; top: { name: string; points: number }[]; note: string } | null;
  games: Record<GameKey, { status: string; endsAt: number | null; pausedRemainingMs: number | null }>;
  facedown: { cards: { rank: CardRank; value: number }[]; total: number; outcome: 'murderer' | 'investigators' | null; threshold: number } | null;
  auction: { label: string; teaser: string; endsAt: number | null; pausedRemainingMs: number | null; high: { amount: number; name: string } | null; bidCount: number } | null;
  presentsClaimed: { number: number; name: string; outcome: string | null }[] | null;
  witness: { text: string; audioUrl: string | null; rate: number; playedAt: number | null; witnessName: string } | null;
  lockdownFirst: string | null;
  verdictCount: number;
  reveal: RevealView | null;
  ar: { enabled: boolean; totalFinds: number; huntTotal: number; huntCompleted: number };
  party: PartyDisplayView;
}

export interface AdminView {
  role: 'admin';
  serverNow: number;
  state: CaseState;
  leaderboard: LeaderRow[];
  presence: Record<string, number>;
  sabotage: ReturnType<typeof sabotageAvailability>;
}

// ------------------------------------------------------------------ builders

const pubStage = (s: CaseState): PublicStage[] =>
  s.stages.map((x) => ({ id: x.id, title: x.title, kind: x.kind, gameKey: x.gameKey, plannedStart: x.plannedStart, durationMin: x.durationMin, tvHeadline: x.tvHeadline, tvSub: x.tvSub, mission: x.mission }));
const pubPlayers = (s: CaseState): PublicPlayer[] => s.players.map((p) => ({ id: p.id, name: p.name, detectiveId: p.detectiveId }));
const nameOf = (s: CaseState, id: string | null | undefined) => (id ? s.players.find((p) => p.id === id)?.name ?? '—' : '—');
const common = (s: CaseState, key: GameKey): GameCommon => {
  const g = s.games[key];
  return { key, status: g.status, startedAt: g.startedAt, endsAt: g.endsAt, pausedRemainingMs: g.pausedRemainingMs, resultsPublished: g.resultsPublished, timeLimitSec: g.timeLimitSec };
};

function revealView(s: CaseState): RevealView | null {
  if (!s.story.revealed) return null;
  return {
    murdererId: s.story.murdererId,
    murdererName: nameOf(s, s.story.murdererId),
    victim: s.story.victim,
    motive: s.story.motive,
    method: s.story.method,
    solution: s.story.solution,
    keyEvidence: s.story.keyEvidenceIds.map((id) => s.evidence.find((e) => e.id === id)).filter(Boolean).map((e) => ({ code: e!.code, title: e!.title })),
    correctAccusers: Object.entries(s.games.verdict.submissions).filter(([, v]) => v.suspectId === s.story.murdererId).map(([pid]) => nameOf(s, pid)),
    top: leaderboard(s).slice(0, 3),
  };
}

function rewardView(r: { type: RewardType; text: string; points: number; evidenceId: string | null }, s: CaseState): RewardView {
  const e = r.type === 'evidence' ? s.evidence.find((x) => x.id === r.evidenceId) : null;
  return { type: r.type, text: r.text, points: r.type === 'penalty' ? -Math.abs(r.points) : r.type === 'bonus' ? Math.abs(r.points) : 0, evidence: e ? `${e.code} — ${e.title}` : null };
}

function playerEvidence(e: EvidenceItem, viewed: string[]): PlayerEvidence {
  return {
    id: e.id,
    code: e.code,
    title: e.title,
    type: e.type,
    classification: e.classification,
    description: e.description,
    body: e.body,
    discoveredAt: e.discoveredAt,
    status: e.status,
    releasedAt: e.releasedAt,
    suspectIds: [...e.suspectIds],
    gameKey: e.gameKey,
    imageAssetId: e.imageAssetId,
    audioUrl: e.audioUrl,
    viewed: viewed.includes(e.id),
    personal: e.access === 'granted',
  };
}

function playerGames(s: CaseState, pid: string): PlayerGames {
  const G = s.games;
  const idx = s.players.findIndex((p) => p.id === pid);

  // 1. Blackout
  const b = G.blackout;
  const bSub = b.submissions[pid];
  const showObjects = b.status === 'closed' || (b.status === 'live' && (b.phase === 'answer' || b.config.showObjectsOnPhones));

  // 2. Dead Man's Switch
  const d = G.deadmans;
  const dp = d.players[pid];
  const dShift = playerShift(d.config.shift, idx, d.config.perPlayerShift);

  // 3. Face Down
  const f = G.facedown;

  // 4. Auction
  const a = G.auction;
  const spent = Object.values(a.sold).reduce((t, x) => (x.playerId === pid ? t + x.price : t), 0);
  const lotEnv = a.lot ? a.config.envelopes.find((e) => e.id === a.lot!.envelopeId) : null;
  const lotBids = a.lot ? a.bids.filter((x) => x.envelopeId === a.lot!.envelopeId).sort((x, y) => y.amount - x.amount) : [];

  // 5. Wire
  const w = G.wire;
  const sendPair = w.pairs.find((x) => x.senderId === pid);
  const recvPair = w.pairs.find((x) => x.receiverId === pid);
  const sendMsg = sendPair ? w.config.messages.find((m) => m.id === sendPair.messageId) : null;
  const wAns = w.answers[pid];

  // 6. Presents
  const pr = G.presents;

  // 7. Exchange
  const x = G.exchange;
  const ev = (id: string) => s.evidence.find((e) => e.id === id);
  const holdings = s.evidence.filter((e) => e.access === 'granted' && e.grantedTo.includes(pid)).map((e) => ({ id: e.id, code: e.code, title: e.title }));

  // 8. Witness
  const wi = G.witness;
  const plays = wi.plays[pid] ?? 0;
  const canSeeQuestions = wi.status !== 'locked' && (wi.questionsOpen || (wi.config.playback === 'phones' && plays > 0) || wi.status === 'closed');
  const wAnswered = wi.answers[pid];

  // 9. Lockdown
  const l = G.lockdown;
  const lp = l.progress[pid] ?? { stage: 0, attempts: 0, finishedAt: null };

  // 10. Verdict
  const v = G.verdict;

  return {
    blackout: {
      ...common(s, 'blackout'),
      phase: b.phase,
      objects: showObjects ? [...b.config.objects] : null,
      showObjectsOnPhones: b.config.showObjectsOnPhones,
      pointsPerCorrect: b.config.pointsPerCorrect,
      wrongPenalty: b.config.wrongPenalty,
      mine: bSub ? { picks: bSub.picks, correct: bSub.correct, wrong: bSub.wrong, points: bSub.points } : null,
      answerKey: b.status === 'closed' && b.resultsPublished ? b.config.changes.map((c) => ({ ...c })) : null,
    },
    deadmans: {
      ...common(s, 'deadmans'),
      ciphertext: d.status === 'locked' ? null : encode(d.config.cipher, d.config.plaintext, dShift),
      cipher: d.config.cipher,
      hints: d.config.hints.slice(0, dp?.hintsUsed ?? 0),
      hintsTotal: d.config.hints.length,
      hintCost: d.config.hintCost,
      basePoints: d.config.basePoints,
      speedBonusMax: d.config.speedBonusMax,
      attempts: dp?.attempts ?? 0,
      maxAttempts: d.config.maxAttempts,
      solved: !!dp?.solvedAt,
      points: dp?.points ?? 0,
    },
    facedown: {
      ...common(s, 'facedown'),
      aceMode: f.config.aceMode,
      aceCustom: f.config.aceCustom,
      startingTotal: f.config.startingTotal,
      threshold: f.config.threshold,
      investigatorWinPoints: f.config.investigatorWinPoints,
      murdererWinPoints: f.config.murdererWinPoints,
      cards: f.cards.map((c) => ({ id: c.id, rank: c.rank, value: cardValue(c.rank, f.config), by: c.playerId ? nameOf(s, c.playerId) : null })),
      total: faceDownTotal(f.cards.map((c) => c.rank), f.config, f.config.startingTotal),
      outcome: f.outcome,
    },
    auction: {
      ...common(s, 'auction'),
      credits: a.config.startingCredits - spent,
      startingCredits: a.config.startingCredits,
      minIncrement: a.config.minIncrement,
      lot:
        a.lot && lotEnv
          ? {
              envelopeId: lotEnv.id,
              label: lotEnv.label,
              teaser: lotEnv.teaser,
              endsAt: a.lot.endsAt,
              pausedRemainingMs: a.lot.pausedRemainingMs,
              high: lotBids[0] ? { amount: lotBids[0].amount, name: nameOf(s, lotBids[0].playerId), mine: lotBids[0].playerId === pid } : null,
              bids: lotBids.slice(0, 8).map((x) => ({ name: nameOf(s, x.playerId), amount: x.amount, at: x.at })),
            }
          : null,
      envelopes: a.config.envelopes.map((e) => {
        const sold = a.sold[e.id];
        return { id: e.id, label: e.label, teaser: e.teaser, status: !sold ? 'available' : sold.playerId ? 'sold' : 'passed', winner: sold?.playerId ? nameOf(s, sold.playerId) : null, price: sold?.playerId ? sold.price : null };
      }),
      won: Object.entries(a.sold).filter(([, v]) => v.playerId === pid).map(([id, v]) => ({ envelopeId: id, label: a.config.envelopes.find((e) => e.id === id)?.label ?? id, price: v.price })),
    },
    wire: {
      ...common(s, 'wire'),
      rules: w.config.rules,
      senderPoints: w.config.senderPoints,
      receiverPoints: w.config.receiverPoints,
      sending: w.status !== 'locked' && sendPair && sendMsg ? { toName: nameOf(s, sendPair.receiverId), text: sendMsg.text, restricted: [...sendMsg.restricted] } : null,
      receiving: w.status !== 'locked' && recvPair ? { fromName: nameOf(s, recvPair.senderId), submitted: wAns ? { text: wAns.text, correct: wAns.correct } : null } : null,
    },
    presents: {
      ...common(s, 'presents'),
      picksPerPlayer: pr.config.picksPerPlayer,
      presents: pr.config.presents.map((p) => ({ number: p.number, taken: p.unique && pr.picks.some((k) => k.number === p.number), mine: pr.picks.some((k) => k.number === p.number && k.playerId === pid) })),
      myPicks: pr.picks.filter((k) => k.playerId === pid).map((k) => ({ number: k.number, reward: rewardView(pr.config.presents.find((p) => p.number === k.number)!.reward, s) })),
    },
    exchange: {
      ...common(s, 'exchange'),
      tradePoints: x.config.tradePoints,
      fragmentId: x.status !== 'locked' ? x.config.fragments[pid] ?? null : null,
      holdings,
      incoming: x.offers.filter((o) => o.toId === pid && o.status === 'pending').map((o) => ({ id: o.id, fromName: nameOf(s, o.fromId), offer: { code: ev(o.offerEvidenceId)?.code ?? '', title: ev(o.offerEvidenceId)?.title ?? '' }, note: o.note, at: o.at })),
      outgoing: x.offers.filter((o) => o.fromId === pid).map((o) => ({ id: o.id, toName: nameOf(s, o.toId), offer: { code: ev(o.offerEvidenceId)?.code ?? '', title: ev(o.offerEvidenceId)?.title ?? '' }, note: o.note, status: o.status, at: o.at })),
      history: x.offers.filter((o) => (o.fromId === pid || o.toId === pid) && o.status !== 'pending').map((o) => ({ id: o.id, with: nameOf(s, o.fromId === pid ? o.toId : o.fromId), direction: o.fromId === pid ? 'sent' : 'received', status: o.status, at: o.resolvedAt ?? o.at })),
    },
    witness: {
      ...common(s, 'witness'),
      playback: wi.config.playback,
      witnessName: wi.config.witnessName,
      maxPlays: wi.config.maxPlays,
      playsUsed: plays,
      hasAudio: !!wi.config.audioUrl,
      questionsOpen: wi.questionsOpen,
      questions: canSeeQuestions ? wi.config.questions.map((q: WitnessQuestion) => ({ id: q.id, kind: q.kind, prompt: q.prompt, options: [...q.options], points: q.points })) : null,
      mine: wAnswered ? { answers: { ...wAnswered.answers }, points: wAnswered.points, correct: wAnswered.correct } : null,
      answerKey: wi.status === 'closed' && wi.resultsPublished ? Object.fromEntries(wi.config.questions.map((q) => [q.id, q.answer])) : null,
    },
    lockdown: {
      ...common(s, 'lockdown'),
      stagePoints: l.config.stagePoints,
      completionPoints: l.config.completionPoints,
      firstBonus: l.config.firstBonus,
      stages: l.config.stages.map((st, i) => ({
        id: st.id,
        kind: st.kind,
        title: st.title,
        // Prompts are revealed progressively: only solved locks and the current one.
        prompt: l.status !== 'locked' && i <= lp.stage ? st.prompt : null,
        solved: i < lp.stage,
        fragment: i < lp.stage ? st.fragment : null,
      })),
      current: lp.stage,
      finalReady: lp.stage >= l.config.stages.length,
      finished: !!lp.finishedAt,
      firstSolver: l.firstSolverId ? nameOf(s, l.firstSolverId) : null,
    },
    verdict: {
      ...common(s, 'verdict'),
      locked: v.locked,
      deductionBonus: v.config.deductionBonus,
      mine: v.submissions[pid] ? { ...v.submissions[pid] } : null,
    },
  };
}

export function playerView(s: CaseState, pid: string, now: number): PlayerView {
  const me = s.players.find((p) => p.id === pid);
  if (!me) throw new Error('Unknown player');
  const viewed = s.evidenceViews[pid] ?? [];
  const visible = s.evidence.filter((e) => evidenceVisibleTo(e, pid));
  const board = leaderboard(s);
  const mine = board.find((r) => r.playerId === pid)!;
  const isMurderer = s.story.murdererId === pid;

  let blackFile: BlackFile | null = null;
  if (isMurderer) {
    const avail = sabotageAvailability(s);
    blackFile = {
      brief: s.story.murdererBrief,
      tokens: s.sabotage.tokens,
      tokensUsed: s.sabotage.log.length,
      window: { open: s.sabotage.window.open, note: s.sabotage.window.note },
      actions: avail.filter((a) => a.enabled).map((a) => ({ id: a.id, title: a.title, instructions: a.instructions, effect: a.effect, gameKey: a.gameKey, limit: a.limit, tips: [...a.tips], used: a.used, available: a.available })),
      log: s.sabotage.log.map((l) => ({ id: l.id, title: s.sabotage.actions.find((a) => a.id === l.actionId)?.title ?? 'Action', at: l.at, note: l.note })),
    };
  }

  return {
    role: 'player',
    serverNow: now,
    caseTitle: s.story.caseTitle,
    victim: s.story.victim,
    briefing: s.story.briefing,
    me: { id: me.id, name: me.name, detectiveId: me.detectiveId },
    blackFile,
    event: { ...s.event },
    timer: { ...s.timer },
    stages: pubStage(s),
    players: pubPlayers(s),
    suspects: s.suspects.map((sp) => {
      const p = s.players.find((x) => x.id === sp.playerId)!;
      return { id: p.id, name: p.name, detectiveId: p.detectiveId, bio: sp.bio, whereabouts: sp.whereabouts, relationship: sp.relationship, timeline: sp.timeline, status: sp.status, photoAssetId: sp.photoAssetId };
    }),
    evidence: visible.map((e) => playerEvidence(e, viewed)),
    lockedEvidenceCount: s.evidence.filter((e) => e.access === 'all' && e.status === 'locked').length,
    messages: s.messages.filter((m) => m.toPlayerId === null || m.toPlayerId === pid).map((m) => ({ ...m })),
    readIds: [...(s.readMessageIds[pid] ?? [])],
    notes: s.notes[pid] ? { general: s.notes[pid].general, evidence: { ...s.notes[pid].evidence } } : { general: '', evidence: {} },
    games: playerGames(s, pid),
    score: { total: mine.total, rank: mine.rank, of: board.length, entries: s.scores.filter((e) => e.playerId === pid).map((e) => ({ ...e, ref: undefined })) },
    leaderboard: s.settings.leaderboardVisible || s.story.revealed ? board : null,
    reveal: revealView(s),
    ar: playerAr(s, pid),
    party: partyPlayerView(s, pid),
  };
}

function playerAr(s: CaseState, pid: string): PlayerAr {
  const finds = s.ar.finds[pid] ?? [];
  const hidden = s.ar.markers.filter((m) => m.kind === 'hidden');
  return {
    enabled: s.ar.enabled,
    huntBonus: s.ar.huntBonus,
    huntTotal: hidden.length,
    huntFound: hidden.filter((h) => finds.some((f) => f.markerId === h.id)).length,
    // A marker's message is only sent once this player has scanned it. Sleeping finale markers stay hidden.
    markers: s.ar.markers
      .filter((m) => m.kind !== 'finale' || m.active || finds.some((f) => f.markerId === m.id))
      .map((m) => {
        const f = finds.find((x) => x.markerId === m.id);
        return { id: m.id, title: m.title, hint: m.hint, kind: m.kind, active: m.active, found: !!f, foundAt: f?.at ?? null, message: f ? m.message : null, speaker: f ? m.speaker || null : null, points: m.points };
      }),
  };
}

export function displayView(s: CaseState, now: number): DisplayView {
  const d = s.display;
  const ev = d.scene === 'evidence' && d.evidenceId ? s.evidence.find((e) => e.id === d.evidenceId && e.access === 'all' && e.status !== 'locked') : null;
  const resKey = d.scene === 'results' ? d.resultsGame : null;
  const f = s.games.facedown;
  const a = s.games.auction;
  const lotEnv = a.lot ? a.config.envelopes.find((e) => e.id === a.lot!.envelopeId) : null;
  const lotBids = a.lot ? a.bids.filter((x) => x.envelopeId === a.lot!.envelopeId).sort((x, y) => y.amount - x.amount) : [];
  const pr = s.games.presents;
  const wi = s.games.witness;

  let resultNote = '';
  if (resKey === 'facedown' && f.outcome) resultNote = f.outcome === 'murderer' ? 'THE MURDERER WINS' : 'THE INVESTIGATORS WIN';
  if (resKey === 'lockdown' && s.games.lockdown.firstSolverId) resultNote = `First through the vault: ${nameOf(s, s.games.lockdown.firstSolverId)}`;

  return {
    role: 'display',
    serverNow: now,
    caseTitle: s.story.caseTitle,
    victim: s.story.victim,
    event: { ...s.event },
    timer: { ...s.timer },
    stages: pubStage(s),
    scene: d.scene,
    announcement: d.announcement ? { ...d.announcement } : null,
    cue: d.cue ? { ...d.cue } : null,
    revealStep: d.revealStep,
    leaderboard: s.settings.leaderboardVisible || d.scene === 'leaderboard' || s.story.revealed ? leaderboard(s) : null,
    evidence: ev ? { code: ev.code, title: ev.title, classification: ev.classification, description: ev.description, type: ev.type, imageAssetId: ev.imageAssetId } : null,
    results: resKey && s.games[resKey].resultsPublished ? { key: resKey, title: GAME_INFO[resKey].title, top: gameTop(s, resKey), note: resultNote } : null,
    games: Object.fromEntries(GAME_KEYS.map((k) => [k, { status: s.games[k].status, endsAt: s.games[k].endsAt, pausedRemainingMs: s.games[k].pausedRemainingMs }])) as DisplayView['games'],
    facedown: f.status !== 'locked' ? { cards: f.cards.map((c) => ({ rank: c.rank, value: cardValue(c.rank, f.config) })), total: faceDownTotal(f.cards.map((c) => c.rank), f.config, f.config.startingTotal), outcome: f.outcome, threshold: f.config.threshold } : null,
    auction: a.lot && lotEnv ? { label: lotEnv.label, teaser: lotEnv.teaser, endsAt: a.lot.endsAt, pausedRemainingMs: a.lot.pausedRemainingMs, high: lotBids[0] ? { amount: lotBids[0].amount, name: nameOf(s, lotBids[0].playerId) } : null, bidCount: lotBids.length } : null,
    presentsClaimed:
      pr.status !== 'locked'
        ? pr.picks.map((k) => ({ number: k.number, name: nameOf(s, k.playerId), outcome: pr.config.showOutcomeTypeOnTv ? pr.config.presents.find((p) => p.number === k.number)?.reward.type ?? null : null }))
        : null,
    // The statement is public only while it is being played aloud on the TV.
    witness: d.scene === 'witness' && wi.status === 'live' ? { text: wi.config.statement, audioUrl: wi.config.audioUrl, rate: wi.config.voiceRate, playedAt: wi.tvPlayedAt, witnessName: wi.config.witnessName } : null,
    lockdownFirst: s.games.lockdown.firstSolverId ? nameOf(s, s.games.lockdown.firstSolverId) : null,
    verdictCount: Object.keys(s.games.verdict.submissions).length,
    reveal: revealView(s),
    ar: {
      enabled: s.ar.enabled,
      totalFinds: Object.values(s.ar.finds).reduce((t, l) => t + l.length, 0),
      huntTotal: s.ar.markers.filter((m) => m.kind === 'hidden').length,
      huntCompleted: Object.values(s.ar.finds).filter((l) => {
        const hidden = s.ar.markers.filter((m) => m.kind === 'hidden');
        return hidden.length > 0 && hidden.every((h) => l.some((f) => f.markerId === h.id));
      }).length,
    },
    party: partyDisplayView(s),
  };
}

export function adminView(s: CaseState, now: number, presence: Record<string, number> = {}): AdminView {
  return { role: 'admin', serverNow: now, state: s, leaderboard: leaderboard(s), presence, sabotage: sabotageAvailability(s) };
}

/** May this actor download the given uploaded asset (evidence image / suspect photo)? */
export function canAccessAsset(s: CaseState, role: 'admin' | 'player' | 'display', pid: string | undefined, assetId: string): boolean {
  if (role === 'admin') return true;
  if (memoryAssetVisible(s, assetId)) return true; // Memory Test picture currently on screen
  if (s.suspects.some((x) => x.photoAssetId === assetId)) return true;
  if (role === 'display') return s.evidence.some((e) => e.imageAssetId === assetId && e.access === 'all' && e.status !== 'locked');
  return !!pid && s.evidence.some((e) => e.imageAssetId === assetId && evidenceVisibleTo(e, pid));
}
