/**
 * CASE 1225 — core data model.
 *
 * The whole case lives in ONE server-side document (CaseState). It is never sent to
 * players or the TV as-is: views.ts projects it into role-specific views and strips
 * every secret (murderer identity, answers, sabotage, other players' private data).
 * This file is shared verbatim by the browser (dev mode) and the Supabase Edge Function.
 */

export type GameKey =
  | 'blackout'
  | 'deadmans'
  | 'facedown'
  | 'auction'
  | 'wire'
  | 'presents'
  | 'exchange'
  | 'witness'
  | 'lockdown'
  | 'verdict';

export const GAME_KEYS: GameKey[] = [
  'blackout',
  'deadmans',
  'facedown',
  'auction',
  'presents',
  'wire',
  'exchange',
  'witness',
  'lockdown',
  'verdict',
];

export type Role = 'player' | 'admin' | 'display';
export interface Actor {
  role: Role;
  playerId?: string;
}

export interface PlayerRecord {
  id: string; // login id, lowercase, e.g. "yashmin"
  name: string;
  detectiveId: string; // e.g. DET-1225-01
}

export type SuspectStatus = 'Under review' | 'Person of interest' | 'Alibi pending' | 'Alibi corroborated';
export const SUSPECT_STATUSES: SuspectStatus[] = ['Under review', 'Person of interest', 'Alibi pending', 'Alibi corroborated'];

export interface SuspectProfile {
  playerId: string;
  bio: string;
  whereabouts: string;
  relationship: string;
  timeline: string;
  status: SuspectStatus;
  photoAssetId: string | null;
}

export type Classification = 'RESTRICTED' | 'CONFIDENTIAL' | 'SECRET' | 'TOP SECRET';
export const CLASSIFICATIONS: Classification[] = ['RESTRICTED', 'CONFIDENTIAL', 'SECRET', 'TOP SECRET'];
export type EvidenceType = 'report' | 'photo' | 'statement' | 'message' | 'timeline' | 'coded' | 'audio' | 'document';
export const EVIDENCE_TYPES: EvidenceType[] = ['report', 'photo', 'statement', 'message', 'timeline', 'coded', 'audio', 'document'];

export interface EvidenceItem {
  id: string;
  code: string; // EV-001
  title: string;
  type: EvidenceType;
  classification: Classification;
  description: string; // short summary shown in the list
  body: string; // full content
  discoveredAt: string; // in-story timestamp
  status: 'locked' | 'released' | 'archived';
  releasedAt: number | null;
  suspectIds: string[];
  stageId: string | null; // suggested release stage
  gameKey: GameKey | null;
  /** 'all' = every player once released. 'granted' = only players in grantedTo (rewards, fragments). */
  access: 'all' | 'granted';
  grantedTo: string[];
  imageAssetId: string | null;
  audioUrl: string | null;
}

export type MessageKind = 'announcement' | 'private' | 'system';
export interface Message {
  id: string;
  kind: MessageKind;
  toPlayerId: string | null; // null = everyone
  from: string;
  subject: string;
  body: string;
  classification: Classification;
  at: number;
}

export type StageKind = 'social' | 'briefing' | 'game' | 'discover' | 'break' | 'finale';
export interface Stage {
  id: string;
  title: string;
  kind: StageKind;
  gameKey: GameKey | null; // legacy v1/v2 games (unused in v3)
  party?: PartyKey | null; // v3: which of the five Grinch games this stage is
  plannedStart: string; // "19:30"
  durationMin: number;
  tvHeadline: string;
  tvSub: string;
  mission: string; // shown on player dashboard as "current objective"
}

export interface EventState {
  status: 'standby' | 'live' | 'paused' | 'closed';
  stageIndex: number;
  stageStartedAt: number | null;
  startedAt: number | null;
  pausedAt: number | null;
}

export interface Timer {
  label: string;
  endsAt: number | null;
  /** Set while the event is paused: remaining ms frozen. */
  pausedRemainingMs: number | null;
}

export type Tone = 'info' | 'alert' | 'critical' | 'festive';
export type Cue = 'chime' | 'alert' | 'reveal' | null;
export interface Announcement {
  id: string;
  headline: string;
  sub: string;
  tone: Tone;
  at: number;
}
export type DisplayScene = 'auto' | 'announcement' | 'leaderboard' | 'evidence' | 'results' | 'witness' | 'reveal';
export interface DisplayState {
  scene: DisplayScene;
  announcement: Announcement | null;
  evidenceId: string | null;
  resultsGame: GameKey | null;
  revealStep: number; // 0..3
  cue: { id: string; sound: Cue } | null;
}

export type ScoreKind = 'game' | 'bonus' | 'penalty' | 'adjustment' | 'deduction';
export interface ScoreEntry {
  id: string;
  playerId: string;
  points: number;
  reason: string;
  gameKey: GameKey | null;
  kind: ScoreKind;
  at: number;
  /** Stable reference so automated scores can be replaced idempotently (e.g. "blackout:raj"). */
  ref?: string;
}

/** Outcome hidden inside an auction envelope or a present. */
export type RewardType = 'evidence' | 'bonus' | 'penalty' | 'red_herring' | 'nothing';
export interface Reward {
  type: RewardType;
  evidenceId: string | null;
  points: number;
  text: string;
}

export interface GameBase {
  status: 'locked' | 'live' | 'closed';
  startedAt: number | null;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  resultsPublished: boolean;
  timeLimitSec: number; // 0 = no timer
}

// ---------- Game 1: Christmas Blackout ----------
export interface BlackoutGame extends GameBase {
  config: {
    objects: string[];
    changes: { object: string; change: 'removed' | 'replaced' | 'moved'; note: string }[];
    memorizeSec: number;
    showObjectsOnPhones: boolean;
    pointsPerCorrect: number;
    wrongPenalty: number;
  };
  phase: 'memorize' | 'answer';
  submissions: Record<string, { picks: string[]; at: number; correct: number; wrong: number; points: number }>;
}

// ---------- Game 2: Dead Man's Switch ----------
export type CipherKind = 'caesar' | 'atbash' | 'reverse';
export interface DeadmansGame extends GameBase {
  config: {
    cipher: CipherKind;
    shift: number;
    perPlayerShift: boolean;
    plaintext: string;
    password: string;
    hints: string[];
    hintCost: number;
    basePoints: number;
    speedBonusMax: number;
    maxAttempts: number; // 0 = unlimited
    unlockEvidenceId: string | null;
  };
  players: Record<string, { hintsUsed: number; attempts: number; solvedAt: number | null; points: number }>;
}

// ---------- Game 3: Face Down ----------
export type CardRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export const CARD_RANKS: CardRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
/** Ace treatment is NOT finalised by the host, so it is configurable. */
export type AceMode = 'unset' | 'one' | 'eleven' | 'neutral' | 'custom';
export interface FacedownGame extends GameBase {
  config: {
    aceMode: AceMode;
    aceCustom: number; // signed contribution when aceMode = custom
    startingTotal: number;
    threshold: number; // rules: OVER 50 => murderer wins
    investigatorWinPoints: number; // awarded to every player
    murdererWinPoints: number; // awarded to every player (keeps the murderer anonymous)
  };
  cards: { id: string; rank: CardRank; playerId: string | null; at: number }[];
  outcome: 'murderer' | 'investigators' | null;
}

// ---------- Game 4: Poison Auction ----------
export interface Envelope {
  id: string;
  label: string;
  teaser: string;
  reward: Reward;
}
export interface AuctionGame extends GameBase {
  config: { startingCredits: number; minIncrement: number; lotSec: number; envelopes: Envelope[] };
  lot: { envelopeId: string; openedAt: number; endsAt: number | null; pausedRemainingMs: number | null } | null;
  bids: { id: string; envelopeId: string; playerId: string; amount: number; at: number }[];
  sold: Record<string, { playerId: string | null; price: number; at: number }>;
}

// ---------- Game 5: Christmas Wire ----------
export interface WireMessage {
  id: string;
  text: string;
  restricted: string[];
  accepted: string[];
}
export interface WireGame extends GameBase {
  config: { rules: string; messages: WireMessage[]; senderPoints: number; receiverPoints: number };
  pairs: { senderId: string; receiverId: string; messageId: string }[];
  answers: Record<string, { text: string; correct: boolean; at: number; overridden: boolean }>;
}

// ---------- Game 6: Booby-Trapped Present ----------
export interface Present {
  number: number;
  unique: boolean;
  reward: Reward;
}
export interface PresentsGame extends GameBase {
  config: { presents: Present[]; picksPerPlayer: number; showOutcomeTypeOnTv: boolean };
  picks: { number: number; playerId: string; at: number }[];
}

// ---------- Game 7: Evidence Exchange ----------
export interface TradeOffer {
  id: string;
  fromId: string;
  toId: string;
  offerEvidenceId: string;
  returnEvidenceId: string | null;
  note: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  at: number;
  resolvedAt: number | null;
}
export interface ExchangeGame extends GameBase {
  config: { fragments: Record<string, string>; tradePoints: number; maxScoredTrades: number };
  offers: TradeOffer[];
}

// ---------- Game 8: The Memory of a Witness ----------
export interface WitnessQuestion {
  id: string;
  kind: 'mc' | 'short';
  prompt: string;
  options: string[];
  answer: string;
  accepted: string[];
  points: number;
}
export interface WitnessGame extends GameBase {
  config: {
    statement: string;
    witnessName: string;
    audioUrl: string | null;
    playback: 'phones' | 'tv';
    maxPlays: number;
    voiceRate: number;
    questions: WitnessQuestion[];
  };
  plays: Record<string, number>;
  tvPlayedAt: number | null;
  questionsOpen: boolean;
  answers: Record<string, { answers: Record<string, string>; points: number; correct: number; at: number }>;
}

// ---------- Game 9: Final Lockdown ----------
export interface LockdownStage {
  id: string;
  kind: 'logic' | 'sequence' | 'cipher' | 'deduction';
  title: string;
  prompt: string;
  answer: string;
  accepted: string[];
  fragment: string;
}
export interface LockdownGame extends GameBase {
  config: { stages: LockdownStage[]; finalPassword: string; stagePoints: number; completionPoints: number; firstBonus: number };
  progress: Record<string, { stage: number; attempts: number; finishedAt: number | null }>;
  firstSolverId: string | null;
  bonusMultiplier: number;
}

// ---------- Game 10: Final Verdict ----------
export interface VerdictSubmission {
  suspectId: string;
  motive: string;
  method: string;
  evidence: string;
  timeline: string;
  at: number;
  qualityPoints: number | null;
}
export interface VerdictGame extends GameBase {
  config: { deductionBonus: number };
  submissions: Record<string, VerdictSubmission>;
  locked: boolean;
}

export interface Games {
  blackout: BlackoutGame;
  deadmans: DeadmansGame;
  facedown: FacedownGame;
  auction: AuctionGame;
  wire: WireGame;
  presents: PresentsGame;
  exchange: ExchangeGame;
  witness: WitnessGame;
  lockdown: LockdownGame;
  verdict: VerdictGame;
}

// ---------- Murderer sabotage ----------
export type SabotageEffect = 'none' | 'anon_tip' | 'lockdown_bonus_cut';
export interface SabotageAction {
  id: string;
  title: string;
  instructions: string;
  effect: SabotageEffect;
  gameKey: GameKey | null; // usable automatically while this game is live
  limit: number;
  enabled: boolean;
  tips: string[]; // for anon_tip: admin-approved texts
}
export interface SabotageState {
  tokens: number;
  actions: SabotageAction[];
  window: { open: boolean; note: string; openedAt: number | null };
  log: { id: string; actionId: string; at: number; note: string; stageTitle: string; acknowledged: boolean }[];
}

/** Private story configuration. Only the admin view ever contains it (and every view after the reveal). */
export interface Story {
  caseTitle: string;
  victim: string;
  murdererId: string;
  motive: string;
  method: string;
  solution: string;
  keyEvidenceIds: string[];
  briefing: string;
  /** Private briefing shown ONLY to the murderer's own phone. */
  murdererBrief: string;
  revealed: boolean;
  revealedAt: number | null;
}

// ---------- Augmented-reality markers (QR markers placed around the room) ----------
export type ArKind = 'practice' | 'clue' | 'hidden' | 'present' | 'character' | 'finale';
export const AR_KINDS: ArKind[] = ['practice', 'clue', 'hidden', 'present', 'character', 'finale'];
export interface ArMarker {
  id: string;
  code: string; // printed under the QR and encoded in it — not secret
  title: string; // shown in the Discover list
  hint: string; // where to look
  kind: ArKind;
  active: boolean;
  message: string; // SECRET until the player scans the marker
  speaker: string; // for 'character' markers
  points: number;
  evidenceId: string | null; // optional clue added to the player's collection
}
export interface ArState {
  enabled: boolean;
  huntBonus: number; // bonus for finding every 'hidden' marker
  markers: ArMarker[];
  finds: Record<string, { markerId: string; at: number }[]>;
}

/** Simple PIN login (no email accounts). Visible ONLY in the admin view. */
export const ADMIN_ID = 'daksh';
export interface AuthState {
  pins: Record<string, string>; // login id (player id or ADMIN_ID) -> 4-digit PIN
  versions: Record<string, number>; // bumped on PIN change => old sessions stop working
  fails: Record<string, { count: number; until: number }>; // brute-force lockout
}

// =====================================================================
// v3 — "The Grinch" party system: teams, five games, team points, auction
// credits (separate!), the Grinch's secret missions/powers, the final vote.
// =====================================================================
export type PartyKey = 'chaos' | 'facedown' | 'heist' | 'auction' | 'final';
export const PARTY_KEYS: PartyKey[] = ['chaos', 'facedown', 'heist', 'auction', 'final'];

export interface Team {
  id: string;
  name: string;
  color: string; // hex, for badges/TV
  members: string[]; // player ids
}

export interface TimerBox {
  endsAt: number | null;
  pausedRemainingMs: number | null;
}

export interface PartyGameBase extends TimerBox {
  status: 'upcoming' | 'live' | 'done';
  startedAt: number | null;
  instructions: string; // editable by the host, shown on phones + TV
  timerSec: number; // 0 = no timer
  placings: Record<string, number | null>; // teamId -> 1/2/3 (team games)
  awarded: boolean;
}

export interface ChaosChallenge extends TimerBox {
  id: string;
  name: string;
  instructions: string;
  timerSec: number;
  status: 'ready' | 'live' | 'done';
  results: Record<string, { place: number | null; completed: boolean }>;
}
export interface ChaosGame extends PartyGameBase {
  challenges: ChaosChallenge[];
  current: string | null;
}

export interface FdCard {
  id: string;
  rank: CardRank;
  doubled: boolean; // Double Trouble applied to this card
  by: string | null;
  at: number;
}
export interface FacedownPartyGame extends PartyGameBase {
  aceMode: AceMode;
  aceCustom: number;
  startingTotal: number;
  threshold: number; // over this => the Grinch wins
  cards: FdCard[];
  doubleNext: boolean; // set when the host approves DOUBLE TROUBLE
  outcome: 'mole' | 'investigators' | null;
}

export interface HeistStage {
  id: string;
  title: string;
  instructions: string;
  answer: string; // optional: empty => the host verifies by hand
  hints: string[];
}
export interface HeistProgress {
  stage: number; // number of completed stages
  hints: Record<string, number>; // stage index -> hints revealed
  pending: { stage: number; answer: string; by: string; at: number } | null;
  finishedAt: number | null;
}
export interface HeistGame extends PartyGameBase {
  stages: HeistStage[];
  hintCost: number; // team points per hint
  progress: Record<string, HeistProgress>;
}

export type EnvelopeKind = 'mole_clue' | 'incident' | 'red_herring' | 'advantage' | 'bonus' | 'joke';
export const ENVELOPE_KINDS: EnvelopeKind[] = ['mole_clue', 'incident', 'red_herring', 'advantage', 'bonus', 'joke'];
export interface AuctionEnvelope extends TimerBox {
  id: string;
  label: string;
  description: string; // public, read out when the envelope is revealed
  contents: string; // PRIVATE — only the winner (or everyone, if shared)
  kind: EnvelopeKind;
  startingBid: number;
  minIncrement: number; // bids must be startingBid + k × minIncrement
  boost: number; // SANTA'S SECRET: hidden extra minimum
  status: 'sealed' | 'open' | 'sold' | 'unsold';
  bids: Record<string, { amount: number; at: number }>;
  winnerId: string | null;
  price: number;
  shared: boolean;
}
export interface AuctionPartyGame extends PartyGameBase {
  envelopes: AuctionEnvelope[];
  tieBreak: 'earliest' | 'random';
  santaBoost: number; // how much SANTA'S SECRET raises a minimum
}

export type FinalStageKey = 'memory' | 'logic' | 'code';
export interface FinalGame extends PartyGameBase {
  memory: { id: string; question: string; answer: string }[];
  logic: { text: string; answer: string };
  code: { text: string; answer: string };
  stages: Record<FinalStageKey, { done: boolean; submissions: { by: string; answer: string; at: number }[] }>;
  outcome: 'complete' | 'failed' | null;
  interruptionText: string; // LAST CHRISTMAS default text
  interruption: { text: string; endsAt: number } | null;
}

export interface PartyGames {
  chaos: ChaosGame;
  facedown: FacedownPartyGame;
  heist: HeistGame;
  auction: AuctionPartyGame;
  final: FinalGame;
}

export interface TeamAward {
  id: string;
  teamId: string;
  points: number;
  reason: string;
  game: PartyKey | null;
  members: string[]; // snapshot: points count for these players individually
  at: number;
  ref?: string;
}
export interface CreditEntry {
  id: string;
  playerId: string;
  amount: number; // + earned, − spent
  reason: string;
  at: number;
  ref?: string;
}

export type PowerState = 'off' | 'available' | 'requested' | 'used' | 'declined';
export interface MolePower {
  name: string;
  description: string;
  state: PowerState;
  request: { text: string; envelopeId: string | null; at: number } | null;
  usedAt: number | null;
}
export interface MoleState {
  missions: Record<PartyKey, { text: string; status: 'hidden' | 'active' | 'success' | 'fail' }>;
  powers: Record<PartyKey, MolePower>;
  pointsPerMission: number;
  adjustment: number;
}

export interface PartyState {
  current: PartyKey | null;
  teams: Team[];
  games: PartyGames;
  scoring: { first: number; second: number; third: number; allChallengesBonus: number; facedownWin: number; finalWin: number };
  credits: { starting: number; first: number; second: number; third: number; facedownWin: number; finalWin: number };
  teamPoints: TeamAward[];
  creditLog: CreditEntry[];
  mole: MoleState;
  vote: { status: 'closed' | 'open' | 'locked'; ballots: Record<string, { suspectId: string; reason: string; at: number }>; threshold: number };
}

export interface AuditEntry {
  id: string;
  at: number;
  actor: string;
  action: string;
  detail: string;
}

export interface CaseState {
  schema: 1;
  players: PlayerRecord[];
  suspects: SuspectProfile[];
  story: Story;
  stages: Stage[];
  event: EventState;
  timer: Timer;
  display: DisplayState;
  evidence: EvidenceItem[];
  evidenceViews: Record<string, string[]>;
  messages: Message[];
  readMessageIds: Record<string, string[]>;
  notes: Record<string, { general: string; evidence: Record<string, string> }>;
  scores: ScoreEntry[];
  settings: { leaderboardVisible: boolean };
  games: Games;
  sabotage: SabotageState;
  ar: ArState;
  auth: AuthState;
  party: PartyState;
  audit: AuditEntry[];
}
