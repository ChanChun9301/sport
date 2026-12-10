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
