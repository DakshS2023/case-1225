import { describe, expect, it } from 'vitest';
import { applyAction, displayView, playerView, type Actor, type CaseState } from '../supabase/functions/_shared/engine/index.ts';
import { createSeedState, upgradeDoc } from '../supabase/functions/_shared/seed.ts';

const ADMIN: Actor = { role: 'admin' };
const P = (id: string): Actor => ({ role: 'player', playerId: id });
let t = 5_000_000;
const run = (s: CaseState, a: Actor, type: string, p: Record<string, unknown> = {}) => applyAction(s, a, type, p, (t += 1000));
const act = (s: CaseState, a: Actor, type: string, p: Record<string, unknown> = {}) => run(s, a, type, p).state;
const pv = (s: CaseState, id: string) => playerView(s, id, t).party;

describe('Teams and team points', () => {
  it('awards placings to teams, credits members individually, and keeps credits separate', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'chaos' });
    s = act(s, ADMIN, 'p.placings', { key: 'chaos', placings: { holly: 1, ivy: 2, mistletoe: 3 } });
    for (const ch of s.party.games.chaos.challenges) s = act(s, ADMIN, 'p.chaos.result', { id: ch.id, teamId: 'holly', completed: true });
    s = act(s, ADMIN, 'p.award', { key: 'chaos' });
    const st = pv(s, 'raj').standings;
    expect(st.find((r) => r.teamId === 'holly')!.points).toBe(25); // 20 + 5 all-challenges bonus
    expect(st.find((r) => r.teamId === 'ivy')!.points).toBe(12);
    expect(st.find((r) => r.teamId === 'mistletoe')!.points).toBe(6);
    expect(pv(s, 'raj').myPoints).toBe(25);
    expect(pv(s, 'raj').credits.balance).toBe(50 + 20);
    // Awarding twice is idempotent
    s = act(s, ADMIN, 'p.award', { key: 'chaos' });
    expect(pv(s, 'raj').myPoints).toBe(25);
  });
  it('points earned stay with the players who earned them after teams rotate', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'chaos' });
    s = act(s, ADMIN, 'p.placings', { key: 'chaos', placings: { holly: 1 } });
    s = act(s, ADMIN, 'p.award', { key: 'chaos' });
    s = act(s, ADMIN, 'p.teams.shuffle');
    expect(pv(s, 'raj').myPoints).toBe(20);
  });
  it('players cannot award points or change teams', () => {
    const s = createSeedState();
    for (const type of ['p.award', 'p.points.adjust', 'p.credits.adjust', 'p.teams.shuffle', 'p.mole.mission', 'p.reveal']) expect(() => run(s, P('raj'), type, { key: 'chaos', teamId: 'holly', points: 99, playerId: 'raj', amount: 999 })).toThrow();
  });
});

describe('Face Down (v3)', () => {
  it('odd subtract, even add, J/Q/K zero, over 50 => Grinch wins; Double Trouble doubles the next card only', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'facedown' });
    s = act(s, ADMIN, 'p.mole.power', { key: 'facedown', op: 'enable' });
    s = act(s, P('julie'), 'p.mole.use', { key: 'facedown' });
    s = act(s, ADMIN, 'p.mole.power', { key: 'facedown', op: 'approve' });
    for (const r of ['10', '3', 'K', '10', '10', '10']) s = act(s, ADMIN, 'p.fd.card', { rank: r });
    expect(pv(s, 'raj').games.facedown.total).toBe(20 - 3 + 0 + 30); // first 10 doubled
    const out = run(s, ADMIN, 'p.fd.resolve');
    expect(out.result).toMatchObject({ total: 47, outcome: 'investigators' });
    expect(pv(out.state, 'raj').standings.every((r) => r.points === 20)).toBe(true);
  });
});

describe('The Christmas Heist', () => {
  it('auto-checks configured answers, records hints with a point cost, ranks by finish order', () => {
    let s = createSeedState();
    s = act(s, ADMIN, 'p.game.config', { key: 'heist', patch: { stages: s.party.games.heist.stages.map((st, i) => ({ ...st, answer: `A${i}`, hints: ['h'] })) } });
    s = act(s, ADMIN, 'p.game.start', { key: 'heist' });
    s = act(s, P('raj'), 'p.heist.hint');
    expect(run(s, P('raj'), 'p.heist.answer', { answer: 'nope' }).result).toMatchObject({ correct: false });
    for (let i = 0; i < 4; i++) s = act(s, P(i % 2 ? 'karen' : 'raj'), 'p.heist.answer', { answer: `a${i}` });
    for (let i = 0; i < 4; i++) s = act(s, P('geri'), 'p.heist.answer', { answer: `A${i}` });
    expect(s.party.games.heist.placings).toMatchObject({ holly: 1, ivy: 2 });
    s = act(s, ADMIN, 'p.award', { key: 'heist' });
    expect(pv(s, 'raj').myPoints).toBe(20 - 3);
  });
  it('stages without an answer wait for the host to verify', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'heist' });
    expect(run(s, P('raj'), 'p.heist.answer', { answer: 'gold' }).result).toMatchObject({ pending: true });
    s = act(s, P('raj'), 'p.heist.answer', { answer: 'gold' });
    s = act(s, ADMIN, 'p.heist.verify', { teamId: 'holly', approve: true });
    expect(s.party.games.heist.progress.holly.stage).toBe(1);
  });
});

describe('The Christmas Auction', () => {
  it('sealed bids are private, over-balance bids rejected, winner pays credits and alone sees the contents', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'auction' });
    s = act(s, ADMIN, 'p.env.open', { id: 'env-a' });
    expect(() => run(s, P('raj'), 'p.bid', { envelopeId: 'env-a', amount: 55 })).toThrow('only have');
    expect(() => run(s, P('raj'), 'p.bid', { envelopeId: 'env-a', amount: 12 })).toThrow('steps');
    s = act(s, P('raj'), 'p.bid', { envelopeId: 'env-a', amount: 30 });
    s = act(s, P('geri'), 'p.bid', { envelopeId: 'env-a', amount: 25 });
    const geriView = pv(s, 'geri').games.auction.envelopes.find((e) => e.id === 'env-a')!;
    expect(geriView.myBid).toBe(25);
    expect(JSON.stringify(pv(s, 'geri'))).not.toContain('"amount":30');
    s = act(s, ADMIN, 'p.env.close', { id: 'env-a' });
    const contents = s.party.games.auction.envelopes[0].contents;
    expect(pv(s, 'raj').credits.balance).toBe(20);
    expect(pv(s, 'raj').standings.every((r) => r.points === 0)).toBe(true); // credits never touch team points
    expect(pv(s, 'raj').games.auction.envelopes[0].contents).toBe(contents);
    expect(JSON.stringify(pv(s, 'geri').games.auction)).not.toContain(contents);
    expect(JSON.stringify(displayView(s, 0).party)).not.toContain(contents);
    s = act(s, P('raj'), 'p.env.share', { envelopeId: 'env-a' });
    expect(pv(s, 'geri').games.auction.envelopes[0].contents).toBe(contents);
  });
  it("Santa's Secret raises one envelope's minimum after host approval", () => {
    let s = act(createSeedState(), ADMIN, 'p.mole.power', { key: 'auction', op: 'enable' });
    s = act(s, P('julie'), 'p.mole.use', { key: 'auction', envelopeId: 'env-b' });
    s = act(s, ADMIN, 'p.mole.power', { key: 'auction', op: 'approve' });
    expect(pv(s, 'raj').games.auction.envelopes.find((e) => e.id === 'env-b')!.minBid).toBe(20);
  });
});

describe('The Grinch stays secret', () => {
  it('only the Grinch and the host see missions, powers and the Grinch score', () => {
    let s = act(createSeedState(), ADMIN, 'p.mole.mission', { key: 'chaos', status: 'active' });
    s = act(s, ADMIN, 'p.mole.mission', { key: 'chaos', status: 'success' });
    const mission = s.party.mole.missions.chaos.text;
    expect(pv(s, 'julie').mole?.score).toBe(20);
    for (const p of s.players.filter((x) => x.id !== 'julie')) {
      const json = JSON.stringify(playerView(s, p.id, 0));
      expect(json).not.toContain(mission);
      expect(json).not.toContain('Double Trouble');
      expect(pv(s, p.id).mole).toBeNull();
    }
    const tv = JSON.stringify(displayView(s, 0));
    expect(tv).not.toContain(mission);
    expect(tv).not.toContain('Double Trouble');
  });
  it('non-Grinches cannot use powers; powers need host approval', () => {
    let s = act(createSeedState(), ADMIN, 'p.mole.power', { key: 'final', op: 'enable' });
    expect(() => run(s, P('raj'), 'p.mole.use', { key: 'final' })).toThrow('Not available');
    s = act(s, P('julie'), 'p.mole.use', { key: 'final', text: 'Silence!' });
    expect(s.party.games.final.interruption).toBeNull();
    s = act(s, ADMIN, 'p.mole.power', { key: 'final', op: 'approve' });
    expect(s.party.games.final.interruption?.text).toBe('Silence!');
    expect(() => run(s, P('julie'), 'p.mole.use', { key: 'final' })).toThrow();
  });
});

describe('Final Mission, vote and reveal', () => {
  it('completing all three stages awards every team', () => {
    let s = createSeedState();
    s = act(s, ADMIN, 'p.game.config', { key: 'final', patch: { memory: [{ question: 'Q', answer: 'snow' }], logic: { text: 'L', answer: '42' }, code: { text: 'C', answer: '1225' } } });
    s = act(s, ADMIN, 'p.game.start', { key: 'final' });
    expect(() => run(s, P('raj'), 'p.final.answer', { stage: 'logic', answer: '42' })).toThrow('previous');
    const qid = s.party.games.final.memory[0].id;
    s = act(s, P('raj'), 'p.final.answer', { stage: 'memory', answers: { [qid]: 'Snow' } });
    s = act(s, P('geri'), 'p.final.answer', { stage: 'logic', answer: '42' });
    s = act(s, P('vikas'), 'p.final.answer', { stage: 'code', answer: '1225' });
    expect(s.party.games.final.outcome).toBe('complete');
    expect(pv(s, 'raj').standings.every((r) => r.points === 20)).toBe(true);
  });
  it('votes are private; investigators win with 7+ correct; reveal exposes the Grinch only after', () => {
    let s = act(createSeedState(), ADMIN, 'p.vote.status', { status: 'open' });
    const voters = s.players.filter((p) => p.id !== 'julie');
    voters.forEach((p, i) => (s = act(s, P(p.id), 'p.vote', { suspectId: i < 7 ? 'julie' : 'raj' === p.id ? 'geri' : 'raj', reason: 'hunch' })));
    expect(() => run(s, P('geri'), 'p.vote', { suspectId: 'julie' })).toThrow('already');
    expect(() => run(s, P('julie'), 'p.vote', { suspectId: 'julie' })).toThrow('yourself');
    expect(JSON.stringify(pv(s, 'raj'))).not.toContain('"ballots"');
    expect(pv(s, 'raj').reveal).toBeNull();
    expect(JSON.stringify(displayView(s, 0).party)).not.toMatch(/moleName|moleId|"ballots"/);
    expect(displayView(s, 0).party.reveal).toBeNull();
    s = act(s, ADMIN, 'p.reveal', { step: 0 });
    const r = pv(s, 'raj').reveal!;
    expect(r.moleName).toBe('Julie');
    expect(r.correctCount).toBe(7);
    expect(r.outcome).toBe('investigators');
  });
  it('old saved data upgrades in place, keeping PINs', () => {
    const old = createSeedState() as any;
    const pins = { ...old.auth.pins };
    delete old.party;
    const up = upgradeDoc(old);
    expect(up.party.teams).toHaveLength(3);
    expect(up.auth.pins).toEqual(pins);
  });
});
