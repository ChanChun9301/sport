export const SPORT_LABELS: Record<string, string> = {
  voleybol: "Woleýbol",
  mini_futbol: "Kiçi-futbol",
  shashka: "Şaşka",
  kusht: "Küşt",
  stol_tennis: "Stol tennis",
};

export const ALL_SPORTS = ["voleybol", "mini_futbol", "shashka", "kusht", "stol_tennis"] as const;
export const TEAM_SPORTS = ["voleybol", "mini_futbol"] as const;
export const INDIVIDUAL_SPORTS = ["shashka", "kusht", "stol_tennis"] as const;

export type TeamSport = (typeof TEAM_SPORTS)[number];
export type IndividualSport = (typeof INDIVIDUAL_SPORTS)[number];

export const DEFAULT_SEASONS = ["2025/2026", "2024/2025", "2023/2024"] as const;

export const INSTITUT_FACULTIES = [
  "Sanly tehnologiýalar fakulteti",
  "Energetika fakulteti",
  "Inženerçilik fakulteti",
  "Inžener-mehanika fakulteti",
  "Ykdysadyýet fakulteti",
  "Kiberhowpsuzlyk fakulteti",
  "Maglumat ulgamlary fakulteti",
  "Sport bölümi",
] as const;

export const INSTITUT_DEPARTMENTS = [
  "Sport we bedenterbiýe bölümi",
  "Programma inženerçiligi bölümi",
  "Kiberhowpsuzlyk we ulgamlar bölümi",
  "Elektroenergetika bölümi",
  "Inžener mehanikasy bölümi",
  "Ykdysadyýet we dolandyryş bölümi",
  "Ýaşlar guramasy we medeni-köpçülik bölümi",
] as const;

export const HOLIDAY_PRESETS = [
  "Garaşsyzlyk baýramy kubogy",
  "Bitaraplyk güni mynasybetli ýoldaşlyk duşuşygy",
  "Nowruz baýramy sport festiwaly",
  "Talyp ýaşlar güni baýramçylyk oýny",
  "Türkmen bedewiniň baýramy ýaryşy",
  "Konstitusiýa we Döwlet baýdagy güni oýny",
  "Täze ýyl baýramy bir gezeklik kubok",
  "Ýeňiş güni mynasybetli ýörite ýaryş",
] as const;

export const HOLIDAY_CUSTOM_SPORTS = [
  "Estafeta",
  "Ylgaw (100 m)",
  "Kross ylgawy",
  "Ýüp çekmek",
  "Türkmen göreşi",
  "Basketbol",
  "Gandbol",
  "Ýüzüş",
] as const;

export function getMatchSportLabel(match: {
  sport: string;
  details?: any;
  custom_sport_name?: string | null;
}): string {
  const custom =
    typeof match.details?.custom_sport_name === "string"
      ? match.details.custom_sport_name.trim()
      : typeof match.custom_sport_name === "string"
        ? match.custom_sport_name.trim()
        : "";
  if (custom) return custom;
  return SPORT_LABELS[match.sport] ?? (match.sport === "custom" ? "Ýörite sport" : match.sport);
}

export const SPORT_POSITIONS: Record<string, string[]> = {
  voleybol: ["Hüjümçi", "Pas beriji", "Blokçy", "Diaqonal", "Libero", "Ätiýaç"],
  mini_futbol: ["Derwezeban", "Goragçy", "Ýarym goragçy", "Hüjümçi", "Ätiýaç"],
  shashka: ["1-nji tagta", "2-nji tagta", "3-nji tagta", "Ätiýaç"],
  kusht: ["1-nji tagta", "2-nji tagta", "3-nji tagta", "4-nji tagta", "Ätiýaç"],
  stol_tennis: ["Ýekelik 1", "Ýekelik 2", "Jübütlik", "Ätiýaç"],
};

export function teamParticipatesIn(
  team: { sport?: string | null; sports?: string[] | string | null },
  sport: string,
): boolean {
  if (sport === "custom") return true;
  if (Array.isArray(team.sports) && team.sports.length > 0) {
    return team.sports.includes(sport);
  }
  if (typeof team.sports === "string" && team.sports.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(team.sports);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.includes(sport);
    } catch {
      /* ignore */
    }
  }
  if (!team.sport || team.sport === "all") return true;
  return team.sport === sport;
}

export type HolidayParticipantKind = "team" | "team_player" | "individual" | "profile" | "free";

export type HolidayParticipant = {
  id: string;
  kind: HolidayParticipantKind;
  ref_id?: string | null;
  name: string;
  team_id?: string | null;
  team_name?: string | null;
  score?: number | null;
  rank?: number | null;
  note?: string | null;
};

export const SCORE_UNIT_LABELS: Record<string, string> = {
  utuk: "Utuk / Bal",
  sekunt: "Sekunt",
  metr: "Metr",
  tapgyr: "Tapgyr",
  gol: "Gol",
};

export function getMatchParticipants(match: { details?: any }): HolidayParticipant[] {
  const raw = match?.details?.participants;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p: any) => p && typeof p.name === "string" && p.name.trim())
    .map((p: any, idx: number) => ({
      id: typeof p.id === "string" && p.id ? p.id : `p-${idx}`,
      kind: (
        p.kind === "team" ||
        p.kind === "team_player" ||
        p.kind === "individual" ||
        p.kind === "profile" ||
        p.kind === "free"
          ? p.kind
          : "free"
      ) as HolidayParticipantKind,
      ref_id: typeof p.ref_id === "string" ? p.ref_id : null,
      name: String(p.name).trim(),
      team_id: typeof p.team_id === "string" ? p.team_id : null,
      team_name: typeof p.team_name === "string" && p.team_name.trim() ? p.team_name.trim() : null,
      score:
        p.score !== null && p.score !== undefined && p.score !== "" && !Number.isNaN(Number(p.score))
          ? Number(p.score)
          : null,
      rank:
        p.rank !== null && p.rank !== undefined && p.rank !== "" && !Number.isNaN(Number(p.rank))
          ? Number(p.rank)
          : null,
      note: typeof p.note === "string" && p.note.trim() ? p.note.trim() : null,
    }));
}

function resolveTwoSideName(
  match: {
    team1_id?: string | null;
    team2_id?: string | null;
    player1_id?: string | null;
    player2_id?: string | null;
    details?: any;
  },
  side: 1 | 2,
  teamMap: Record<string, string>,
  indMap: Record<string, string>,
): string {
  const tid = side === 1 ? match.team1_id : match.team2_id;
  const pid = side === 1 ? match.player1_id : match.player2_id;
  const board = side === 1 ? match.details?.player1_name : match.details?.player2_name;
  const custom = side === 1 ? match.details?.custom_team1_name : match.details?.custom_team2_name;
  if (tid) {
    const base = teamMap[tid] ?? "—";
    return board ? `${base} (${board})` : base;
  }
  if (pid) return indMap[pid] ?? "—";
  if (custom) return String(custom);
  return "Garaşylýar";
}

export function formatMatchParticipantsTitle(
  match: {
    team1_id?: string | null;
    team2_id?: string | null;
    player1_id?: string | null;
    player2_id?: string | null;
    status?: string | null;
    details?: any;
  },
  teamMap: Record<string, string>,
  indMap: Record<string, string> = {},
): string {
  const participants = getMatchParticipants(match);
  if (participants.length === 2) {
    return `${participants[0].name} vs ${participants[1].name}`;
  }
  if (participants.length > 2) {
    const ordered =
      match.status === "completed"
        ? [...participants].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
        : participants;
    return `${ordered[0].name}, ${ordered[1].name} (+${ordered.length - 2})`;
  }
  return `${resolveTwoSideName(match, 1, teamMap, indMap)} vs ${resolveTwoSideName(match, 2, teamMap, indMap)}`;
}

export function formatMatchParticipantsFullList(
  match: {
    team1_id?: string | null;
    team2_id?: string | null;
    player1_id?: string | null;
    player2_id?: string | null;
    status?: string | null;
    details?: any;
  },
  teamMap: Record<string, string>,
  indMap: Record<string, string> = {},
): string {
  const participants = getMatchParticipants(match);
  if (participants.length === 0) {
    return `${resolveTwoSideName(match, 1, teamMap, indMap)} vs ${resolveTwoSideName(match, 2, teamMap, indMap)}`;
  }
  const unit = match.details?.score_unit ? ` ${match.details.score_unit}` : "";
  const ordered =
    match.status === "completed"
      ? [...participants].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
      : participants;
  return ordered
    .map((p) => {
      const rankPart = p.rank != null ? `${p.rank}. ` : "";
      const scorePart = p.score != null ? ` (${p.score}${unit})` : "";
      return `${rankPart}${p.name}${scorePart}`;
    })
    .join(", ");
}

export function formatMatchScoreSummary(match: {
  status?: string | null;
  score1?: number | null;
  score2?: number | null;
  details?: any;
}): string {
  if (match.status !== "completed") return "—";
  const unit = typeof match.details?.score_unit === "string" && match.details.score_unit ? match.details.score_unit : "";
  const participants = getMatchParticipants(match);
  if (participants.length > 2) {
    const sorted = [...participants].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
    const top = sorted.find((p) => p.rank === 1) ?? sorted[0];
    if (top) {
      const scoreStr = top.score != null ? ` (${top.score}${unit ? ` ${unit}` : ""})` : "";
      return `1-nji: ${top.name}${scoreStr}`;
    }
    return `${participants.length} gatnaşyjy`;
  }
  return `${match.score1 ?? 0} : ${match.score2 ?? 0}${unit ? ` (${unit})` : ""}`;
}

