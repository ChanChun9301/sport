import type { SportKind } from "./schedule-generator";

export type MatchLite = {
  id: string;
  sport: SportKind;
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
  winRate: number; // percentage 0-100
  // sport-specific extras
  setsFor?: number;
  setsAgainst?: number;
  goalsFor?: number;
  goalsAgainst?: number;
};

function ensureRow(map: Map<string, StandingRow>, id: string, name: string): StandingRow {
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
    };
    map.set(id, r);
  }
  return r;
}

export function computeStandings(
  sport: SportKind,
  matches: MatchLite[],
  nameLookup: (id: string) => string,
): StandingRow[] {
  const isTeam = sport === "voleybol" || sport === "mini_futbol";
  const map = new Map<string, StandingRow>();

  for (const m of matches) {
    if (m.sport !== sport) continue;
    if (m.status !== "completed") continue;
    const id1 = isTeam ? m.team1_id : m.player1_id;
    const id2 = isTeam ? m.team2_id : m.player2_id;
    if (!id1 || !id2) continue;
    const s1 = m.score1 ?? 0;
    const s2 = m.score2 ?? 0;
    const r1 = ensureRow(map, id1, nameLookup(id1));
    const r2 = ensureRow(map, id2, nameLookup(id2));
    r1.played++;
    r2.played++;
    r1.pointsFor += s1;
    r1.pointsAgainst += s2;
    r2.pointsFor += s2;
    r2.pointsAgainst += s1;

    if (sport === "voleybol") {
      // sets: best of 3 or 5; details.sets = [{a,b}]
      r1.setsFor = (r1.setsFor ?? 0) + s1;
      r1.setsAgainst = (r1.setsAgainst ?? 0) + s2;
      r2.setsFor = (r2.setsFor ?? 0) + s2;
      r2.setsAgainst = (r2.setsAgainst ?? 0) + s1;
      if (s1 > s2) {
        r1.wins++; r2.losses++;
        // 3-0 or 3-1 => winner 3, loser 0; 3-2 => winner 3, loser 1
        if (s2 <= 1) { r1.points += 3; r2.points += 0; }
        else { r1.points += 3; r2.points += 1; }
      } else {
        r2.wins++; r1.losses++;
        if (s1 <= 1) { r2.points += 3; r1.points += 0; }
        else { r2.points += 3; r1.points += 1; }
      }
    } else if (sport === "mini_futbol") {
      r1.goalsFor = (r1.goalsFor ?? 0) + s1;
      r1.goalsAgainst = (r1.goalsAgainst ?? 0) + s2;
      r2.goalsFor = (r2.goalsFor ?? 0) + s2;
      r2.goalsAgainst = (r2.goalsAgainst ?? 0) + s1;
      if (s1 > s2) { r1.wins++; r2.losses++; r1.points += 3; }
      else if (s1 < s2) { r2.wins++; r1.losses++; r2.points += 3; }
      else { r1.draws++; r2.draws++; r1.points += 1; r2.points += 1; }
    } else if (sport === "kusht" || sport === "shashka") {
      // details.result: 'p1' | 'p2' | 'draw'
      const res = m.details?.result;
      if (res === "draw") {
        r1.draws++; r2.draws++;
        r1.points += 0.5; r2.points += 0.5;
      } else if (res === "p1") {
        r1.wins++; r2.losses++; r1.points += 1;
      } else if (res === "p2") {
        r2.wins++; r1.losses++; r2.points += 1;
      }
    } else if (sport === "stol_tennis") {
      // Maçyň ýeňijisi 1 utuk, utulan 0. Set hasaby score1/score2-de saklanýar.
      if (s1 > s2) { r1.wins++; r2.losses++; r1.points += 1; }
      else if (s2 > s1) { r2.wins++; r1.losses++; r2.points += 1; }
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
    return b.winRate - a.winRate;
  });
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
