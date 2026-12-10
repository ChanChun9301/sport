import type { SportKind } from "./schedule-generator";

export type BracketSize = 2 | 4 | 6 | 8;
export type BracketRound = "qf" | "sf" | "final";

export interface BracketParticipant {
  id: string;
  name: string;
  logo_url?: string | null;
  rating?: number;
  seed?: number;
}

export interface BracketMatch {
  id: string;
  sport: SportKind;
  season?: string;
  round_number: number;
  team1_id: string | null;
  team2_id: string | null;
  player1_id: string | null;
  player2_id: string | null;
  match_date: string;
  match_time: string;
  venue: string;
  status: string;
  score1: number | null;
  score2: number | null;
  details: {
    stage?: string;
    bracket_size?: BracketSize;
    bracket_round?: BracketRound;
    bracket_slot?: number;
    seed1?: number;
    seed2?: number;
    bye_team_id?: string;
    [key: string]: any;
  };
}

export function pickBracketSize(participantCount: number): BracketSize {
  if (participantCount >= 8) return 8;
  if (participantCount >= 6) return 6;
  if (participantCount >= 4) return 4;
  return 2;
}

export function isTeamMatch(m: BracketMatch): boolean {
  if (m.team1_id || m.team2_id) return true;
  if (m.player1_id || m.player2_id) return false;
  return true;
}

export function getParticipantId(m: BracketMatch, side: 1 | 2): string | null {
  if (m.team1_id || m.team2_id) {
    return side === 1 ? m.team1_id : m.team2_id;
  }
  return side === 1 ? m.player1_id : m.player2_id;
}

export function getMatchWinnerId(m: BracketMatch): string | null {
  if (m.status !== "completed") return null;
  const p1 = getParticipantId(m, 1);
  const p2 = getParticipantId(m, 2);
  if (!p1 && p2) return p2;
  if (p1 && !p2) return p1;
  if (!p1 || !p2) return null;
  if ((m.score1 ?? 0) > (m.score2 ?? 0)) return p1;
  if ((m.score2 ?? 0) > (m.score1 ?? 0)) return p2;
  return null;
}

/**
 * Generates initial bracket match payloads for 8, 6, 4, or 2 seeded unified teams.
 */
export function buildBracketPayloads(
  sport: SportKind,
  size: BracketSize,
  participants: BracketParticipant[],
  options: { startDate: string; venue: string; userId: string; season?: string },
) {
  const seeded = participants.slice(0, size);
  const slotOf = (idx: number) => seeded[idx]?.id ?? null;

  const makeRow = (
    round: BracketRound,
    roundNumber: number,
    slot: number,
    p1: string | null,
    p2: string | null,
    seed1?: number,
    seed2?: number,
    time = "15:00",
  ) => ({
    sport,
    season: options.season ?? "2025/2026",
    round_number: roundNumber,
    team1_id: p1,
    team2_id: p2,
    player1_id: null,
    player2_id: null,
    match_date: options.startDate,
    match_time: time,
    duration_minutes: 60,
    venue: options.venue || "Esasy sport zaly",
    status: "planned",
    score1: null,
    score2: null,
    details: {
      stage: "bracket",
      bracket_size: size,
      bracket_round: round,
      bracket_slot: slot,
      seed1,
      seed2,
    },
    created_by: options.userId,
  });

  const rows: ReturnType<typeof makeRow>[] = [];

  if (size === 8) {
    const pairs: Array<[number, number]> = [
      [0, 7],
      [3, 4],
      [1, 6],
      [2, 5],
    ];
    pairs.forEach(([a, b], idx) => {
      rows.push(makeRow("qf", 1, idx, slotOf(a), slotOf(b), a + 1, b + 1, `${14 + idx}:00`));
    });
    rows.push(makeRow("sf", 2, 0, null, null, undefined, undefined, "16:00"));
    rows.push(makeRow("sf", 2, 1, null, null, undefined, undefined, "17:30"));
    rows.push(makeRow("final", 3, 0, null, null, undefined, undefined, "18:30"));
  } else if (size === 6) {
    rows.push(makeRow("qf", 1, 0, slotOf(3), slotOf(4), 4, 5, "14:00"));
    rows.push(makeRow("qf", 1, 1, slotOf(2), slotOf(5), 3, 6, "15:30"));
    rows.push(makeRow("sf", 2, 0, slotOf(0), null, 1, undefined, "16:30"));
    rows.push(makeRow("sf", 2, 1, slotOf(1), null, 2, undefined, "18:00"));
    rows.push(makeRow("final", 3, 0, null, null, undefined, undefined, "19:00"));
  } else if (size === 4) {
    rows.push(makeRow("sf", 1, 0, slotOf(0), slotOf(3), 1, 4, "15:00"));
    rows.push(makeRow("sf", 1, 1, slotOf(1), slotOf(2), 2, 3, "16:30"));
    rows.push(makeRow("final", 2, 0, null, null, undefined, undefined, "18:00"));
  } else {
    rows.push(makeRow("final", 1, 0, slotOf(0), slotOf(1), 1, 2, "18:00"));
  }

  return rows;
}

export function getNextRoundTarget(
  size: BracketSize,
  round: BracketRound,
  slot: number,
): { nextRound: BracketRound; nextSlot: number; side: 1 | 2 } | null {
  if (round === "final") return null;

  if (size === 8) {
    if (round === "qf") {
      return {
        nextRound: "sf",
        nextSlot: slot < 2 ? 0 : 1,
        side: slot % 2 === 0 ? 1 : 2,
      };
    }
    if (round === "sf") {
      return {
        nextRound: "final",
        nextSlot: 0,
        side: slot === 0 ? 1 : 2,
      };
    }
  }

  if (size === 6) {
    if (round === "qf") {
      return {
        nextRound: "sf",
        nextSlot: slot,
        side: 2,
      };
    }
    if (round === "sf") {
      return {
        nextRound: "final",
        nextSlot: 0,
        side: slot === 0 ? 1 : 2,
      };
    }
  }

  if (size === 4 && round === "sf") {
    return {
      nextRound: "final",
      nextSlot: 0,
      side: slot === 0 ? 1 : 2,
    };
  }

  return null;
}
