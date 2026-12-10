export const SPORT_LABELS: Record<string, string> = {
  voleybol: "Woleýbol",
  mini_futbol: "Kiçi-futbol",
  shashka: "Şaşka",
  kusht: "Küşt",
  stol_tennis: "Stol tennis",
};

export const TEAM_SPORTS = ["voleybol", "mini_futbol"] as const;
export const INDIVIDUAL_SPORTS = ["shashka", "kusht", "stol_tennis"] as const;

export type TeamSport = (typeof TEAM_SPORTS)[number];
export type IndividualSport = (typeof INDIVIDUAL_SPORTS)[number];
