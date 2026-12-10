import type { SportKind } from "./schedule-generator";

export type MatchLite = {
  id: string;
  sport: SportKind;
  season?: string;
  status: string;
  team1_id: string | null;
  team2_id: string | null;
  player1_id: string | null;
  player2_id: string | null;
  score1: number | null;
  score2: number | null;
  details: any;
};

export type StandingRow = {
  id: string;
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
  points: number;
  winRate: number;
  rating: number;
  setsFor?: number;
  setsAgainst?: number;
  goalsFor?: number;
  goalsAgainst?: number;
};

function ensureRow(map: Map<string, StandingRow>, id: string, name: string, baseRating = 1000): StandingRow {
  let r = map.get(id);
  if (!r) {
    r = {
      id,
      name,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      diff: 0,
      points: 0,
      winRate: 0,
      rating: baseRating,
    };
    map.set(id, r);
  }
  return r;
}

export function computeStandings(
  sport: SportKind,
  matches: MatchLite[],
  nameLookup: (id: string) => string,
  baseRatings?: Record<string, number>,
): StandingRow[] {
  const map = new Map<string, StandingRow>();

  for (const m of matches) {
    if (m.sport !== sport) continue;
    if (m.status !== "completed") continue;
    const usesTeams = Boolean(m.team1_id && m.team2_id);
    const id1 = usesTeams ? m.team1_id : m.player1_id;
    const id2 = usesTeams ? m.team2_id : m.player2_id;
    if (!id1 || !id2) continue;

    const s1 = m.score1 ?? 0;
    const s2 = m.score2 ?? 0;
    const r1 = ensureRow(map, id1, nameLookup(id1), baseRatings?.[id1] ?? 1000);
    const r2 = ensureRow(map, id2, nameLookup(id2), baseRatings?.[id2] ?? 1000);
    r1.played++;
    r2.played++;
    r1.pointsFor += s1;
    r1.pointsAgainst += s2;
    r2.pointsFor += s2;
    r2.pointsAgainst += s1;

    if (sport === "voleybol") {
      r1.setsFor = (r1.setsFor ?? 0) + s1;
      r1.setsAgainst = (r1.setsAgainst ?? 0) + s2;
      r2.setsFor = (r2.setsFor ?? 0) + s2;
      r2.setsAgainst = (r2.setsAgainst ?? 0) + s1;
      if (s1 > s2) {
        r1.wins++;
        r2.losses++;
        r1.rating += 25;
        r2.rating -= 12;
        if (s2 <= 1) {
          r1.points += 3;
        } else {
          r1.points += 3;
          r2.points += 1;
        }
      } else {
        r2.wins++;
        r1.losses++;
        r2.rating += 25;
        r1.rating -= 12;
        if (s1 <= 1) {
          r2.points += 3;
        } else {
          r2.points += 3;
          r1.points += 1;
        }
      }
    } else if (sport === "mini_futbol") {
      r1.goalsFor = (r1.goalsFor ?? 0) + s1;
      r1.goalsAgainst = (r1.goalsAgainst ?? 0) + s2;
      r2.goalsFor = (r2.goalsFor ?? 0) + s2;
      r2.goalsAgainst = (r2.goalsAgainst ?? 0) + s1;
      if (s1 > s2) {
        r1.wins++;
        r2.losses++;
        r1.points += 3;
        r1.rating += 25;
        r2.rating -= 12;
      } else if (s1 < s2) {
        r2.wins++;
        r1.losses++;
        r2.points += 3;
        r2.rating += 25;
        r1.rating -= 12;
      } else {
        r1.draws++;
        r2.draws++;
        r1.points += 1;
        r2.points += 1;
        r1.rating += 5;
        r2.rating += 5;
      }
    } else if (sport === "kusht" || sport === "shashka") {
      const res = m.details?.result;
      if (res === "draw" || (res == null && s1 === s2)) {
        r1.draws++;
        r2.draws++;
        r1.points += 0.5;
        r2.points += 0.5;
        r1.rating += 5;
        r2.rating += 5;
      } else if (res === "p1" || (res == null && s1 > s2)) {
        r1.wins++;
        r2.losses++;
        r1.points += 1;
        r1.rating += 20;
        r2.rating -= 10;
      } else if (res === "p2" || (res == null && s2 > s1)) {
        r2.wins++;
        r1.losses++;
        r2.points += 1;
        r2.rating += 20;
        r1.rating -= 10;
      }
    } else if (sport === "stol_tennis") {
      if (s1 > s2) {
        r1.wins++;
        r2.losses++;
        r1.points += 1;
        r1.rating += 20;
        r2.rating -= 10;
      } else if (s2 > s1) {
        r2.wins++;
        r1.losses++;
        r2.points += 1;
        r2.rating += 20;
        r1.rating -= 10;
      }
    }

    r1.diff = r1.pointsFor - r1.pointsAgainst;
    r2.diff = r2.pointsFor - r2.pointsAgainst;
    r1.winRate = r1.played > 0 ? Math.round((r1.wins / r1.played) * 1000) / 10 : 0;
    r2.winRate = r2.played > 0 ? Math.round((r2.wins / r2.played) * 1000) / 10 : 0;
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.diff !== a.diff) return b.diff - a.diff;
    return b.rating - a.rating;
  });
}

/**
 * Computes overall multi-sport team rating across all completed matches.
 */
export function computeOverallTeamStats(
  teams: Array<{ id: string; name: string; rating?: number | null }>,
  matches: MatchLite[],
) {
  const stats: Record<
    string,
    { played: number; wins: number; draws: number; losses: number; rating: number }
  > = {};

  for (const t of teams) {
    stats[t.id] = { played: 0, wins: 0, draws: 0, losses: 0, rating: t.rating ?? 1000 };
  }

  for (const m of matches) {
    if (m.status !== "completed" || !m.team1_id || !m.team2_id) continue;
    const s1 = m.score1 ?? 0;
    const s2 = m.score2 ?? 0;
    const a = stats[m.team1_id];
    const b = stats[m.team2_id];
    if (!a || !b) continue;

    a.played++;
    b.played++;
    const res = m.details?.result;
    const p1Win = res === "p1" || (res !== "p2" && res !== "draw" && s1 > s2);
    const p2Win = res === "p2" || (res !== "p1" && res !== "draw" && s2 > s1);

    if (p1Win) {
      a.wins++;
      b.losses++;
      a.rating += 25;
      b.rating = Math.max(500, b.rating - 10);
    } else if (p2Win) {
      b.wins++;
      a.losses++;
      b.rating += 25;
      a.rating = Math.max(500, a.rating - 10);
    } else {
      a.draws++;
      b.draws++;
      a.rating += 5;
      b.rating += 5;
    }
  }

  return stats;
}

export type ScorerRow = { name: string; team: string; goals: number };

export function computeTopScorers(matches: MatchLite[], teamName: (id: string) => string): ScorerRow[] {
  const map = new Map<string, ScorerRow>();
  for (const m of matches) {
    if (m.sport !== "mini_futbol" || m.status !== "completed") continue;
    const scorers: Array<{ name: string; team_id: string; goals: number }> = m.details?.scorers ?? [];
    for (const s of scorers) {
      const key = `${s.team_id}::${s.name}`;
      const row = map.get(key) ?? { name: s.name, team: teamName(s.team_id), goals: 0 };
      row.goals += s.goals || 0;
      map.set(key, row);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.goals - a.goals);
}

export type MvpRow = {
  playerId: string | null;
  name: string;
  teamId: string | null;
  teamName: string;
  sport: SportKind;
  mvpCount: number;
};

export function computeMatchMvps(
  matches: MatchLite[],
  teamName: (id: string) => string,
): MvpRow[] {
  const map = new Map<string, MvpRow>();
  for (const m of matches) {
    if (m.status !== "completed") continue;
    const playerName = typeof m.details?.mvp_player_name === "string" ? m.details.mvp_player_name.trim() : "";
    if (!playerName) continue;
    const playerId = typeof m.details?.mvp_player_id === "string" ? m.details.mvp_player_id : null;
    const teamId = typeof m.details?.mvp_team_id === "string" ? m.details.mvp_team_id : null;
    const key = `${playerId || playerName.toLowerCase()}::${m.sport}`;
    const existing = map.get(key) ?? {
      playerId,
      name: playerName,
      teamId,
      teamName: teamId ? teamName(teamId) : m.details?.mvp_team_name || "—",
      sport: m.sport,
      mvpCount: 0,
    };
    existing.mvpCount += 1;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.mvpCount - a.mvpCount);
}
