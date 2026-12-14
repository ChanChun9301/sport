import { jsPDF } from "jspdf";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { getMatchSportLabel, SPORT_LABELS } from "./sports";
import { getMatchWinnerId, getParticipantId, pickBracketSize, type BracketMatch } from "./bracket";
import type { MvpRow, ScorerRow, StandingRow } from "./standings";

export interface ExportAwardRow {
  season: string;
  sport: string;
  award_title: string;
  player_name: string;
  team_name?: string | null;
  notes?: string | null;
}

export interface ExportMatchRow {
  match_date: string;
  match_time?: string;
  sport: string;
  custom_sport_name?: string | null;
  round_number?: number;
  team1_name: string;
  team2_name: string;
  score1: number | null;
  score2: number | null;
  status: string;
  venue?: string;
  mvp_name?: string | null;
  lineup1?: string[];
  lineup2?: string[];
  score_summary?: string | null;
  participants_summary?: string | null;
}

export interface ExportBracketMatchRow {
  round: "qf" | "sf" | "final" | string;
  roundLabel: string;
  slot: number;
  match_date: string;
  match_time?: string;
  team1_name: string;
  team2_name: string;
  seed1?: number;
  seed2?: number;
  score1: number | null;
  score2: number | null;
  status: string;
  winner_name?: string | null;
  venue?: string;
  mvp_name?: string | null;
}

export interface ExportBracketSummary {
  bracketSize: number;
  champion?: string | null;
  runnerUp?: string | null;
  matches: ExportBracketMatchRow[];
}

export interface ExportAnalyticsSummary {
  completedMatches: number;
  totalScored: number;
  avgPerMatch: number;
  bestAttack?: { name: string; value: number } | null;
  bestDefense?: { name: string; value: number } | null;
  bestDiff?: { name: string; value: number; winRate?: number } | null;
}

export interface ExportSections {
  standings: boolean;
  bracket: boolean;
  analytics: boolean;
  matches: boolean;
}

export interface SeasonReportPayload {
  title: string;
  subtitle: string;
  season: string;
  sportLabel: string;
  seasonCompleted: boolean;
  standings: StandingRow[];
  topScorers?: ScorerRow[];
  bracket?: ExportBracketSummary | null;
  analytics?: ExportAnalyticsSummary | null;
  awards: ExportAwardRow[];
  matchMvps: MvpRow[];
  matches: ExportMatchRow[];
  sections?: Partial<ExportSections>;
}

const DEFAULT_SECTIONS: ExportSections = {
  standings: true,
  bracket: true,
  analytics: true,
  matches: true,
};

function resolveSections(partial?: Partial<ExportSections>): ExportSections {
  return {
    standings: partial?.standings ?? DEFAULT_SECTIONS.standings,
    bracket: partial?.bracket ?? DEFAULT_SECTIONS.bracket,
    analytics: partial?.analytics ?? DEFAULT_SECTIONS.analytics,
    matches: partial?.matches ?? DEFAULT_SECTIONS.matches,
  };
}

function nfc(text: string | null | undefined): string {
  return (text ?? "").normalize("NFC");
}

function formatTodayDate(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileSlug(s: string): string {
  const cleaned = nfc(s)
    .toLocaleLowerCase("tk")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "hasabat";
}

function formatDiff(diff: number): string {
  return diff > 0 ? `+${diff}` : String(diff);
}

function roundOrderValue(round?: string): number {
  if (round === "qf") return 1;
  if (round === "sf") return 2;
  if (round === "final") return 3;
  return 99;
}

export function getBracketRoundLabel(round: string | undefined, bracketSize: number): string {
  if (round === "qf") return bracketSize === 6 ? "Saýlama tapgyry" : "Çärýek final";
  if (round === "sf") return "Ýarym final";
  if (round === "final") return "Final";
  return "Tapgyr";
}

export function buildBracketExportSummary(
  matches: BracketMatch[],
  lookupName: (id: string) => string,
  fallbackSize?: number,
): ExportBracketSummary | null {
  const bracketMatches = matches.filter((m) => m.details?.stage === "bracket");
  if (bracketMatches.length === 0) return null;

  const detectedSize = Number(bracketMatches[0]?.details?.bracket_size);
  const bracketSize =
    detectedSize === 2 || detectedSize === 4 || detectedSize === 6 || detectedSize === 8
      ? detectedSize
      : fallbackSize ?? pickBracketSize(bracketMatches.length + 1);

  const sorted = [...bracketMatches].sort((a, b) => {
    const rDiff = roundOrderValue(a.details?.bracket_round) - roundOrderValue(b.details?.bracket_round);
    if (rDiff !== 0) return rDiff;
    return (a.details?.bracket_slot ?? 0) - (b.details?.bracket_slot ?? 0);
  });

  const rows: ExportBracketMatchRow[] = sorted.map((m) => {
    const id1 = getParticipantId(m, 1);
    const id2 = getParticipantId(m, 2);
    const winnerId = getMatchWinnerId(m);
    const round = m.details?.bracket_round ?? "final";
    return {
      round,
      roundLabel: getBracketRoundLabel(round, bracketSize),
      slot: m.details?.bracket_slot ?? 0,
      match_date: m.match_date ?? "",
      match_time: m.match_time,
      team1_name: id1 ? lookupName(id1) : "Garaşylýar",
      team2_name: id2 ? lookupName(id2) : round === "sf" && bracketSize === 6 ? "BYE / Garaşylýar" : "Garaşylýar",
      seed1: m.details?.seed1,
      seed2: m.details?.seed2,
      score1: m.score1,
      score2: m.score2,
      status: m.status,
      winner_name: winnerId ? lookupName(winnerId) : null,
      venue: m.venue,
      mvp_name: m.details?.mvp_player_name ?? null,
    };
  });

  const finalMatch = sorted.find((m) => m.details?.bracket_round === "final");
  const championId = finalMatch ? getMatchWinnerId(finalMatch) : null;
  const runnerUpId =
    finalMatch && championId
      ? getParticipantId(finalMatch, 1) === championId
        ? getParticipantId(finalMatch, 2)
        : getParticipantId(finalMatch, 1)
      : null;

  return {
    bracketSize,
    champion: championId ? lookupName(championId) : null,
    runnerUp: runnerUpId ? lookupName(runnerUpId) : null,
    matches: rows,
  };
}

export function buildAnalyticsSummary(
  standings: StandingRow[],
  matches: Array<{ status: string }>,
): ExportAnalyticsSummary {
  const activeRows = standings.filter((r) => r.played > 0);
  const completedMatches = matches.filter((m) => m.status === "completed").length;
  const totalScored = activeRows.reduce((sum, r) => sum + r.pointsFor, 0);
  const avgPerMatch = completedMatches > 0 ? Math.round((totalScored / completedMatches) * 10) / 10 : 0;

  const bestAttackRow = [...activeRows].sort((a, b) => b.pointsFor - a.pointsFor)[0] ?? null;
  const bestDefenseRow =
    [...activeRows].sort((a, b) => a.pointsAgainst - b.pointsAgainst || b.played - a.played)[0] ?? null;
  const bestDiffRow = [...activeRows].sort((a, b) => b.diff - a.diff || b.points - a.points)[0] ?? null;

  return {
    completedMatches,
    totalScored,
    avgPerMatch,
    bestAttack: bestAttackRow ? { name: bestAttackRow.name, value: bestAttackRow.pointsFor } : null,
    bestDefense: bestDefenseRow ? { name: bestDefenseRow.name, value: bestDefenseRow.pointsAgainst } : null,
    bestDiff: bestDiffRow
      ? { name: bestDiffRow.name, value: bestDiffRow.diff, winRate: bestDiffRow.winRate }
      : null,
  };
}

// ======================= CSV EXPORT (UTF-8 BOM EXCEL SAFE) =======================

function csvCell(value: string | number | null | undefined): string {
  const s = nfc(value == null ? "" : String(value));
  if (/[",\r\n;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function csvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(csvCell).join(",");
}

export function buildSeasonReportCsvString(report: SeasonReportPayload): string {
  const sections = resolveSections(report.sections);
  const lines: string[] = [];
  const todayStr = formatTodayDate();

  lines.push(csvRow(["Sport ulgamy hasabaty", report.title]));
  lines.push(csvRow(["Bölüm", report.subtitle]));
  lines.push(csvRow(["Möwsüm", report.season]));
  lines.push(csvRow(["Sport", report.sportLabel]));
  lines.push(csvRow(["Möwsüm ýagdaýy", report.seasonCompleted ? "Tamamlandy" : "Dowam edýär"]));
  lines.push(csvRow(["Taýýarlanan senesi", todayStr]));
  lines.push("");

  if (sections.standings && report.standings.length > 0) {
    lines.push(csvRow(["[TURNIR TABLISASY]"]));
    lines.push(
      csvRow([
        "Orun",
        "Komanda",
        "Oýun",
        "Ýeňiş",
        "Deň",
        "Ýeňliş",
        "Geçirilen",
        "Goýberilen",
        "Tapawut",
        "Ýeňiş %",
        "Utuk",
        "Reýting",
      ]),
    );
    report.standings.forEach((r, idx) => {
      lines.push(
        csvRow([
          idx + 1,
          r.name,
          r.played,
          r.wins,
          r.draws,
          r.losses,
          r.pointsFor,
          r.pointsAgainst,
          formatDiff(r.diff),
          `${r.winRate}%`,
          r.points,
          r.rating,
        ]),
      );
    });
    lines.push("");
  }

  if (sections.bracket && report.bracket && report.bracket.matches.length > 0) {
    lines.push(csvRow([`[PLEÝ-OFF SHEMASY (${report.bracket.bracketSize} TOPAR)]`]));
    if (report.bracket.champion) {
      lines.push(csvRow(["Çempion", report.bracket.champion]));
    }
    if (report.bracket.runnerUp) {
      lines.push(csvRow(["2-nji orun (Finalçy)", report.bracket.runnerUp]));
    }
    lines.push(csvRow(["Tapgyr", "Sene", "Topar 1", "Hasap", "Topar 2", "Ýeňiji", "MVP"]));
    report.bracket.matches.forEach((m) => {
      const t1 = m.seed1 ? `#${m.seed1} ${m.team1_name}` : m.team1_name;
      const t2 = m.seed2 ? `#${m.seed2} ${m.team2_name}` : m.team2_name;
      const score = m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—";
      lines.push(
        csvRow([m.roundLabel, m.match_date, t1, score, t2, m.winner_name ?? "—", m.mvp_name ?? "—"]),
      );
    });
    lines.push("");
  }

  if (sections.analytics) {
    if (report.analytics) {
      lines.push(csvRow(["[TURNIR ANALITIKASI]"]));
      lines.push(csvRow(["Görkeziji", "Baha"]));
      lines.push(csvRow(["Tamamlanan oýun sany", report.analytics.completedMatches]));
      lines.push(csvRow(["Jemi geçirilen gol/set", report.analytics.totalScored]));
      lines.push(csvRow(["Ortaça oýun başyna", report.analytics.avgPerMatch]));
      if (report.analytics.bestAttack) {
        lines.push(
          csvRow([
            "Iň güýçli hüjüm",
            `${report.analytics.bestAttack.name} (${report.analytics.bestAttack.value})`,
          ]),
        );
      }
      if (report.analytics.bestDefense) {
        lines.push(
          csvRow([
            "Iň berk gorag",
            `${report.analytics.bestDefense.name} (${report.analytics.bestDefense.value} goýberilen)`,
          ]),
        );
      }
      if (report.analytics.bestDiff) {
        lines.push(
          csvRow([
            "Iň gowy tapawut (+/-)",
            `${report.analytics.bestDiff.name} (${formatDiff(report.analytics.bestDiff.value)})`,
          ]),
        );
      }
      lines.push("");
    }

    if (report.topScorers && report.topScorers.length > 0) {
      const totalTopGoals = report.topScorers.reduce((sum, s) => sum + s.goals, 0);
      lines.push(csvRow(["[IŇ NETIJELI BOMBARDIRLER]"]));
      lines.push(csvRow(["#", "Oýunçy", "Komanda", "Gollar", "Paý %"]));
      report.topScorers.forEach((s, idx) => {
        const share = totalTopGoals > 0 ? `${Math.round((s.goals / totalTopGoals) * 1000) / 10}%` : "0%";
        lines.push(csvRow([idx + 1, s.name, s.team, s.goals, share]));
      });
      lines.push("");
    }

    if (report.awards.length > 0) {
      lines.push(csvRow(["[MÖWSÜMIŇ BAÝRAKLARY]"]));
      lines.push(csvRow(["Baýrak", "Oýunçy", "Komanda", "Sport", "Bellik"]));
      report.awards.forEach((a) => {
        lines.push(
          csvRow([a.award_title, a.player_name, a.team_name ?? "—", SPORT_LABELS[a.sport] ?? "Umumy", a.notes ?? ""]),
        );
      });
      lines.push("");
    }

    if (report.matchMvps.length > 0) {
      lines.push(csvRow(["[OÝUN MVP LIDERLERI]"]));
      lines.push(csvRow(["#", "Oýunçy", "Komanda", "Sport", "MVP sany"]));
      report.matchMvps.forEach((m, idx) => {
        lines.push(csvRow([idx + 1, m.name, m.teamName, SPORT_LABELS[m.sport] ?? m.sport, m.mvpCount]));
      });
      lines.push("");
    }
  }

  if (sections.matches && report.matches.length > 0) {
    lines.push(csvRow(["[OÝUN NETIJELERI WE POZISIÝALAR]"]));
    lines.push(
      csvRow(["Sene", "Wagt", "Sport", "Komanda 1", "Komanda 2", "Hasap", "Ýagdaý", "MVP", "Düzüm 1", "Düzüm 2"]),
    );
    report.matches.forEach((m) => {
      const score = m.score_summary ?? (m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—");
      lines.push(
        csvRow([
          m.match_date,
          m.match_time?.slice(0, 5) ?? "",
          getMatchSportLabel(m),
          m.team1_name,
          m.team2_name,
          score,
          m.status,
          m.mvp_name ?? "—",
          m.participants_summary ?? m.lineup1?.join("; ") ?? "",
          m.lineup2?.join("; ") ?? "",
        ]),
      );
    });
  }

  return "\uFEFF" + lines.join("\r\n");
}

export function exportSeasonReportCsv(report: SeasonReportPayload) {
  const csvContent = buildSeasonReportCsvString(report);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, `sport-hasabat-${safeFileSlug(report.sportLabel)}-${safeFileSlug(report.season)}.csv`);
}

// ======================= DOCX EXPORT =======================

const EMERALD_HEX = "047857";
const EMERALD_DARK_HEX = "023D2D";
const EMERALD_LIGHT_HEX = "ECFDF5";
const GOLD_LIGHT_HEX = "FEF9C3";
const DOCX_FONT = "Times New Roman";

function makeCell(text: string, opts?: { bold?: boolean; fill?: string; color?: string; align?: any }) {
  return new TableCell({
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 80, bottom: 80, left: 90, right: 90 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text: nfc(text) || "—",
            bold: opts?.bold,
            color: opts?.color,
            size: 18,
            font: DOCX_FONT,
          }),
        ],
      }),
    ],
  });
}

export function buildSeasonReportDocxDocument(report: SeasonReportPayload): Document {
  const sections = resolveSections(report.sections);
  const children: Array<Paragraph | Table> = [];
  const todayStr = formatTodayDate();

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: nfc(report.title),
          bold: true,
          color: EMERALD_HEX,
          size: 34,
          font: DOCX_FONT,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: nfc(
            `${report.subtitle} · Möwsüm: ${report.season} · Ýagdaý: ${
              report.seasonCompleted ? "Tamamlanan" : "Dowam edýär"
            } · Döredilen senesi: ${todayStr}`,
          ),
          color: "4B5563",
          size: 20,
          font: DOCX_FONT,
        }),
      ],
    }),
  );

  // Standings & Podium
  if (sections.standings && report.standings.length > 0) {
    const podium = report.standings.slice(0, 3);
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 160, after: 100 },
        children: [
          new TextRun({
            text: "Baýrakly orunlar we Jemleýji görkezijiler",
            bold: true,
            color: EMERALD_HEX,
            size: 26,
            font: DOCX_FONT,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Orun", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Komanda", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Oýun / Ýeňiş", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Utuk", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Reýting", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.RIGHT }),
            ],
          }),
          ...podium.map(
            (r, idx) =>
              new TableRow({
                children: [
                  makeCell(`${idx + 1}-nji orun`, { bold: true, fill: idx === 0 ? GOLD_LIGHT_HEX : undefined }),
                  makeCell(r.name, { bold: idx === 0, fill: idx === 0 ? GOLD_LIGHT_HEX : undefined }),
                  makeCell(`${r.played} / ${r.wins}`, {
                    align: AlignmentType.CENTER,
                    fill: idx === 0 ? GOLD_LIGHT_HEX : undefined,
                  }),
                  makeCell(String(r.points), {
                    bold: true,
                    align: AlignmentType.CENTER,
                    fill: idx === 0 ? GOLD_LIGHT_HEX : undefined,
                  }),
                  makeCell(String(r.rating), {
                    align: AlignmentType.RIGHT,
                    fill: idx === 0 ? GOLD_LIGHT_HEX : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({
            text: nfc(`Liga tablisasy (${report.sportLabel})`),
            bold: true,
            color: EMERALD_HEX,
            size: 26,
            font: DOCX_FONT,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("#", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Komanda", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("O", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Ý", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("D", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Ý-ş", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("F:G", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Tap", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Ý%", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Utuk", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Reýting", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.RIGHT }),
            ],
          }),
          ...report.standings.map(
            (r, idx) =>
              new TableRow({
                children: [
                  makeCell(String(idx + 1), { fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(r.name, { bold: true, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(String(r.played), { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(String(r.wins), { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(String(r.draws), { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(String(r.losses), { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(`${r.pointsFor}:${r.pointsAgainst}`, { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(formatDiff(r.diff), {
                    align: AlignmentType.CENTER,
                    fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                  }),
                  makeCell(`${r.winRate}%`, { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined }),
                  makeCell(String(r.points), {
                    bold: true,
                    color: EMERALD_HEX,
                    align: AlignmentType.CENTER,
                    fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                  }),
                  makeCell(String(r.rating), {
                    align: AlignmentType.RIGHT,
                    fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  // Bracket Results
  if (sections.bracket && report.bracket && report.bracket.matches.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 80 },
        children: [
          new TextRun({
            text: nfc(`Pleý-off shemasynyň netijeleri (${report.bracket.bracketSize} topar)`),
            bold: true,
            color: EMERALD_HEX,
            size: 26,
            font: DOCX_FONT,
          }),
        ],
      }),
    );

    if (report.bracket.champion) {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: nfc(
                `Çempion: ${report.bracket.champion}${
                  report.bracket.runnerUp ? ` · Finalçy (2-nji orun): ${report.bracket.runnerUp}` : ""
                }`,
              ),
              bold: true,
              color: EMERALD_DARK_HEX,
              size: 21,
              font: DOCX_FONT,
            }),
          ],
        }),
      );
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Tapgyr", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Duşuşyk", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Hasap", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Ýeňiji", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Sene / MVP", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
            ],
          }),
          ...report.bracket.matches.map((m, idx) => {
            const t1 = m.seed1 ? `#${m.seed1} ${m.team1_name}` : m.team1_name;
            const t2 = m.seed2 ? `#${m.seed2} ${m.team2_name}` : m.team2_name;
            const scoreStr = m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—";
            const fill = m.round === "final" ? GOLD_LIGHT_HEX : idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined;
            return new TableRow({
              children: [
                makeCell(m.roundLabel, { bold: m.round === "final", fill }),
                makeCell(`${t1} vs ${t2}`, { fill }),
                makeCell(scoreStr, { bold: true, align: AlignmentType.CENTER, fill }),
                makeCell(m.winner_name ?? "Garaşylýar", {
                  bold: Boolean(m.winner_name),
                  color: m.winner_name ? EMERALD_HEX : undefined,
                  fill,
                }),
                makeCell(`${m.match_date}${m.mvp_name ? `\nMVP: ${m.mvp_name}` : ""}`, { fill }),
              ],
            });
          }),
        ],
      }),
    );
  }

  // Analytics, Top Scorers, Season Awards & Match MVPs
  if (sections.analytics) {
    const hasAnalytics = Boolean(report.analytics);
    const hasScorers = Boolean(report.topScorers && report.topScorers.length > 0);
    if (hasAnalytics || hasScorers) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 240, after: 100 },
          children: [
            new TextRun({
              text: "Turnir analitikasy we Iň netijeli bombardirler",
              bold: true,
              color: EMERALD_HEX,
              size: 26,
              font: DOCX_FONT,
            }),
          ],
        }),
      );
    }

    if (report.analytics) {
      const a = report.analytics;
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                makeCell("Görkeziji", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                makeCell("Netije", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              ],
            }),
            new TableRow({
              children: [
                makeCell("Tamamlanan oýunlar / Jemi gol-set", { bold: true }),
                makeCell(`${a.completedMatches} oýun · ${a.totalScored} jemi (ortaça ${a.avgPerMatch} / oýun)`),
              ],
            }),
            new TableRow({
              children: [
                makeCell("Iň güýçli hüjüm", { bold: true, fill: EMERALD_LIGHT_HEX }),
                makeCell(a.bestAttack ? `${a.bestAttack.name} (${a.bestAttack.value} geçirilen)` : "—", {
                  fill: EMERALD_LIGHT_HEX,
                }),
              ],
            }),
            new TableRow({
              children: [
                makeCell("Iň berk gorag", { bold: true }),
                makeCell(a.bestDefense ? `${a.bestDefense.name} (${a.bestDefense.value} goýberilen)` : "—"),
              ],
            }),
            new TableRow({
              children: [
                makeCell("Iň gowy tapawut (+/-)", { bold: true, fill: EMERALD_LIGHT_HEX }),
                makeCell(
                  a.bestDiff
                    ? `${a.bestDiff.name} (${formatDiff(a.bestDiff.value)}${
                        a.bestDiff.winRate != null ? `, ${a.bestDiff.winRate}% ýeňiş` : ""
                      })`
                    : "—",
                  { fill: EMERALD_LIGHT_HEX },
                ),
              ],
            }),
          ],
        }),
      );
    }

    if (report.topScorers && report.topScorers.length > 0) {
      const totalGoals = report.topScorers.reduce((sum, s) => sum + s.goals, 0);
      children.push(
        new Paragraph({
          spacing: { before: 160, after: 80 },
          children: [
            new TextRun({
              text: nfc(
                report.sportLabel === SPORT_LABELS.mini_futbol
                  ? "Iň netijeli bombardirler:"
                  : "Möwsümiň iň netijeli bombardirleri (Kiçi-futbol):",
              ),
              bold: true,
              color: EMERALD_DARK_HEX,
              size: 22,
              font: DOCX_FONT,
            }),
          ],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                makeCell("#", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                makeCell("Oýunçy", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                makeCell("Komanda", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                makeCell("Gol sany", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
                makeCell("Paý %", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.RIGHT }),
              ],
            }),
            ...report.topScorers.slice(0, 15).map((s, idx) => {
              const share = totalGoals > 0 ? `${Math.round((s.goals / totalGoals) * 1000) / 10}%` : "0%";
              const fill = idx === 0 ? GOLD_LIGHT_HEX : idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined;
              return new TableRow({
                children: [
                  makeCell(String(idx + 1), { bold: idx === 0, fill }),
                  makeCell(s.name, { bold: true, fill }),
                  makeCell(s.team, { fill }),
                  makeCell(String(s.goals), { bold: true, color: EMERALD_HEX, align: AlignmentType.CENTER, fill }),
                  makeCell(share, { align: AlignmentType.RIGHT, fill }),
                ],
              });
            }),
          ],
        }),
      );
    }

    if (report.awards.length > 0 || report.matchMvps.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 100 },
          children: [
            new TextRun({
              text: "Möwsümiň iň gowy oýunçylary we Baýraklar",
              bold: true,
              color: EMERALD_HEX,
              size: 26,
              font: DOCX_FONT,
            }),
          ],
        }),
      );

      if (report.awards.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell("Baýrak", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                  makeCell("Oýunçy", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                  makeCell("Komanda", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                  makeCell("Sport", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
                ],
              }),
              ...report.awards.map(
                (a) =>
                  new TableRow({
                    children: [
                      makeCell(a.award_title, { bold: true }),
                      makeCell(a.player_name),
                      makeCell(a.team_name ?? "—"),
                      makeCell(SPORT_LABELS[a.sport] ?? "Umumy"),
                    ],
                  }),
              ),
            ],
          }),
        );
      }

      if (report.matchMvps.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({
                text: "Oýunlaryň iň gowy oýunçylary (Match MVP sanawy):",
                bold: true,
                size: 21,
                font: DOCX_FONT,
              }),
            ],
          }),
          ...report.matchMvps.slice(0, 12).map(
            (m, idx) =>
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: nfc(
                      `${idx + 1}. ${m.name} (${m.teamName}) — ${SPORT_LABELS[m.sport] ?? m.sport}: ${m.mvpCount} gezek MVP`,
                    ),
                    size: 19,
                    font: DOCX_FONT,
                  }),
                ],
              }),
          ),
        );
      }
    }
  }

  // Matches with MVPs and lineups/positions
  if (sections.matches && report.matches.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({
            text: "Oýunlar, netijeler we oýunçylaryň pozisiýalary",
            bold: true,
            color: EMERALD_HEX,
            size: 26,
            font: DOCX_FONT,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 1, color: "D1D5DB" },
          bottom: { style: BorderStyle.SINGLE, size: 1, color: "D1D5DB" },
          left: { style: BorderStyle.SINGLE, size: 1, color: "D1D5DB" },
          right: { style: BorderStyle.SINGLE, size: 1, color: "D1D5DB" },
        },
        rows: [
          new TableRow({
            children: [
              makeCell("Sene", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Komandalar", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
              makeCell("Hasap", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
              makeCell("Iň gowy oýunçy / Pozisiýalar", { bold: true, fill: EMERALD_HEX, color: "FFFFFF" }),
            ],
          }),
          ...report.matches.slice(0, 50).map((m, idx) => {
            const notesParts: string[] = [];
            if (m.participants_summary) notesParts.push(`Gatnaşyjylar: ${m.participants_summary}`);
            if (m.mvp_name) notesParts.push(`MVP: ${m.mvp_name}`);
            if (m.lineup1 && m.lineup1.length > 0) notesParts.push(`${m.team1_name}: ${m.lineup1.join(", ")}`);
            if (m.lineup2 && m.lineup2.length > 0) notesParts.push(`${m.team2_name}: ${m.lineup2.join(", ")}`);
            const teamsCol = m.participants_summary ? m.team1_name : `${m.team1_name} vs ${m.team2_name}`;
            const scoreCol = m.score_summary ?? (m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—");
            return new TableRow({
              children: [
                makeCell(`${m.match_date}\n${getMatchSportLabel(m)}`, {
                  fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                }),
                makeCell(teamsCol, {
                  bold: true,
                  fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                }),
                makeCell(scoreCol, {
                  bold: true,
                  align: AlignmentType.CENTER,
                  fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                }),
                makeCell(notesParts.join("\n") || "—", {
                  fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                }),
              ],
            });
          }),
        ],
      }),
    );
  }

  return new Document({
    styles: {
      default: {
        document: {
          run: {
            font: DOCX_FONT,
          },
        },
        heading1: {
          run: {
            font: DOCX_FONT,
          },
        },
        heading2: {
          run: {
            font: DOCX_FONT,
          },
        },
      },
    },
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });
}

export async function exportSeasonReportDocx(report: SeasonReportPayload) {
  const doc = buildSeasonReportDocxDocument(report);
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `sport-hasabat-${safeFileSlug(report.sportLabel)}-${safeFileSlug(report.season)}.docx`);
}

// ======================= PDF EXPORT (UTF-8 TURKMEN TTF VECTOR PDF) =======================

let cachedFontsPromise: Promise<{ regular: string; bold: string } | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadUnicodePdfFonts(): Promise<{ regular: string; bold: string } | null> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = (async () => {
      try {
        const [regRes, boldRes] = await Promise.all([
          fetch("/fonts/TimesNewRoman.ttf"),
          fetch("/fonts/TimesNewRoman-Bold.ttf"),
        ]);
        if (!regRes.ok || !boldRes.ok) return null;
        const [regBuf, boldBuf] = await Promise.all([regRes.arrayBuffer(), boldRes.arrayBuffer()]);
        return {
          regular: arrayBufferToBase64(regBuf),
          bold: arrayBufferToBase64(boldBuf),
        };
      } catch {
        return null;
      }
    })();
  }
  return cachedFontsPromise;
}

async function loadLogoPngDataUrl(): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 200;
        c.height = 232;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/png"));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = "/sport-logo.svg";
  });
}

async function exportSeasonReportPdfVector(
  report: SeasonReportPayload,
  fonts: { regular: string; bold: string },
  logoPng: string | null,
) {
  const sections = resolveSections(report.sections);
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  pdf.addFileToVFS("TimesNewRoman.ttf", fonts.regular);
  pdf.addFont("TimesNewRoman.ttf", "TimesNewRoman", "normal");
  pdf.addFileToVFS("TimesNewRoman-Bold.ttf", fonts.bold);
  pdf.addFont("TimesNewRoman-Bold.ttf", "TimesNewRoman", "bold");

  const W = pdf.internal.pageSize.getWidth(); // 595.28
  const H = pdf.internal.pageSize.getHeight(); // 841.89
  const PAD = 34;
  const CONTENT_W = W - PAD * 2; // 527.28
  const MAX_Y = H - 46;
  const todayStr = formatTodayDate();

  let y = PAD;

  const ensureSpace = (needed: number) => {
    if (y + needed > MAX_Y) {
      pdf.addPage();
      y = PAD;
    }
  };

  // Emerald header banner
  pdf.setFillColor(2, 61, 45); // #023D2D
  pdf.rect(0, 0, W, 94, "F");
  pdf.setFillColor(4, 120, 87); // #047857
  pdf.rect(0, 90, W, 4, "F");

  if (logoPng) {
    pdf.addImage(logoPng, "PNG", PAD, 12, 56, 65);
  }
  const textX = logoPng ? PAD + 68 : PAD;
  const headerMaxW = W - textX - PAD;

  pdf.setTextColor(255, 246, 220); // #FFF6DC
  pdf.setFont("TimesNewRoman", "bold");
  pdf.setFontSize(15);
  const titleLines = pdf.splitTextToSize(nfc(report.title), headerMaxW);
  pdf.text(titleLines[0] ?? nfc(report.title), textX, 34);

  pdf.setTextColor(209, 250, 229); // #D1FAE5
  pdf.setFont("TimesNewRoman", "normal");
  pdf.setFontSize(10);
  const subtitleText = nfc(
    `${report.subtitle} · Möwsüm: ${report.season} · ${
      report.seasonCompleted ? "Möwsüm tamamlandy" : "Dowam edýär"
    }`,
  );
  const subLines = pdf.splitTextToSize(subtitleText, headerMaxW);
  pdf.text(subLines[0] ?? subtitleText, textX, 54);

  pdf.setTextColor(229, 185, 78); // #E5B94E
  pdf.setFont("TimesNewRoman", "bold");
  pdf.setFontSize(8.5);
  pdf.text(nfc(`Taýýarlanan senesi: ${todayStr}`), textX, 74);

  y = 118;

  const drawSectionTitle = (title: string) => {
    ensureSpace(36);
    pdf.setTextColor(4, 120, 87); // #047857
    pdf.setFont("TimesNewRoman", "bold");
    pdf.setFontSize(12);
    pdf.text(nfc(title), PAD, y);
    y += 5;
    pdf.setFillColor(209, 250, 229); // #D1FAE5
    pdf.rect(PAD, y, CONTENT_W, 1.2, "F");
    y += 14;
  };

  // Podium Summary + Full Standings Table
  if (sections.standings && report.standings.length > 0) {
    drawSectionTitle("Möwsümiň baýrakly orunlary");
    const podium = report.standings.slice(0, 3);
    const gap = 10;
    const cardW = (CONTENT_W - gap * 2) / 3;
    const cardH = 56;
    ensureSpace(cardH + 14);
    podium.forEach((p, idx) => {
      const x = PAD + idx * (cardW + gap);
      if (idx === 0) {
        pdf.setFillColor(254, 249, 195); // #FEF9C3
        pdf.setDrawColor(229, 185, 78); // #E5B94E
      } else {
        pdf.setFillColor(236, 253, 245); // #ECFDF5
        pdf.setDrawColor(167, 243, 208); // #A7F3D0
      }
      pdf.setLineWidth(1);
      pdf.rect(x, y, cardW, cardH, "FD");

      pdf.setTextColor(4, 120, 87);
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(8.5);
      pdf.text(`${idx + 1}-nji orun`, x + 9, y + 15);

      pdf.setTextColor(2, 61, 45);
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(11);
      const nameLines = pdf.splitTextToSize(nfc(p.name), cardW - 18);
      pdf.text(nameLines[0] ?? nfc(p.name), x + 9, y + 31);

      pdf.setTextColor(55, 65, 81);
      pdf.setFont("TimesNewRoman", "normal");
      pdf.setFontSize(8.5);
      pdf.text(nfc(`${p.points} utuk · Reýting: ${p.rating}`), x + 9, y + 46);
    });
    y += cardH + 18;

    drawSectionTitle(`Liga tablisasy — ${report.sportLabel}`);
    const cols = [
      { label: "#", w: 20 },
      { label: "Komanda", w: 155 },
      { label: "O", w: 26 },
      { label: "Ý", w: 26 },
      { label: "D", w: 26 },
      { label: "Ý-ş", w: 28 },
      { label: "F:G", w: 48 },
      { label: "Tap", w: 38 },
      { label: "Ý%", w: 42 },
      { label: "Utuk", w: 44 },
      { label: "Reýting", w: CONTENT_W - (20 + 155 + 26 + 26 + 26 + 28 + 48 + 38 + 42 + 44) },
    ];
    const rowH = 21;

    const drawStandHeader = () => {
      pdf.setFillColor(4, 120, 87);
      pdf.rect(PAD, y, CONTENT_W, rowH, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(8);
      let cx = PAD + 5;
      cols.forEach((c) => {
        pdf.text(nfc(c.label), cx, y + 13.5);
        cx += c.w;
      });
      y += rowH;
    };

    ensureSpace(rowH * 2);
    drawStandHeader();

    report.standings.forEach((r, idx) => {
      if (y + rowH > MAX_Y) {
        pdf.addPage();
        y = PAD;
        drawStandHeader();
      }
      if (idx % 2 === 1) {
        pdf.setFillColor(240, 253, 244); // #F0FDF4
      } else {
        pdf.setFillColor(255, 255, 255);
      }
      pdf.setDrawColor(229, 231, 235);
      pdf.setLineWidth(0.5);
      pdf.rect(PAD, y, CONTENT_W, rowH, "FD");

      const nameTrimmed = pdf.splitTextToSize(nfc(r.name), cols[1].w - 8)[0] ?? nfc(r.name);
      const vals = [
        String(idx + 1),
        nameTrimmed,
        String(r.played),
        String(r.wins),
        String(r.draws),
        String(r.losses),
        `${r.pointsFor}:${r.pointsAgainst}`,
        formatDiff(r.diff),
        `${r.winRate}%`,
        String(r.points),
        String(r.rating),
      ];
      let cx = PAD + 5;
      pdf.setFontSize(8);
      vals.forEach((v, cIdx) => {
        if (cIdx === 9) {
          pdf.setTextColor(4, 120, 87);
        } else if (cIdx === 7 && r.diff < 0) {
          pdf.setTextColor(190, 18, 60);
        } else if (cIdx === 7 && r.diff > 0) {
          pdf.setTextColor(4, 120, 87);
        } else {
          pdf.setTextColor(17, 24, 39);
        }
        pdf.setFont("TimesNewRoman", cIdx === 1 || cIdx === 9 ? "bold" : "normal");
        pdf.text(nfc(v), cx, y + 13.5);
        cx += cols[cIdx].w;
      });
      y += rowH;
    });
    y += 16;
  }

  // Bracket Results
  if (sections.bracket && report.bracket && report.bracket.matches.length > 0) {
    drawSectionTitle(`Pleý-off shemasynyň netijeleri (${report.bracket.bracketSize} topar)`);

    if (report.bracket.champion) {
      ensureSpace(38);
      pdf.setFillColor(254, 249, 195); // #FEF9C3
      pdf.setDrawColor(229, 185, 78); // #E5B94E
      pdf.setLineWidth(1);
      pdf.rect(PAD, y, CONTENT_W, 28, "FD");
      pdf.setTextColor(2, 61, 45);
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(9.5);
      const champLine = nfc(
        `Çempion: ${report.bracket.champion}${
          report.bracket.runnerUp ? `   ·   Finalçy (2-nji orun): ${report.bracket.runnerUp}` : ""
        }`,
      );
      pdf.text(champLine, PAD + 10, y + 17.5);
      y += 36;
    }

    const bCols = [
      { label: "Tapgyr", w: 92 },
      { label: "Komanda 1", w: 142 },
      { label: "Hasap", w: 50 },
      { label: "Komanda 2", w: 142 },
      { label: "Ýeňiji", w: CONTENT_W - (92 + 142 + 50 + 142) },
    ];
    const bRowH = 21;

    const drawBracketHeader = () => {
      pdf.setFillColor(2, 61, 45);
      pdf.rect(PAD, y, CONTENT_W, bRowH, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(8);
      let cx = PAD + 6;
      bCols.forEach((c) => {
        pdf.text(nfc(c.label), cx, y + 13.5);
        cx += c.w;
      });
      y += bRowH;
    };

    ensureSpace(bRowH * 2);
    drawBracketHeader();

    report.bracket.matches.forEach((m, idx) => {
      if (y + bRowH > MAX_Y) {
        pdf.addPage();
        y = PAD;
        drawBracketHeader();
      }
      if (m.round === "final") {
        pdf.setFillColor(254, 252, 232);
      } else if (idx % 2 === 1) {
        pdf.setFillColor(240, 253, 244);
      } else {
        pdf.setFillColor(255, 255, 255);
      }
      pdf.setDrawColor(229, 231, 235);
      pdf.setLineWidth(0.5);
      pdf.rect(PAD, y, CONTENT_W, bRowH, "FD");

      const t1 = pdf.splitTextToSize(
        nfc(m.seed1 ? `#${m.seed1} ${m.team1_name}` : m.team1_name),
        bCols[1].w - 8,
      )[0];
      const t2 = pdf.splitTextToSize(
        nfc(m.seed2 ? `#${m.seed2} ${m.team2_name}` : m.team2_name),
        bCols[3].w - 8,
      )[0];
      const winnerStr = pdf.splitTextToSize(nfc(m.winner_name ?? "Garaşylýar"), bCols[4].w - 8)[0];
      const scoreStr = m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—";

      const vals = [m.roundLabel, t1 ?? "", scoreStr, t2 ?? "", winnerStr ?? ""];
      let cx = PAD + 6;
      pdf.setFontSize(8);
      vals.forEach((v, cIdx) => {
        if (cIdx === 4 && m.winner_name) {
          pdf.setTextColor(4, 120, 87);
          pdf.setFont("TimesNewRoman", "bold");
        } else if (cIdx === 0 || cIdx === 2) {
          pdf.setTextColor(2, 61, 45);
          pdf.setFont("TimesNewRoman", "bold");
        } else {
          pdf.setTextColor(17, 24, 39);
          pdf.setFont("TimesNewRoman", "normal");
        }
        pdf.text(nfc(v), cx, y + 13.5);
        cx += bCols[cIdx].w;
      });
      y += bRowH;
    });
    y += 16;
  }

  // Tournament Analytics & Top Scorers
  if (sections.analytics) {
    if (report.analytics) {
      drawSectionTitle("Turnir analitikasy we netijelilik");
      const a = report.analytics;
      const boxGap = 10;
      const boxW = (CONTENT_W - boxGap) / 2;
      const boxH = 44;
      const kpis = [
        {
          label: "Tamamlanan oýunlar / Jemi",
          val: `${a.completedMatches} oýun · ${a.totalScored} jemi (${a.avgPerMatch}/oýun)`,
        },
        {
          label: "Iň güýçli hüjüm",
          val: a.bestAttack ? `${a.bestAttack.name} (${a.bestAttack.value} geçirilen)` : "Maglumat ýok",
        },
        {
          label: "Iň berk gorag",
          val: a.bestDefense ? `${a.bestDefense.name} (${a.bestDefense.value} goýberilen)` : "Maglumat ýok",
        },
        {
          label: "Iň gowy tapawut (+/-)",
          val: a.bestDiff
            ? `${a.bestDiff.name} (${formatDiff(a.bestDiff.value)}${
                a.bestDiff.winRate != null ? `, ${a.bestDiff.winRate}% ýeňiş` : ""
              })`
            : "Maglumat ýok",
        },
      ];

      ensureSpace(boxH * 2 + boxGap + 12);
      kpis.forEach((k, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const bx = PAD + col * (boxW + boxGap);
        const by = y + row * (boxH + 8);
        pdf.setFillColor(249, 250, 251);
        pdf.setDrawColor(209, 213, 219);
        pdf.setLineWidth(0.7);
        pdf.rect(bx, by, boxW, boxH, "FD");

        pdf.setTextColor(75, 85, 99);
        pdf.setFont("TimesNewRoman", "normal");
        pdf.setFontSize(8);
        pdf.text(nfc(k.label), bx + 10, by + 16);

        pdf.setTextColor(2, 61, 45);
        pdf.setFont("TimesNewRoman", "bold");
        pdf.setFontSize(9.5);
        const vLine = pdf.splitTextToSize(nfc(k.val), boxW - 20)[0] ?? nfc(k.val);
        pdf.text(vLine, bx + 10, by + 33);
      });
      y += boxH * 2 + 22;
    }

    if (report.topScorers && report.topScorers.length > 0) {
      drawSectionTitle(
        report.sportLabel === SPORT_LABELS.mini_futbol
          ? "Iň netijeli bombardirler"
          : "Möwsümiň iň netijeli bombardirleri (Kiçi-futbol)",
      );
      const totalGoals = report.topScorers.reduce((sum, s) => sum + s.goals, 0);
      const sCols = [
        { label: "#", w: 28 },
        { label: "Oýunçy", w: 195 },
        { label: "Komanda", w: 175 },
        { label: "Gollar", w: 65 },
        { label: "Paý %", w: CONTENT_W - (28 + 195 + 175 + 65) },
      ];
      const sRowH = 21;

      const drawScorerHeader = () => {
        pdf.setFillColor(4, 120, 87);
        pdf.rect(PAD, y, CONTENT_W, sRowH, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("TimesNewRoman", "bold");
        pdf.setFontSize(8.5);
        let cx = PAD + 6;
        sCols.forEach((c) => {
          pdf.text(nfc(c.label), cx, y + 13.5);
          cx += c.w;
        });
        y += sRowH;
      };

      ensureSpace(sRowH * 2);
      drawScorerHeader();

      report.topScorers.slice(0, 15).forEach((s, idx) => {
        if (y + sRowH > MAX_Y) {
          pdf.addPage();
          y = PAD;
          drawScorerHeader();
        }
        if (idx === 0) {
          pdf.setFillColor(254, 249, 195);
        } else if (idx % 2 === 1) {
          pdf.setFillColor(240, 253, 244);
        } else {
          pdf.setFillColor(255, 255, 255);
        }
        pdf.setDrawColor(229, 231, 235);
        pdf.setLineWidth(0.5);
        pdf.rect(PAD, y, CONTENT_W, sRowH, "FD");

        const share = totalGoals > 0 ? `${Math.round((s.goals / totalGoals) * 1000) / 10}%` : "0%";
        const vals = [
          String(idx + 1),
          pdf.splitTextToSize(nfc(s.name), sCols[1].w - 10)[0] ?? nfc(s.name),
          pdf.splitTextToSize(nfc(s.team), sCols[2].w - 10)[0] ?? nfc(s.team),
          String(s.goals),
          share,
        ];
        let cx = PAD + 6;
        pdf.setFontSize(8.5);
        vals.forEach((v, cIdx) => {
          pdf.setTextColor(cIdx === 3 ? 4 : 17, cIdx === 3 ? 120 : 24, cIdx === 3 ? 87 : 39);
          pdf.setFont("TimesNewRoman", cIdx === 1 || cIdx === 3 ? "bold" : "normal");
          pdf.text(nfc(v), cx, y + 13.5);
          cx += sCols[cIdx].w;
        });
        y += sRowH;
      });
      y += 16;
    }

    // Season Awards + Match MVPs
    if (report.awards.length > 0 || report.matchMvps.length > 0) {
      drawSectionTitle("Möwsümiň we oýunlaryň iň gowy oýunçylary");
      report.awards.forEach((a) => {
        const text = nfc(`★ ${a.award_title}: ${a.player_name} (${a.team_name ?? "—"})`);
        pdf.setFont("TimesNewRoman", "bold");
        pdf.setFontSize(9.5);
        const lines = pdf.splitTextToSize(text, CONTENT_W - 12);
        ensureSpace(lines.length * 13 + 6);
        pdf.setTextColor(2, 61, 45);
        pdf.text(lines, PAD + 6, y);
        y += lines.length * 13 + 4;
      });
      report.matchMvps.slice(0, 12).forEach((m, idx) => {
        const text = nfc(
          `${idx + 1}. ${m.name} (${m.teamName}) — ${SPORT_LABELS[m.sport] ?? m.sport}: ${m.mvpCount} gezek oýnuň MVP-si`,
        );
        pdf.setFont("TimesNewRoman", "normal");
        pdf.setFontSize(9);
        const lines = pdf.splitTextToSize(text, CONTENT_W - 12);
        ensureSpace(lines.length * 12 + 4);
        pdf.setTextColor(31, 41, 55);
        pdf.text(lines, PAD + 6, y);
        y += lines.length * 12 + 3;
      });
      y += 12;
    }
  }

  // Matches + MVPs + Lineups
  if (sections.matches && report.matches.length > 0) {
    drawSectionTitle("Oýun netijeleri, MVP we Oýunçylaryň pozisiýalary");
    report.matches.slice(0, 50).forEach((m, idx) => {
      const scoreText =
        m.score_summary ?? (m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "Meýilleşdirilen");
      const teamsLabel = m.participants_summary ? m.team1_name : `${m.team1_name} vs ${m.team2_name}`;
      const headerStr = nfc(
        `${m.match_date} · ${getMatchSportLabel(m)} — ${teamsLabel} (${scoreText})`,
      );
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(9);
      const headerLines = pdf.splitTextToSize(headerStr, CONTENT_W - 16);

      const extraParts: string[] = [];
      if (m.participants_summary) extraParts.push(`Gatnaşyjylar: ${m.participants_summary}`);
      if (m.mvp_name) extraParts.push(`Iň gowy oýunçy: ${m.mvp_name}`);
      if (m.lineup1?.length) extraParts.push(`${m.team1_name}: ${m.lineup1.join(", ")}`);
      if (m.lineup2?.length) extraParts.push(`${m.team2_name}: ${m.lineup2.join(", ")}`);

      pdf.setFont("TimesNewRoman", "normal");
      pdf.setFontSize(8);
      const extraLines = extraParts.flatMap((p) => pdf.splitTextToSize(nfc(p), CONTENT_W - 16));

      const blockH = 12 + headerLines.length * 12 + extraLines.length * 11 + (extraLines.length ? 4 : 0);
      ensureSpace(blockH + 6);

      if (idx % 2 === 0) {
        pdf.setFillColor(249, 250, 251);
      } else {
        pdf.setFillColor(255, 255, 255);
      }
      pdf.setDrawColor(229, 231, 235);
      pdf.setLineWidth(0.5);
      pdf.rect(PAD, y, CONTENT_W, blockH, "FD");

      let cy = y + 14;
      pdf.setTextColor(4, 120, 87);
      pdf.setFont("TimesNewRoman", "bold");
      pdf.setFontSize(9);
      pdf.text(headerLines, PAD + 8, cy);
      cy += headerLines.length * 12;

      if (extraLines.length > 0) {
        pdf.setTextColor(75, 85, 99);
        pdf.setFont("TimesNewRoman", "normal");
        pdf.setFontSize(8);
        pdf.text(extraLines, PAD + 8, cy + 2);
      }

      y += blockH + 5;
    });
  }

  // Footer page numbers
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setTextColor(107, 114, 128);
    pdf.setFont("TimesNewRoman", "normal");
    pdf.setFontSize(8.5);
    pdf.text(nfc(`"Sport" ulgamy · Sahypa ${i} / ${totalPages}`), PAD, H - 18);
  }

  pdf.save(`sport-hasabat-${safeFileSlug(report.sportLabel)}-${safeFileSlug(report.season)}.pdf`);
}

async function exportSeasonReportPdfCanvasFallback(report: SeasonReportPayload, logoPng: string | null) {
  const sections = resolveSections(report.sections);
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const W = 1240;
  const H = 1754;
  const PAD = 64;
  const MAX_Y = H - 72;
  const todayStr = formatTodayDate();

  const logoImg: HTMLImageElement | null = logoPng
    ? await new Promise((resolve) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => resolve(null);
        i.src = logoPng;
      })
    : null;

  const pages: HTMLCanvasElement[] = [];
  const createPage = () => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    pages.push(c);
    return { canvas: c, ctx };
  };

  let { ctx } = createPage();
  let y = PAD;

  const ensureSpace = (needed: number) => {
    if (y + needed > MAX_Y) {
      ({ ctx } = createPage());
      y = PAD;
    }
  };

  ctx.fillStyle = "#023D2D";
  ctx.fillRect(0, 0, W, 166);
  ctx.fillStyle = "#047857";
  ctx.fillRect(0, 158, W, 8);

  if (logoImg) {
    ctx.drawImage(logoImg, PAD, 22, 100, 116);
  }
  const textX = logoImg ? PAD + 124 : PAD;
  ctx.fillStyle = "#FFF6DC";
  ctx.font = "700 34px 'Times New Roman', 'Liberation Serif', Georgia, serif";
  ctx.fillText(nfc(report.title), textX, 68);
  ctx.fillStyle = "#D1FAE5";
  ctx.font = "500 20px 'Times New Roman', 'Liberation Serif', Georgia, serif";
  ctx.fillText(
    nfc(
      `${report.subtitle} · Möwsüm: ${report.season} · ${
        report.seasonCompleted ? "Möwsüm tamamlandy" : "Dowam edýär"
      }`,
    ),
    textX,
    104,
  );
  ctx.fillStyle = "#E5B94E";
  ctx.font = "600 16px 'Times New Roman', 'Liberation Serif', Georgia, serif";
  ctx.fillText(`Taýýarlanan senesi: ${todayStr}`, textX, 134);

  y = 204;

  const drawSectionTitle = (title: string) => {
    ensureSpace(64);
    ctx.fillStyle = "#047857";
    ctx.font = "700 24px 'Times New Roman', 'Liberation Serif', Georgia, serif";
    ctx.fillText(nfc(title), PAD, y);
    y += 10;
    ctx.fillStyle = "#D1FAE5";
    ctx.fillRect(PAD, y, W - PAD * 2, 2);
    y += 24;
  };

  if (sections.standings && report.standings.length > 0) {
    drawSectionTitle(`Liga tablisasy — ${report.sportLabel}`);
    report.standings.forEach((r, idx) => {
      ensureSpace(36);
      ctx.fillStyle = "#111827";
      ctx.font = "500 16px 'Times New Roman', 'Liberation Serif', Georgia, serif";
      ctx.fillText(
        nfc(
          `${idx + 1}. ${r.name} — ${r.points} utuk (O: ${r.played}, Ý: ${r.wins}, F:G ${r.pointsFor}:${r.pointsAgainst}, Tap: ${formatDiff(r.diff)}, Ý%: ${r.winRate}%, Reýting: ${r.rating})`,
        ),
        PAD,
        y,
      );
      y += 28;
    });
    y += 14;
  }

  if (sections.bracket && report.bracket && report.bracket.matches.length > 0) {
    drawSectionTitle(`Pleý-off shemasynyň netijeleri (${report.bracket.bracketSize} topar)`);
    if (report.bracket.champion) {
      ensureSpace(34);
      ctx.fillStyle = "#023D2D";
      ctx.font = "700 18px 'Times New Roman', 'Liberation Serif', Georgia, serif";
      ctx.fillText(nfc(`Çempion: ${report.bracket.champion}`), PAD, y);
      y += 30;
    }
    report.bracket.matches.forEach((m) => {
      ensureSpace(32);
      ctx.fillStyle = "#111827";
      ctx.font = "500 16px 'Times New Roman', 'Liberation Serif', Georgia, serif";
      const score = m.status === "completed" ? `${m.score1 ?? 0}:${m.score2 ?? 0}` : "—";
      ctx.fillText(
        nfc(`${m.roundLabel}: ${m.team1_name} vs ${m.team2_name} (${score})${m.winner_name ? ` → Ýeňiji: ${m.winner_name}` : ""}`),
        PAD,
        y,
      );
      y += 26;
    });
    y += 14;
  }

  if (sections.analytics && report.topScorers && report.topScorers.length > 0) {
    drawSectionTitle("Iň netijeli bombardirler");
    report.topScorers.slice(0, 15).forEach((s, idx) => {
      ensureSpace(32);
      ctx.fillStyle = "#111827";
      ctx.font = "500 16px 'Times New Roman', 'Liberation Serif', Georgia, serif";
      ctx.fillText(nfc(`${idx + 1}. ${s.name} (${s.team}) — ${s.goals} gol`), PAD, y);
      y += 26;
    });
  }

  pages.forEach((p, idx) => {
    const pctx = p.getContext("2d")!;
    pctx.fillStyle = "#6B7280";
    pctx.font = "500 14px 'Times New Roman', 'Liberation Serif', Georgia, serif";
    pctx.fillText(`"Sport" ulgamy · Sahypa ${idx + 1} / ${pages.length}`, PAD, H - 30);
  });

  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();
  pages.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage();
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, pdfW, pdfH);
  });

  pdf.save(`sport-hasabat-${safeFileSlug(report.sportLabel)}-${safeFileSlug(report.season)}.pdf`);
}

export async function exportSeasonReportPdf(report: SeasonReportPayload) {
  const [fonts, logoPng] = await Promise.all([loadUnicodePdfFonts(), loadLogoPngDataUrl()]);
  if (fonts) {
    await exportSeasonReportPdfVector(report, fonts, logoPng);
  } else {
    await exportSeasonReportPdfCanvasFallback(report, logoPng);
  }
}
