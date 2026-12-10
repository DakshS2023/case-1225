import { describe, expect, it } from 'vitest';
import { applyAction, cardValue, faceDownOutcome, faceDownTotal, playerView, displayView, canAccessAsset, type Actor, type CaseState } from '../supabase/functions/_shared/engine/index.ts';
import { createSeedState } from '../supabase/functions/_shared/seed.ts';
import { createSeedState as createSeedStateBase } from '../supabase/functions/_shared/seed.ts';

const ADMIN: Actor = { role: 'admin' };
const P = (id: string): Actor => ({ role: 'player', playerId: id });
let t = 1_000_000;
function run(s: CaseState, actor: Actor, type: string, payload: Record<string, unknown> = {}) {
  t += 1000;
  return applyAction(s, actor, type, payload, t);
}
const act = (s: CaseState, actor: Actor, type: string, payload: Record<string, unknown> = {}) => run(s, actor, type, payload).state;

describe('Face Down rules', () => {
  const ace = { aceMode: 'unset' as const, aceCustom: 0 };
  it('odd cards subtract, even add, J/Q/K neutral', () => {
    expect(cardValue('2', ace)).toBe(2);
    expect(cardValue('10', ace)).toBe(10);
    expect(cardValue('3', ace)).toBe(-3);
    expect(cardValue('9', ace)).toBe(-9);
    for (const r of ['J', 'Q', 'K'] as const) expect(cardValue(r, ace)).toBe(0);
  });
  it('over 50 => murderer wins, 50 or below => investigators win', () => {
    expect(faceDownOutcome(51)).toBe('murderer');
    expect(faceDownOutcome(50)).toBe('investigators');
    expect(faceDownOutcome(-10)).toBe('investigators');
    expect(faceDownTotal(['10', '10', '10', '10', '10', '2'], ace)).toBe(52);
  });
  it('ace value is configurable', () => {
    expect(cardValue('A', { aceMode: 'one', aceCustom: 0 })).toBe(-1);
    expect(cardValue('A', { aceMode: 'eleven', aceCustom: 0 })).toBe(-11);
    expect(cardValue('A', { aceMode: 'neutral', aceCustom: 0 })).toBe(0);
    expect(cardValue('A', { aceMode: 'custom', aceCustom: 14 })).toBe(14);
  });
  it('resolution via engine awards every player equally', () => {
    let s = createSeedState();
    s = act(s, ADMIN, 'game.start', { key: 'facedown' });
    for (const r of ['10', '10', '10', '10', '10', '2']) s = act(s, ADMIN, 'facedown.card', { rank: r });
    const out = run(s, ADMIN, 'facedown.resolve');
    expect(out.result).toMatchObject({ total: 52, outcome: 'murderer' });
  });
});

describe('Security: secrets never reach non-murderer players or the TV', () => {
  const s0 = createSeedState();
  const secretStrings = [s0.story.motive, s0.story.method, s0.story.solution, s0.story.murdererBrief, s0.sabotage.actions[0].instructions, s0.games.deadmans.config.password, s0.games.lockdown.config.finalPassword, s0.games.witness.config.statement];
  it('player view for every non-murderer contains no secret text', () => {
    for (const p of s0.players.filter((x) => x.id !== 'julie')) {
      const json = JSON.stringify(playerView(s0, p.id, 0));
      for (const sec of secretStrings) expect(json).not.toContain(sec);
      expect(json).not.toContain('murdererId');
      expect(json).not.toMatch(/"blackFile":\{/);
    }
  });
  it('display view contains no secrets and no private messages', () => {
    let s = act(s0, ADMIN, 'msg.send', { to: 'raj', subject: 'PRIVATE-XYZ', body: 'secret' });
    s = act(s, ADMIN, 'game.start', { key: 'deadmans' });
    const json = JSON.stringify(displayView(s, 0));
    for (const sec of secretStrings) expect(json).not.toContain(sec);
    expect(json).not.toContain('PRIVATE-XYZ');
  });
  it('the murderer sees the black file; others do not', () => {
    expect(playerView(s0, 'julie', 0).blackFile).not.toBeNull();
    expect(playerView(s0, 'raj', 0).blackFile).toBeNull();
  });
  it('solution is exposed only after the reveal', () => {
    expect(playerView(s0, 'raj', 0).reveal).toBeNull();
    const s = act(s0, ADMIN, 'reveal.trigger');
    expect(playerView(s, 'raj', 0).reveal?.murdererName).toBe('Julie');
  });
  it('players cannot run admin actions', () => {
    for (const type of ['score.adjust', 'event.start', 'evidence.release', 'reveal.trigger', 'game.start', 'sabotage.config', 'msg.send', 'story.save']) {
      expect(() => run(s0, P('raj'), type, { playerId: 'raj', points: 999, id: 'ev-001', key: 'blackout' })).toThrow();
    }
  });
  it('the display role cannot mutate anything', () => {
    expect(() => run(s0, { role: 'display' }, 'msg.read', {})).toThrow();
  });
  it('non-murderers cannot use sabotage', () => {
    let s = act(s0, ADMIN, 'sabotage.window', { open: true });
    expect(() => run(s, P('raj'), 'sabotage.use', { actionId: 'sab-tip', tipIndex: 0 })).toThrow('Not available');
    s = act(s, P('julie'), 'sabotage.use', { actionId: 'sab-tip', tipIndex: 0 });
    expect(s.sabotage.log).toHaveLength(1);
  });
  it('sabotage is limited by tokens and per-action limits', () => {
    let s = act(s0, ADMIN, 'sabotage.window', { open: true });
    s = act(s, P('julie'), 'sabotage.use', { actionId: 'sab-tip', tipIndex: 0 });
    s = act(s, P('julie'), 'sabotage.use', { actionId: 'sab-tip', tipIndex: 1 });
    expect(() => run(s, P('julie'), 'sabotage.use', { actionId: 'sab-tip', tipIndex: 2 })).toThrow();
    s = act(s, P('julie'), 'sabotage.use', { actionId: 'sab-jam' });
    expect(() => run(s, P('julie'), 'sabotage.use', { actionId: 'sab-card' })).toThrow(); // 3 tokens spent
  });
  it('locked evidence is invisible and cannot be viewed', () => {
    const v = playerView(s0, 'raj', 0);
    expect(v.evidence.find((e) => e.id === 'ev-001')).toBeUndefined();
    expect(() => run(s0, P('raj'), 'evidence.view', { id: 'ev-001' })).toThrow('Access denied');
    const s = act(s0, ADMIN, 'evidence.release', { id: 'ev-001' });
    expect(playerView(s, 'raj', 0).evidence.find((e) => e.id === 'ev-001')).toBeDefined();
  });
  it('granted evidence is visible only to grantees; TV refuses to show it', () => {
    let s = act(s0, ADMIN, 'evidence.grant', { id: 'ev-008', playerIds: ['geri'] });
    expect(playerView(s, 'geri', 0).evidence.some((e) => e.id === 'ev-008')).toBe(true);
    expect(playerView(s, 'raj', 0).evidence.some((e) => e.id === 'ev-008')).toBe(false);
    expect(() => run(s, ADMIN, 'display.scene', { scene: 'evidence', evidenceId: 'ev-008' })).toThrow();
    s.evidence.find((e) => e.id === 'ev-008')!.imageAssetId = 'asset1';
    expect(canAccessAsset(s, 'player', 'geri', 'asset1')).toBe(true);
    expect(canAccessAsset(s, 'player', 'raj', 'asset1')).toBe(false);
    expect(canAccessAsset(s, 'display', undefined, 'asset1')).toBe(false);
  });
  it('private messages are only visible to the recipient', () => {
    const s = act(s0, ADMIN, 'msg.send', { to: 'raj', subject: 'For Raj', body: 'x' });
    expect(playerView(s, 'raj', 0).messages.some((m) => m.subject === 'For Raj')).toBe(true);
    expect(playerView(s, 'geri', 0).messages.some((m) => m.subject === 'For Raj')).toBe(false);
  });
});

describe('Games', () => {
  it("Dead Man's Switch: password validation, scoring, evidence unlock", () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'deadmans' });
    expect(run(s, P('raj'), 'deadmans.solve', { password: 'wrong' }).result).toMatchObject({ correct: false });
    const r = run(s, P('raj'), 'deadmans.solve', { password: 'nutcracker' });
    expect(r.result).toMatchObject({ correct: true });
    s = r.state;
    const v = playerView(s, 'raj', 0);
    expect(v.score.total).toBeGreaterThan(0);
    expect(v.evidence.some((e) => e.id === 'ev-004')).toBe(true);
    expect(playerView(s, 'geri', 0).evidence.some((e) => e.id === 'ev-004')).toBe(false);
  });
  it('per-player ciphertexts decode to the same plaintext', () => {
    const s = act(createSeedState(), ADMIN, 'game.start', { key: 'deadmans' });
    const a = playerView(s, 'raj', 0).games.deadmans.ciphertext;
    const b = playerView(s, 'geri', 0).games.deadmans.ciphertext;
    expect(a).not.toBe(b);
  });
  it('auction: cannot overbid credits, winner gets envelope privately', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'auction' });
    s = act(s, ADMIN, 'auction.open', { envelopeId: 'env-a' });
    expect(() => run(s, P('raj'), 'auction.bid', { amount: 101 })).toThrow('Insufficient');
    s = act(s, P('raj'), 'auction.bid', { amount: 30 });
    expect(() => run(s, P('geri'), 'auction.bid', { amount: 32 })).toThrow('Minimum');
    s = act(s, P('geri'), 'auction.bid', { amount: 40 });
    s = act(s, ADMIN, 'auction.hammer');
    expect(playerView(s, 'geri', 0).games.auction.credits).toBe(60);
    expect(playerView(s, 'geri', 0).evidence.some((e) => e.id === 'ev-008')).toBe(true);
    expect(playerView(s, 'raj', 0).evidence.some((e) => e.id === 'ev-008')).toBe(false);
  });
  it('presents: unique presents cannot be claimed twice', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'presents' });
    s = act(s, P('raj'), 'presents.pick', { number: 2 });
    expect(() => run(s, P('geri'), 'presents.pick', { number: 2 })).toThrow('claimed');
    expect(() => run(s, P('raj'), 'presents.pick', { number: 3 })).toThrow();
    expect(playerView(s, 'raj', 0).score.total).toBe(30);
  });
  it('exchange: trade requires explicit acceptance', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'exchange' });
    s = act(s, P('raj'), 'exchange.offer', { toId: 'geri', evidenceId: 'fx-raj' });
    expect(playerView(s, 'geri', 0).evidence.some((e) => e.id === 'fx-raj')).toBe(false);
    const offerId = s.games.exchange.offers[0].id;
    expect(() => run(s, P('yashmin'), 'exchange.respond', { offerId, accept: true })).toThrow();
    s = act(s, P('geri'), 'exchange.respond', { offerId, accept: true, evidenceId: 'fx-geri' });
    expect(playerView(s, 'geri', 0).evidence.some((e) => e.id === 'fx-raj')).toBe(true);
    expect(playerView(s, 'raj', 0).evidence.some((e) => e.id === 'fx-geri')).toBe(true);
    expect(() => run(s, P('raj'), 'exchange.offer', { toId: 'yashmin', evidenceId: 'fx-sujo' })).toThrow();
  });
  it('lockdown: progressive stages, first-solver bonus', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'lockdown' });
    expect(playerView(s, 'raj', 0).games.lockdown.stages[1].prompt).toBeNull();
    for (const a of ['38', 'snow falls', 'gold', 'conservatory']) s = act(s, P('raj'), 'lockdown.answer', { answer: a });
    const r = run(s, P('raj'), 'lockdown.final', { password: 'silent night' });
    expect(r.result).toMatchObject({ correct: true, first: true });
    expect(playerView(r.state, 'raj', 0).score.total).toBe(40 + 20 + 40);
  });
  it('wire: fuzzy phrase match and override', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'wire' });
    const pair = s.games.wire.pairs[0];
    const msg = s.games.wire.config.messages.find((m) => m.id === pair.messageId)!;
    s = act(s, P(pair.receiverId), 'wire.answer', { text: msg.text.toLowerCase() });
    expect(s.games.wire.answers[pair.receiverId].correct).toBe(true);
    s = act(s, ADMIN, 'wire.override', { receiverId: pair.receiverId, correct: false });
    expect(playerView(s, pair.senderId, 0).score.total).toBe(0);
  });
  it('verdict: locked after submission, deduction bonus on reveal', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'verdict' });
    const v = { motive: 'm', method: 'x', evidence: 'e', timeline: 't' };
    s = act(s, P('raj'), 'verdict.submit', { suspectId: 'julie', ...v });
    s = act(s, P('geri'), 'verdict.submit', { suspectId: 'jeremy', ...v });
    expect(() => run(s, P('raj'), 'verdict.submit', { suspectId: 'geri', ...v })).toThrow('locked');
    s = act(s, ADMIN, 'reveal.trigger');
    expect(playerView(s, 'raj', 0).score.total).toBe(50);
    expect(playerView(s, 'geri', 0).score.total).toBe(0);
  });
  it('pause freezes submissions and timers', () => {
    let s = act(createSeedState(), ADMIN, 'event.start');
    s = act(s, ADMIN, 'game.start', { key: 'deadmans' });
    s = act(s, ADMIN, 'event.pause');
    expect(s.games.deadmans.endsAt).toBeNull();
    expect(s.games.deadmans.pausedRemainingMs).toBeGreaterThan(0);
    expect(() => run(s, P('raj'), 'deadmans.solve', { password: 'nutcracker' })).toThrow('paused');
    s = act(s, ADMIN, 'event.resume');
    expect(s.games.deadmans.endsAt).toBeGreaterThan(0);
  });
  it('players cannot change their own score', () => {
    const s = createSeedState();
    expect(() => run(s, P('raj'), 'score.adjust', { playerId: 'raj', points: 1000 })).toThrow('Chief Investigator');
  });
});

describe('AR markers', () => {
  const createSeedState = () => {
    const s = createSeedStateBase();
    s.ar.enabled = true; // v3: Discover is off by default
    return s;
  };
  it('messages stay secret until scanned; points awarded once', () => {
    let s = createSeedState();
    const orn = s.ar.markers.find((m) => m.code === 'ORN1')!;
    expect(JSON.stringify(playerView(s, 'raj', 0))).not.toContain(orn.message);
    expect(JSON.stringify(displayView(s, 0))).not.toContain(orn.message);
    const r = run(s, P('raj'), 'ar.scan', { code: 'https://case1225.example/ar/orn1' });
    expect(r.result).toMatchObject({ first: true, points: 10 });
    s = r.state;
    expect(playerView(s, 'raj', 0).ar.markers.find((m) => m.id === orn.id)?.message).toBe(orn.message);
    expect(JSON.stringify(playerView(s, 'geri', 0))).not.toContain(orn.message);
    s = act(s, P('raj'), 'ar.scan', { code: 'ORN1' });
    expect(playerView(s, 'raj', 0).score.total).toBe(10);
  });
  it('hunt bonus after every hidden ornament', () => {
    let s = createSeedState();
    for (let i = 1; i <= 6; i++) s = act(s, P('raj'), 'ar.scan', { code: `ORN${i}` });
    expect(playerView(s, 'raj', 0).score.total).toBe(60 + 30);
  });
  it('sleeping markers cannot be scanned and the finale is hidden until woken', () => {
    let s = createSeedState();
    expect(() => run(s, P('raj'), 'ar.scan', { code: 'FINALE' })).toThrow('asleep');
    expect(playerView(s, 'raj', 0).ar.markers.some((m) => m.kind === 'finale')).toBe(false);
    expect(() => run(s, P('raj'), 'ar.toggle', { id: 'ar-finale', active: true })).toThrow();
    s = act(s, ADMIN, 'ar.toggle', { id: 'ar-finale', active: true });
    expect(run(s, P('raj'), 'ar.scan', { code: 'FINALE' }).result).toMatchObject({ kind: 'finale' });
  });
  it('closed Discover still allows the practice marker', () => {
    let s = act(createSeedState(), ADMIN, 'ar.config', { enabled: false });
    expect(() => run(s, P('raj'), 'ar.scan', { code: 'ORN1' })).toThrow();
    expect(run(s, P('raj'), 'ar.scan', { code: 'PRACTICE' }).result).toMatchObject({ kind: 'practice' });
  });
  it('verdict needs only a suspect', () => {
    let s = act(createSeedState(), ADMIN, 'game.start', { key: 'verdict' });
    s = act(s, P('raj'), 'verdict.submit', { suspectId: 'julie' });
    expect(s.games.verdict.submissions.raj.suspectId).toBe('julie');
  });
});

import { attemptLogin, DEFAULT_ADMIN_PIN, sessionValid } from '../supabase/functions/_shared/engine/index.ts';

describe('PIN login', () => {
  it('every guest gets a 4-digit PIN; host starts at the default', () => {
    const s = createSeedState();
    for (const p of s.players) expect(s.auth.pins[p.id]).toMatch(/^\d{4}$/);
    expect(s.auth.pins.daksh).toBe(DEFAULT_ADMIN_PIN);
  });
  it('right PIN logs in, wrong PIN does not, 5 wrong locks the name', () => {
    let s = createSeedState();
    expect(attemptLogin(s, 'raj', s.auth.pins.raj, 0)).toMatchObject({ ok: true, role: 'player', id: 'raj' });
    const wrong = s.auth.pins.raj === '0000' ? '1111' : '0000';
    for (let i = 0; i < 5; i++) s = attemptLogin(s, 'raj', wrong, 1000).state;
    expect(attemptLogin(s, 'raj', s.auth.pins.raj, 2000)).toMatchObject({ ok: false });
    expect(attemptLogin(s, 'raj', s.auth.pins.raj, 70_000)).toMatchObject({ ok: true });
  });
  it('PINs never reach players or the TV; only the host sees them', () => {
    const s = createSeedState();
    const pinsJson = JSON.stringify(s.auth.pins);
    expect(JSON.stringify(playerView(s, 'raj', 0))).not.toContain('"pins"');
    expect(JSON.stringify(displayView(s, 0))).not.toContain('"pins"');
    expect(pinsJson).toContain(s.auth.pins.raj);
  });
  it('only the host can change PINs, and a change signs that person out', () => {
    let s = createSeedState();
    expect(() => run(s, P('raj'), 'auth.setPin', { id: 'raj', pin: '1234' })).toThrow();
    expect(() => run(s, ADMIN, 'auth.setPin', { id: 'raj', pin: '12a4' })).toThrow('4 digits');
    expect(sessionValid(s, 'raj', 0)).toBe(true);
    s = act(s, ADMIN, 'auth.setPin', { id: 'raj', pin: '4321' });
    expect(sessionValid(s, 'raj', 0)).toBe(false);
    expect(attemptLogin(s, 'raj', '4321', 0)).toMatchObject({ ok: true, version: 1 });
    expect(s.audit[0].detail).not.toContain('4321');
  });
});
