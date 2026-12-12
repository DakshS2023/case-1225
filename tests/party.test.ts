import { describe, expect, it } from 'vitest';
import { applyAction, displayView, playerView, type Actor, type CaseState } from '../supabase/functions/_shared/engine/index.ts';
import { createSeedState, upgradeDoc } from '../supabase/functions/_shared/seed.ts';

const ADMIN: Actor = { role: 'admin' };
const P = (id: string): Actor => ({ role: 'player', playerId: id });
let t = 5_000_000;
const run = (s: CaseState, a: Actor, type: string, p: Record<string, unknown> = {}) => applyAction(s, a, type, p, (t += 1000));
const act = (s: CaseState, a: Actor, type: string, p: Record<string, unknown> = {}) => run(s, a, type, p).state;
const pv = (s: CaseState, id: string) => playerView(s, id, t).party;

describe('Group vs Grinch scoring', () => {
  it('a group win gives +10 Group, a Grinch win gives +10 Grinch (public)', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'silent' });
    s = act(s, ADMIN, 'p.outcome', { key: 'silent', outcome: 'group' });
    s = act(s, ADMIN, 'p.game.start', { key: 'taboo' });
    s = act(s, ADMIN, 'p.outcome', { key: 'taboo', outcome: 'grinch' });
    expect(pv(s, 'karen').score).toMatchObject({ group: 10, grinch: 10 });
    // Deciding again is idempotent (flips the result, never double-counts)
    s = act(s, ADMIN, 'p.outcome', { key: 'taboo', outcome: 'group' });
    expect(pv(s, 'karen').score).toMatchObject({ group: 20, grinch: 0 });
  });
  it('teamwork bonus is public Group points; players cannot award points', () => {
    let s = act(createSeedState(), ADMIN, 'p.bonus', { side: 'group', points: 5, reason: 'Great teamwork' });
    expect(pv(s, 'geri').score.group).toBe(5);
    for (const type of ['p.bonus', 'p.outcome', 'p.mission', 'p.reveal', 'p.count.up']) expect(() => run(s, P('karen'), type, { key: 'silent', outcome: 'group', points: 99, id: 'ms1', status: 'success' })).toThrow();
  });
});

describe('Secret missions', () => {
  it('mission points are secret until the reveal, and only the Grinch sees missions', () => {
    let s = act(createSeedState(), ADMIN, 'p.mission', { id: 'ms4', status: 'success' });
    expect(pv(s, 'julie').mole?.secretPoints).toBe(15);
    expect(pv(s, 'karen').score.grinch).toBe(0);
    expect(pv(s, 'karen').mole).toBeNull();
    const text = s.party.missions[0].description;
    for (const p of s.players.filter((x) => x.id !== 'julie')) expect(JSON.stringify(playerView(s, p.id, 0))).not.toContain(text);
    expect(JSON.stringify(displayView(s, 0))).not.toContain(text);
    s = act(s, ADMIN, 'p.reveal', { step: 0 });
    expect(pv(s, 'karen').reveal?.grinchPoints).toBe(15);
  });
});

describe('Silent Santa', () => {
  it('the phrase goes to speakers only — never the listener or the TV', () => {
    let s = act(createSeedState(), ADMIN, 'p.silent.listener', { playerId: 'karen' });
    s = act(s, ADMIN, 'p.game.start', { key: 'silent' });
    const phrase = s.party.games.silent.phrases[0].text;
    expect(pv(s, 'geri').games.silent.phrase).toBe(phrase);
    expect(pv(s, 'karen').games.silent.phrase).toBeNull();
    expect(JSON.stringify(playerView(s, 'karen', 0))).not.toContain(phrase);
    expect(JSON.stringify(displayView(s, 0))).not.toContain(phrase);
  });
  it('finishing uses the target', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'silent' });
    for (let i = 0; i < 5; i++) s = act(s, ADMIN, 'p.silent.mark', { result: 'right' });
    s = act(s, ADMIN, 'p.game.finish', { key: 'silent' });
    expect(s.party.games.silent.outcome).toBe('group');
  });
});

describe('1–25', () => {
  it('a clash costs a chance and restarts at 0; running out → Grinch wins; reaching 25 → group wins', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'count' });
    for (let i = 0; i < 7; i++) s = act(s, ADMIN, 'p.count.up');
    s = act(s, ADMIN, 'p.count.clash');
    expect(s.party.games.count).toMatchObject({ count: 0, chances: 3 });
    s = act(s, ADMIN, 'p.count.undo');
    expect(s.party.games.count).toMatchObject({ count: 7, chances: 4 });
    for (let i = 0; i < 4; i++) s = act(s, ADMIN, 'p.count.clash');
    expect(s.party.games.count.outcome).toBe('grinch');
    s = act(s, ADMIN, 'p.game.start', { key: 'count' });
    for (let i = 0; i < 25; i++) s = act(s, ADMIN, 'p.count.up');
    expect(s.party.games.count.outcome).toBe('group');
  });
});

describe('Taboo', () => {
  it('phones down: no card on any phone or the TV; only the host scores', () => {
    let s = act(createSeedState(), ADMIN, 'p.taboo.describer', { playerId: 'geri' });
    s = act(s, ADMIN, 'p.game.start', { key: 'taboo' });
    const card = s.party.games.taboo.cards[0];
    for (const id of ['geri', 'karen']) expect(JSON.stringify(playerView(s, id, 0))).not.toContain(card.forbidden[2]);
    expect(JSON.stringify(displayView(s, 0))).not.toContain(card.forbidden[2]);
    expect(() => run(s, P('geri'), 'p.taboo.mark', { result: 'got' })).toThrow();
    s = act(s, ADMIN, 'p.taboo.mark', { result: 'got' });
    expect(pv(s, 'karen').games.taboo.got).toBe(1);
  });
});

describe('Roster', () => {
  it('has the eleven current guests with Jeremy +1', () => {
    const s = createSeedState();
    expect(s.players.map((p) => p.name)).toEqual(['Yashmin', 'Geri', 'Jackie', 'Julie', 'Karen', 'Xinhao', 'Jeremy', 'Sujo', 'Serena', 'Jeremy +1', 'Vikas']);
  });
});

describe('Face Down', () => {
  it('over 50 → Grinch wins, otherwise the group', () => {
    let s = act(createSeedState(), ADMIN, 'p.game.start', { key: 'facedown' });
    for (const r of ['10', '10', '10', '10', '10', '2']) s = act(s, ADMIN, 'p.fd.card', { rank: r });
    s = act(s, ADMIN, 'p.game.finish', { key: 'facedown' });
    expect(s.party.games.facedown.outcome).toBe('grinch');
    expect(pv(s, 'karen').score.grinch).toBe(10);
  });
});

describe('Vote, reveal, upgrade', () => {
  it('votes are private; 7+ correct catches the Grinch', () => {
    let s = act(createSeedState(), ADMIN, 'p.vote.status', { status: 'open' });
    s.players.filter((p) => p.id !== 'julie').forEach((p, i) => (s = act(s, P(p.id), 'p.vote', { suspectId: i < 7 ? 'julie' : p.id === 'karen' ? 'geri' : 'karen' })));
    expect(JSON.stringify(pv(s, 'karen'))).not.toContain('"ballots"');
    expect(displayView(s, 0).party.reveal).toBeNull();
    s = act(s, ADMIN, 'p.reveal', { step: 2 });
    expect(pv(s, 'karen').reveal).toMatchObject({ grinchName: 'Julie', correctCount: 7, caught: true });
  });
  it('older saved data upgrades to the v4 games, keeping PINs', () => {
    const old = createSeedState() as any;
    old.party = { current: null, teams: [] };
    const up = upgradeDoc(old);
    expect(up.party.v).toBe(4);
    expect(Object.keys(up.party.games)).toEqual(['silent', 'count', 'taboo', 'memory', 'facedown']);
    expect(up.auth.pins.julie).toBe('1249');
  });
});
