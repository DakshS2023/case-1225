import type { CaseState, GameKey } from './types.ts';

export function totals(state: CaseState): Record<string, number> {
  const t: Record<string, number> = {};
  for (const p of state.players) t[p.id] = 0;
  for (const e of state.scores) if (e.playerId in t) t[e.playerId] += e.points;
  return t;
}

export interface LeaderRow {
  playerId: string;
  name: string;
  detectiveId: string;
  total: number;
  rank: number;
  bonus: number;
  penalty: number;
  games: Partial<Record<GameKey, number>>;
}

/** Standard competition ranking (1,2,2,4). Never includes any murderer information. */
export function leaderboard(state: CaseState): LeaderRow[] {
  const rows: LeaderRow[] = state.players.map((p) => ({
    playerId: p.id,
    name: p.name,
    detectiveId: p.detectiveId,
    total: 0,
    rank: 0,
    bonus: 0,
    penalty: 0,
    games: {},
  }));
  const byId = new Map(rows.map((r) => [r.playerId, r]));
  for (const e of state.scores) {
    const r = byId.get(e.playerId);
    if (!r) continue;
    r.total += e.points;
    if (e.kind === 'bonus' || e.kind === 'deduction') r.bonus += e.points;
    if (e.kind === 'penalty' || e.points < 0) r.penalty += e.points;
    if (e.gameKey) r.games[e.gameKey] = (r.games[e.gameKey] ?? 0) + e.points;
  }
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

export function gameTop(state: CaseState, key: GameKey, n = 5): { name: string; points: number }[] {
  const sum: Record<string, number> = {};
  for (const e of state.scores) if (e.gameKey === key) sum[e.playerId] = (sum[e.playerId] ?? 0) + e.points;
  return Object.entries(sum)
    .map(([id, points]) => ({ name: state.players.find((p) => p.id === id)?.name ?? id, points }))
    .sort((a, b) => b.points - a.points)
    .slice(0, n);
}
