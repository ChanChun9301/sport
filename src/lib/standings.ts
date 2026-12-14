import type { SportKind } from "./schedule-generator";
import { formatMatchScoreSummary, getMatchSportLabel } from "./sports";

export type MatchLite = {
  id: string;
  sport: SportKind | string;
  season?: string;
  match_date?: string;
  match_time?: string;
  round_number?: number;
  venue?: string;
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

export type FormResult = "W" | "D" | "L";

export type InstituteStandingRow = {
  id: string;
  name: string;
  logoUrl: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  scoredFor: number;
  scoredAgainst: number;
  diff: number;
  winRate: number;
  points: number;
  rating: number;
  ratingDelta: number;
  sportsCount: number;
  form: FormResult[];
};

/**
 * Computes a comprehensive tournament standings table across all competing institute teams
 * with points, goal/set differences, win percentage, recent form, and match outcomes.
 */
export function computeInstituteStandings(
  teams: Array<{ id: string; name: string; logo_url?: string | null; rating?: number | null }>,
  matches: MatchLite[],
  opts?: { sport?: string; includeHoliday?: boolean },
): InstituteStandingRow[] {
  const sportScope = opts?.sport ?? "all";
  const includeHoliday = opts?.includeHoliday ?? sportScope === "holiday";

  const map = new Map<string, InstituteStandingRow>();
  const baseRatingMap = new Map<string, number>();
  const sportSets = new Map<string, Set<string>>();

  for (const t of teams) {
    const base = t.rating ?? 1000;
    baseRatingMap.set(t.id, base);
    sportSets.set(t.id, new Set<string>());
    map.set(t.id, {
      id: t.id,
      name: t.name,
      logoUrl: t.logo_url ?? null,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      scoredFor: 0,
      scoredAgainst: 0,
      diff: 0,
      winRate: 0,
      points: 0,
      rating: base,
      ratingDelta: 0,
      sportsCount: 0,
      form: [],
    });
  }

  const orderedMatches = [...matches].sort((a, b) =>
    String(a.match_date ?? "").localeCompare(String(b.match_date ?? "")),
  );

  for (const m of orderedMatches) {
    if (m.status !== "completed") continue;
    const isHoliday = m.details?.stage === "holiday";

    if (sportScope === "holiday") {
      if (!isHoliday) continue;
    } else {
      if (sportScope !== "all" && m.sport !== sportScope) continue;
      if (!includeHoliday && isHoliday && m.details?.exclude_from_league !== false) continue;
    }

    const sportKey =
      m.sport === "custom" && m.details?.custom_sport_name
        ? `custom:${String(m.details.custom_sport_name).trim().toLowerCase()}`
        : String(m.sport);

    const pushForm = (teamId: string, result: FormResult) => {
      const row = map.get(teamId);
      if (!row) return;
      row.form.push(result);
      if (row.form.length > 5) row.form.shift();
    };

    if (!m.team1_id || !m.team2_id) {
      const participants = Array.isArray(m.details?.participants) ? m.details.participants : [];
      if (participants.length === 0) continue;

      const teamEntries = participants.filter(
        (p: any) => p?.kind === "team" && typeof p.ref_id === "string" && map.has(p.ref_id),
      );
      if (teamEntries.length === 0) continue;

      const rankedCount = participants.filter((p: any) => p?.rank != null).length;
      const firstPlaceCount = participants.filter((p: any) => Number(p?.rank) === 1).length;
      const scoreUnit = m.details?.score_unit;
      const seenTeamIds = new Set<string>();

      for (const p of teamEntries) {
        const tid = String(p.ref_id);
        if (seenTeamIds.has(tid)) continue;
        seenTeamIds.add(tid);
        const r = map.get(tid);
        if (!r) continue;

        sportSets.get(tid)?.add(sportKey);
        r.played++;
        if (
          scoreUnit !== "sekunt" &&
          p.score !== null &&
          p.score !== undefined &&
          !Number.isNaN(Number(p.score))
        ) {
          r.scoredFor += Math.max(0, Number(p.score));
        }

        const pRank = p.rank != null ? Number(p.rank) : null;
        if (rankedCount > 0 && pRank !== null) {
          if (pRank === 1 && firstPlaceCount > 1) {
            r.draws++;
            r.points += 1;
            r.rating += 5;
            pushForm(tid, "D");
          } else if (pRank === 1) {
            r.wins++;
            r.points += 3;
            r.rating += 25;
            pushForm(tid, "W");
          } else {
            r.losses++;
            r.rating = Math.max(500, r.rating - 5);
            pushForm(tid, "L");
          }
        } else if (
          typeof m.details?.winner_name === "string" &&
          m.details.winner_name.trim() &&
          m.details.winner_name.trim() === String(p.name ?? "").trim()
        ) {
          r.wins++;
          r.points += 3;
          r.rating += 25;
          pushForm(tid, "W");
        }

        r.diff = r.scoredFor - r.scoredAgainst;
        r.winRate = r.played > 0 ? Math.round((r.wins / r.played) * 1000) / 10 : 0;
      }
      continue;
    }

    const r1 = map.get(m.team1_id);
    const r2 = map.get(m.team2_id);
    if (!r1 || !r2) continue;

    sportSets.get(m.team1_id)?.add(sportKey);
    sportSets.get(m.team2_id)?.add(sportKey);

    const s1 = Math.max(0, Number(m.score1 ?? 0));
    const s2 = Math.max(0, Number(m.score2 ?? 0));

    r1.played++;
    r2.played++;
    r1.scoredFor += s1;
    r1.scoredAgainst += s2;
    r2.scoredFor += s2;
    r2.scoredAgainst += s1;

    const res = m.details?.result;
    const winnerSide = m.details?.winner_side;
    const p1Win = winnerSide === "t1" || res === "p1" || (winnerSide !== "t2" && winnerSide !== "draw" && res !== "p2" && res !== "draw" && s1 > s2);
    const p2Win = winnerSide === "t2" || res === "p2" || (winnerSide !== "t1" && winnerSide !== "draw" && res !== "p1" && res !== "draw" && s2 > s1);

    if (m.sport === "voleybol") {
      if (p1Win) {
        r1.wins++;
        r2.losses++;
        r1.points += 3;
        if (s2 >= 2) r2.points += 1;
        r1.rating += 25;
        r2.rating = Math.max(500, r2.rating - 12);
        pushForm(m.team1_id, "W");
        pushForm(m.team2_id, "L");
      } else if (p2Win) {
        r2.wins++;
        r1.losses++;
        r2.points += 3;
        if (s1 >= 2) r1.points += 1;
        r2.rating += 25;
        r1.rating = Math.max(500, r1.rating - 12);
        pushForm(m.team1_id, "L");
        pushForm(m.team2_id, "W");
      } else {
        r1.draws++;
        r2.draws++;
        r1.points += 1;
        r2.points += 1;
        r1.rating += 5;
        r2.rating += 5;
        pushForm(m.team1_id, "D");
        pushForm(m.team2_id, "D");
      }
    } else if (m.sport === "kusht" || m.sport === "shashka") {
      if (p1Win) {
        r1.wins++;
        r2.losses++;
        r1.points += 1;
        r1.rating += 20;
        r2.rating = Math.max(500, r2.rating - 10);
        pushForm(m.team1_id, "W");
        pushForm(m.team2_id, "L");
      } else if (p2Win) {
        r2.wins++;
        r1.losses++;
        r2.points += 1;
        r2.rating += 20;
        r1.rating = Math.max(500, r1.rating - 10);
        pushForm(m.team1_id, "L");
        pushForm(m.team2_id, "W");
      } else {
        r1.draws++;
        r2.draws++;
        r1.points += 0.5;
        r2.points += 0.5;
        r1.rating += 5;
        r2.rating += 5;
        pushForm(m.team1_id, "D");
        pushForm(m.team2_id, "D");
      }
    } else {
      // mini_futbol, stol_tennis, custom holiday sports
      if (p1Win) {
        r1.wins++;
        r2.losses++;
        r1.points += 3;
        r1.rating += 25;
        r2.rating = Math.max(500, r2.rating - 12);
        pushForm(m.team1_id, "W");
        pushForm(m.team2_id, "L");
      } else if (p2Win) {
        r2.wins++;
        r1.losses++;
        r2.points += 3;
        r2.rating += 25;
        r1.rating = Math.max(500, r1.rating - 12);
        pushForm(m.team1_id, "L");
        pushForm(m.team2_id, "W");
      } else {
        r1.draws++;
        r2.draws++;
        r1.points += 1;
        r2.points += 1;
        r1.rating += 5;
        r2.rating += 5;
        pushForm(m.team1_id, "D");
        pushForm(m.team2_id, "D");
      }
    }

    r1.diff = r1.scoredFor - r1.scoredAgainst;
    r2.diff = r2.scoredFor - r2.scoredAgainst;
    r1.winRate = r1.played > 0 ? Math.round((r1.wins / r1.played) * 1000) / 10 : 0;
    r2.winRate = r2.played > 0 ? Math.round((r2.wins / r2.played) * 1000) / 10 : 0;
  }

  for (const r of map.values()) {
    const base = baseRatingMap.get(r.id) ?? 1000;
    r.ratingDelta = r.rating - base;
    r.sportsCount = sportSets.get(r.id)?.size ?? 0;
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.scoredFor !== a.scoredFor) return b.scoredFor - a.scoredFor;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return a.name.localeCompare(b.name);
  });
}

export type ScorerRow = { name: string; team: string; goals: number };

export type PlayerMatchStatEntry = {
  player_id?: string | null;
  name: string;
  team_id: string | null;
  goals?: number;
  assists?: number;
  yellow_cards?: number;
  red_cards?: number;
};

export type PlayerLeaderboardRow = {
  key: string;
  playerId: string | null;
  name: string;
  teamId: string | null;
  teamName: string;
  matchesPlayed: number;
  goals: number;
  assists: number;
  contributions: number;
  yellowCards: number;
  redCards: number;
  netScore: number;
  sports: string[];
};

export type TeamGoalAssistRow = {
  teamId: string;
  teamName: string;
  goals: number;
  assists: number;
  contributions: number;
  yellowCards: number;
  redCards: number;
  playersCount: number;
};

function getMatchPlayerEntries(m: MatchLite): PlayerMatchStatEntry[] {
  const rawStats = Array.isArray(m.details?.player_stats) ? m.details.player_stats : [];
  if (rawStats.length > 0) {
    return rawStats
      .filter((s: any) => typeof s?.name === "string" && s.name.trim())
      .map((s: any) => ({
        player_id: s.player_id ?? null,
        name: String(s.name).trim(),
        team_id: s.team_id ?? null,
        goals: Number(s.goals) || 0,
        assists: Number(s.assists) || 0,
        yellow_cards: Number(s.yellow_cards) || 0,
        red_cards: Number(s.red_cards) || 0,
      }));
  }

  const rawScorers = Array.isArray(m.details?.scorers) ? m.details.scorers : [];
  return rawScorers
    .filter((s: any) => typeof s?.name === "string" && s.name.trim())
    .map((s: any) => ({
      player_id: s.player_id ?? null,
      name: String(s.name).trim(),
      team_id: s.team_id ?? null,
      goals: Number(s.goals) || 0,
      assists: 0,
      yellow_cards: 0,
      red_cards: 0,
    }));
}

export function computeTopScorers(matches: MatchLite[], teamName: (id: string) => string): ScorerRow[] {
  const map = new Map<string, ScorerRow>();
  for (const m of matches) {
    if (m.sport !== "mini_futbol" || m.status !== "completed") continue;
    const entries = getMatchPlayerEntries(m);
    for (const s of entries) {
      const goals = s.goals || 0;
      if (goals <= 0) continue;
      const key = `${s.team_id ?? "none"}::${s.name.toLowerCase()}`;
      const row = map.get(key) ?? {
        name: s.name,
        team: s.team_id ? teamName(s.team_id) : "—",
        goals: 0,
      };
      row.goals += goals;
      map.set(key, row);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.goals - a.goals);
}

export function computePlayerLeaderboard(
  matches: MatchLite[],
  teamName: (id: string) => string,
  clubPlayers?: Array<{ id: string; team_id: string; full_name: string }>,
): PlayerLeaderboardRow[] {
  const playerById = new Map<string, { id: string; team_id: string; full_name: string }>();
  const playerByTeamName = new Map<string, { id: string; team_id: string; full_name: string }>();
  const playerByName = new Map<string, { id: string; team_id: string; full_name: string }>();

  for (const cp of clubPlayers ?? []) {
    playerById.set(cp.id, cp);
    const norm = cp.full_name.trim().toLowerCase();
    playerByTeamName.set(`${cp.team_id}::${norm}`, cp);
    if (!playerByName.has(norm)) playerByName.set(norm, cp);
  }

  type Acc = {
    row: PlayerLeaderboardRow;
    matchIds: Set<string>;
    sportSet: Set<string>;
  };
  const map = new Map<string, Acc>();

  const ensureAcc = (
    rawId: string | null | undefined,
    rawName: string,
    rawTeamId: string | null | undefined,
  ): Acc => {
    const trimmedName = rawName.trim();
    const norm = trimmedName.toLowerCase();
    const matched =
      (rawId ? playerById.get(rawId) : undefined) ??
      (rawTeamId ? playerByTeamName.get(`${rawTeamId}::${norm}`) : undefined) ??
      playerByName.get(norm);

    const resolvedId = rawId || matched?.id || null;
    const resolvedTeamId = rawTeamId ?? matched?.team_id ?? null;
    const resolvedName = matched?.full_name ?? trimmedName;
    const key = resolvedId
      ? `id::${resolvedId}`
      : `${resolvedTeamId ?? "none"}::${norm}`;

    let acc = map.get(key);
    if (!acc) {
      acc = {
        row: {
          key,
          playerId: resolvedId,
          name: resolvedName,
          teamId: resolvedTeamId,
          teamName: resolvedTeamId ? teamName(resolvedTeamId) : "—",
          matchesPlayed: 0,
          goals: 0,
          assists: 0,
          contributions: 0,
          yellowCards: 0,
          redCards: 0,
          netScore: 0,
          sports: [],
        },
        matchIds: new Set<string>(),
        sportSet: new Set<string>(),
      };
      map.set(key, acc);
    } else if (acc.row.teamName === "—" && resolvedTeamId) {
      acc.row.teamId = resolvedTeamId;
      acc.row.teamName = teamName(resolvedTeamId);
    }
    return acc;
  };

  for (const m of matches) {
    if (m.status !== "completed") continue;

    const entries = getMatchPlayerEntries(m);
    for (const s of entries) {
      if (!s.name.trim()) continue;
      const acc = ensureAcc(s.player_id, s.name, s.team_id);
      acc.matchIds.add(m.id);
      acc.sportSet.add(m.sport);
      acc.row.goals += Math.max(0, s.goals ?? 0);
      acc.row.assists += Math.max(0, s.assists ?? 0);
      acc.row.yellowCards += Math.max(0, s.yellow_cards ?? 0);
      acc.row.redCards += Math.max(0, s.red_cards ?? 0);
    }

    // Count lineup appearances for players who already appear in player stats (without inventing zero-stat rows)
    const team1Slots = Array.isArray(m.details?.lineups?.team1) ? m.details.lineups.team1 : [];
    const team2Slots = Array.isArray(m.details?.lineups?.team2) ? m.details.lineups.team2 : [];
    for (const [slots, tid] of [
      [team1Slots, m.team1_id],
      [team2Slots, m.team2_id],
    ] as const) {
      for (const slot of slots) {
        const sName = typeof slot?.player_name === "string" ? slot.player_name.trim() : "";
        if (!sName) continue;
        const pid = slot?.player_id ? `id::${slot.player_id}` : `${tid ?? "none"}::${sName.toLowerCase()}`;
        const existing = map.get(pid);
        if (existing) {
          existing.matchIds.add(m.id);
          existing.sportSet.add(m.sport);
        }
      }
    }
  }

  return Array.from(map.values())
    .map(({ row, matchIds, sportSet }) => {
      const contributions = row.goals + row.assists;
      const netScore = row.goals * 3 + row.assists * 2 - row.yellowCards - row.redCards * 3;
      return {
        ...row,
        matchesPlayed: matchIds.size,
        contributions,
        netScore,
        sports: Array.from(sportSet),
      };
    })
    .sort((a, b) => {
      if (b.netScore !== a.netScore) return b.netScore - a.netScore;
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      const aCards = a.yellowCards + a.redCards * 2;
      const bCards = b.yellowCards + b.redCards * 2;
      if (aCards !== bCards) return aCards - bCards;
      return a.name.localeCompare(b.name);
    });
}

export function computeTeamGoalAssistSummary(rows: PlayerLeaderboardRow[]): TeamGoalAssistRow[] {
  const map = new Map<string, TeamGoalAssistRow>();
  for (const r of rows) {
    const tid = r.teamId ?? r.teamName;
    let entry = map.get(tid);
    if (!entry) {
      entry = {
        teamId: tid,
        teamName: r.teamName,
        goals: 0,
        assists: 0,
        contributions: 0,
        yellowCards: 0,
        redCards: 0,
        playersCount: 0,
      };
      map.set(tid, entry);
    }
    entry.goals += r.goals;
    entry.assists += r.assists;
    entry.contributions += r.contributions;
    entry.yellowCards += r.yellowCards;
    entry.redCards += r.redCards;
    entry.playersCount += 1;
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.contributions !== a.contributions) return b.contributions - a.contributions;
    if (b.goals !== a.goals) return b.goals - a.goals;
    return b.assists - a.assists;
  });
}

export type MvpRow = {
  playerId: string | null;
  name: string;
  teamId: string | null;
  teamName: string;
  sport: string;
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

export type TeamMatchHistoryItem = {
  matchId: string;
  date: string;
  time: string;
  roundNumber: number | null;
  sport: string;
  sportLabel: string;
  opponentLabel: string;
  scoreLabel: string;
  outcome: FormResult;
  scoredFor: number;
  scoredAgainst: number;
  pointsEarned: number;
  ratingDelta: number;
  cumulativePoints: number;
  venue: string;
  isHoliday: boolean;
};

export type PointsTimelinePoint = {
  step: string;
  date: string;
  [teamKey: string]: string | number;
};

export type TeamPointsDynamicsResult = {
  historyByTeam: Record<string, TeamMatchHistoryItem[]>;
  trackedTeams: Array<{ id: string; name: string; totalPoints: number; rating: number }>;
  timeline: PointsTimelinePoint[];
};

export function computeTeamPointsDynamics(
  teams: Array<{ id: string; name: string; rating?: number | null }>,
  matches: MatchLite[],
  opts?: { sport?: string; includeHoliday?: boolean; maxTeams?: number; selectedTeamIds?: string[] },
): TeamPointsDynamicsResult {
  const sportScope = opts?.sport ?? "all";
  const includeHoliday = opts?.includeHoliday ?? sportScope === "holiday";
  const maxTeams = opts?.maxTeams ?? 6;

  const teamNameMap = new Map<string, string>();
  const cumulativePts = new Map<string, number>();
  const runningRating = new Map<string, number>();
  const historyByTeam: Record<string, TeamMatchHistoryItem[]> = {};

  for (const t of teams) {
    teamNameMap.set(t.id, t.name);
    cumulativePts.set(t.id, 0);
    runningRating.set(t.id, t.rating ?? 1000);
    historyByTeam[t.id] = [];
  }

  const filtered = matches
    .filter((m) => {
      if (m.status !== "completed") return false;
      const isHoliday = m.details?.stage === "holiday";
      if (sportScope === "holiday") return isHoliday;
      if (sportScope !== "all" && m.sport !== sportScope) return false;
      if (!includeHoliday && isHoliday && m.details?.exclude_from_league !== false) return false;
      return true;
    })
    .sort((a, b) => {
      const da = String(a.match_date ?? "");
      const db = String(b.match_date ?? "");
      if (da !== db) return da.localeCompare(db);
      const ta = String(a.match_time ?? "");
      const tb = String(b.match_time ?? "");
      if (ta !== tb) return ta.localeCompare(tb);
      const ra = Number(a.round_number ?? 0);
      const rb = Number(b.round_number ?? 0);
      if (ra !== rb) return ra - rb;
      return a.id.localeCompare(b.id);
    });

  const dateSnapshots = new Map<string, Record<string, number>>();

  const recordSnapshot = (dateKey: string) => {
    const snap: Record<string, number> = {};
    for (const [tid, pts] of cumulativePts.entries()) {
      snap[tid] = pts;
    }
    dateSnapshots.set(dateKey, snap);
  };

  for (const m of filtered) {
    const dateKey = m.match_date?.trim() || "Senesiz";
    const timeStr = m.match_time?.slice(0, 5) || "";
    const sportLabel = getMatchSportLabel(m);
    const isHoliday = m.details?.stage === "holiday";
    const venue = m.venue?.trim() || "";
    const roundNumber = m.round_number ?? null;

    if (!m.team1_id || !m.team2_id) {
      const participants = Array.isArray(m.details?.participants) ? m.details.participants : [];
      if (participants.length === 0) continue;

      const teamEntries = participants.filter(
        (p: any) => p?.kind === "team" && typeof p.ref_id === "string" && teamNameMap.has(p.ref_id),
      );
      if (teamEntries.length === 0) continue;

      const rankedCount = participants.filter((p: any) => p?.rank != null).length;
      const firstPlaceCount = participants.filter((p: any) => Number(p?.rank) === 1).length;
      const scoreUnit = m.details?.score_unit;
      const scoreSummary = formatMatchScoreSummary(m);
      const seenTeamIds = new Set<string>();

      for (const p of teamEntries) {
        const tid = String(p.ref_id);
        if (seenTeamIds.has(tid)) continue;
        seenTeamIds.add(tid);

        const scored =
          scoreUnit !== "sekunt" &&
          p.score !== null &&
          p.score !== undefined &&
          !Number.isNaN(Number(p.score))
            ? Math.max(0, Number(p.score))
            : 0;

        let outcome: FormResult = "L";
        let ptsEarned = 0;
        let rDelta = 0;

        const pRank = p.rank != null ? Number(p.rank) : null;
        if (rankedCount > 0 && pRank !== null) {
          if (pRank === 1 && firstPlaceCount > 1) {
            outcome = "D";
            ptsEarned = 1;
            rDelta = 5;
          } else if (pRank === 1) {
            outcome = "W";
            ptsEarned = 3;
            rDelta = 25;
          } else {
            outcome = "L";
            ptsEarned = 0;
            rDelta = -5;
          }
        } else if (
          typeof m.details?.winner_name === "string" &&
          m.details.winner_name.trim() &&
          m.details.winner_name.trim() === String(p.name ?? "").trim()
        ) {
          outcome = "W";
          ptsEarned = 3;
          rDelta = 25;
        }

        const nextPts = (cumulativePts.get(tid) ?? 0) + ptsEarned;
        cumulativePts.set(tid, nextPts);
        const prevRating = runningRating.get(tid) ?? 1000;
        runningRating.set(tid, Math.max(500, prevRating + rDelta));

        const otherCount = Math.max(0, participants.length - 1);
        const rankSuffix = pRank != null ? ` (${pRank}-nji orun)` : "";
        historyByTeam[tid].push({
          matchId: m.id,
          date: dateKey,
          time: timeStr,
          roundNumber,
          sport: String(m.sport),
          sportLabel,
          opponentLabel: `${otherCount} gatnaşyjy bilen ýaryş${rankSuffix}`,
          scoreLabel: p.score != null ? `${p.score}${scoreUnit ? ` ${scoreUnit}` : ""}` : scoreSummary,
          outcome,
          scoredFor: scored,
          scoredAgainst: 0,
          pointsEarned: ptsEarned,
          ratingDelta: rDelta,
          cumulativePoints: nextPts,
          venue,
          isHoliday,
        });
      }

      recordSnapshot(dateKey);
      continue;
    }

    const t1 = m.team1_id;
    const t2 = m.team2_id;
    if (!teamNameMap.has(t1) || !teamNameMap.has(t2)) continue;

    const s1 = Math.max(0, Number(m.score1 ?? 0));
    const s2 = Math.max(0, Number(m.score2 ?? 0));

    const res = m.details?.result;
    const winnerSide = m.details?.winner_side;
    const p1Win =
      winnerSide === "t1" ||
      res === "p1" ||
      (winnerSide !== "t2" && winnerSide !== "draw" && res !== "p2" && res !== "draw" && s1 > s2);
    const p2Win =
      winnerSide === "t2" ||
      res === "p2" ||
      (winnerSide !== "t1" && winnerSide !== "draw" && res !== "p1" && res !== "draw" && s2 > s1);

    let pts1 = 0;
    let pts2 = 0;
    let d1 = 0;
    let d2 = 0;
    let out1: FormResult = "D";
    let out2: FormResult = "D";

    if (m.sport === "voleybol") {
      if (p1Win) {
        out1 = "W";
        out2 = "L";
        pts1 = 3;
        pts2 = s2 >= 2 ? 1 : 0;
        d1 = 25;
        d2 = -12;
      } else if (p2Win) {
        out1 = "L";
        out2 = "W";
        pts2 = 3;
        pts1 = s1 >= 2 ? 1 : 0;
        d2 = 25;
        d1 = -12;
      } else {
        pts1 = 1;
        pts2 = 1;
        d1 = 5;
        d2 = 5;
      }
    } else if (m.sport === "kusht" || m.sport === "shashka") {
      if (p1Win) {
        out1 = "W";
        out2 = "L";
        pts1 = 1;
        d1 = 20;
        d2 = -10;
      } else if (p2Win) {
        out1 = "L";
        out2 = "W";
        pts2 = 1;
        d2 = 20;
        d1 = -10;
      } else {
        pts1 = 0.5;
        pts2 = 0.5;
        d1 = 5;
        d2 = 5;
      }
    } else {
      if (p1Win) {
        out1 = "W";
        out2 = "L";
        pts1 = 3;
        d1 = 25;
        d2 = -12;
      } else if (p2Win) {
        out1 = "L";
        out2 = "W";
        pts2 = 3;
        d2 = 25;
        d1 = -12;
      } else {
        pts1 = 1;
        pts2 = 1;
        d1 = 5;
        d2 = 5;
      }
    }

    const nextPts1 = (cumulativePts.get(t1) ?? 0) + pts1;
    const nextPts2 = (cumulativePts.get(t2) ?? 0) + pts2;
    cumulativePts.set(t1, nextPts1);
    cumulativePts.set(t2, nextPts2);
    runningRating.set(t1, Math.max(500, (runningRating.get(t1) ?? 1000) + d1));
    runningRating.set(t2, Math.max(500, (runningRating.get(t2) ?? 1000) + d2));

    historyByTeam[t1].push({
      matchId: m.id,
      date: dateKey,
      time: timeStr,
      roundNumber,
      sport: String(m.sport),
      sportLabel,
      opponentLabel: teamNameMap.get(t2) ?? "—",
      scoreLabel: `${s1} : ${s2}`,
      outcome: out1,
      scoredFor: s1,
      scoredAgainst: s2,
      pointsEarned: pts1,
      ratingDelta: d1,
      cumulativePoints: nextPts1,
      venue,
      isHoliday,
    });

    historyByTeam[t2].push({
      matchId: m.id,
      date: dateKey,
      time: timeStr,
      roundNumber,
      sport: String(m.sport),
      sportLabel,
      opponentLabel: teamNameMap.get(t1) ?? "—",
      scoreLabel: `${s2} : ${s1}`,
      outcome: out2,
      scoredFor: s2,
      scoredAgainst: s1,
      pointsEarned: pts2,
      ratingDelta: d2,
      cumulativePoints: nextPts2,
      venue,
      isHoliday,
    });

    recordSnapshot(dateKey);
  }

  const activeTeams = teams
    .filter((t) => (historyByTeam[t.id]?.length ?? 0) > 0)
    .map((t) => ({
      id: t.id,
      name: t.name,
      totalPoints: cumulativePts.get(t.id) ?? 0,
      rating: runningRating.get(t.id) ?? t.rating ?? 1000,
    }))
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.name.localeCompare(b.name);
    });

  const trackedTeams =
    opts?.selectedTeamIds && opts.selectedTeamIds.length > 0
      ? activeTeams.filter((t) => opts.selectedTeamIds!.includes(t.id))
      : activeTeams.slice(0, maxTeams);

  const sortedDates = Array.from(dateSnapshots.keys()).sort((a, b) => a.localeCompare(b));
  const timeline: PointsTimelinePoint[] = [];

  if (sortedDates.length > 0 && trackedTeams.length > 0) {
    // Anchor starting point at 0 so single-day tournaments still render clear slopes
    const startPoint: PointsTimelinePoint = { step: "Başlangyç", date: "Başlangyç" };
    for (const t of trackedTeams) {
      startPoint[t.id] = 0;
    }
    timeline.push(startPoint);

    for (const d of sortedDates) {
      const snap = dateSnapshots.get(d)!;
      const point: PointsTimelinePoint = {
        step: d.length >= 10 ? d.slice(5) : d,
        date: d,
      };
      for (const t of trackedTeams) {
        point[t.id] = snap[t.id] ?? 0;
      }
      timeline.push(point);
    }
  }

  return {
    historyByTeam,
    trackedTeams,
    timeline,
  };
}

export function applyHistoryWindowToStandings(
  rows: InstituteStandingRow[],
  historyByTeam: Record<string, TeamMatchHistoryItem[]>,
  lastN: number | null,
): InstituteStandingRow[] {
  if (!lastN || lastN <= 0) return rows;

  return rows.map((row) => {
    const fullHistory = historyByTeam[row.id] ?? [];
    const sliced = fullHistory.slice(-lastN);
    if (sliced.length === 0) {
      return {
        ...row,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        scoredFor: 0,
        scoredAgainst: 0,
        diff: 0,
        winRate: 0,
        points: 0,
        ratingDelta: 0,
        form: [],
      };
    }

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let scoredFor = 0;
    let scoredAgainst = 0;
    let points = 0;
    let ratingDelta = 0;
    const sportSet = new Set<string>();
    const form: FormResult[] = [];

    for (const item of sliced) {
      if (item.outcome === "W") wins++;
      else if (item.outcome === "D") draws++;
      else losses++;
      scoredFor += item.scoredFor;
      scoredAgainst += item.scoredAgainst;
      points += item.pointsEarned;
      ratingDelta += item.ratingDelta;
      sportSet.add(item.sportLabel);
      form.push(item.outcome);
    }

    const played = sliced.length;
    return {
      ...row,
      played,
      wins,
      draws,
      losses,
      scoredFor,
      scoredAgainst,
      diff: scoredFor - scoredAgainst,
      winRate: played > 0 ? Math.round((wins / played) * 1000) / 10 : 0,
      points,
      ratingDelta,
      sportsCount: sportSet.size,
      form: form.slice(-5),
    };
  });
}

