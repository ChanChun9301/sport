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
import { SPORT_LABELS } from "./sports";
import type { MvpRow, StandingRow } from "./standings";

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
}

export interface SeasonReportPayload {
  title: string;
  subtitle: string;
  season: string;
  sportLabel: string;
  seasonCompleted: boolean;
  standings: StandingRow[];
  awards: ExportAwardRow[];
  matchMvps: MvpRow[];
  matches: ExportMatchRow[];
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

// ======================= DOCX EXPORT =======================

const EMERALD_HEX = "047857";
const EMERALD_LIGHT_HEX = "ECFDF5";
const GOLD_LIGHT_HEX = "FEF9C3";
const DOCX_FONT = "Arial";

function makeCell(text: string, opts?: { bold?: boolean; fill?: string; color?: string; align?: any }) {
  return new TableCell({
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text: nfc(text) || "—",
            bold: opts?.bold,
            color: opts?.color,
            size: 19,
            font: DOCX_FONT,
          }),
        ],
      }),
    ],
  });
}

export async function exportSeasonReportDocx(report: SeasonReportPayload) {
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

  // Top 3 podium if standings exist
  if (report.standings.length > 0) {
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
    );
  }

  // Standings table
  if (report.standings.length > 0) {
    children.push(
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
              makeCell("Tap", { bold: true, fill: EMERALD_HEX, color: "FFFFFF", align: AlignmentType.CENTER }),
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
                  makeCell(r.diff > 0 ? `+${r.diff}` : String(r.diff), {
                    align: AlignmentType.CENTER,
                    fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                  }),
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

  // Season & Match MVPs
  if (report.awards.length > 0 || report.matchMvps.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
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

  // Matches with MVPs and lineups/positions
  if (report.matches.length > 0) {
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
          ...report.matches.slice(0, 40).map((m, idx) => {
            const notesParts: string[] = [];
            if (m.mvp_name) notesParts.push(`MVP: ${m.mvp_name}`);
            if (m.lineup1 && m.lineup1.length > 0) notesParts.push(`${m.team1_name}: ${m.lineup1.join(", ")}`);
            if (m.lineup2 && m.lineup2.length > 0) notesParts.push(`${m.team2_name}: ${m.lineup2.join(", ")}`);
            return new TableRow({
              children: [
                makeCell(`${m.match_date}\n${SPORT_LABELS[m.sport] ?? m.sport}`, {
                  fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                }),
                makeCell(`${m.team1_name} vs ${m.team2_name}`, {
                  bold: true,
                  fill: idx % 2 === 1 ? EMERALD_LIGHT_HEX : undefined,
                }),
                makeCell(m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—", {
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

  const doc = new Document({
    styles: {
      default: {
        document: {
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
          fetch("/fonts/DejaVuSans.ttf"),
          fetch("/fonts/DejaVuSans-Bold.ttf"),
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
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  pdf.addFileToVFS("DejaVuSans.ttf", fonts.regular);
  pdf.addFont("DejaVuSans.ttf", "DejaVuSans", "normal");
  pdf.addFileToVFS("DejaVuSans-Bold.ttf", fonts.bold);
  pdf.addFont("DejaVuSans-Bold.ttf", "DejaVuSans", "bold");

  const W = pdf.internal.pageSize.getWidth(); // 595.28
  const H = pdf.internal.pageSize.getHeight(); // 841.89
  const PAD = 34;
  const CONTENT_W = W - PAD * 2;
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
  pdf.setFont("DejaVuSans", "bold");
  pdf.setFontSize(15);
  const titleLines = pdf.splitTextToSize(nfc(report.title), headerMaxW);
  pdf.text(titleLines[0] ?? nfc(report.title), textX, 34);

  pdf.setTextColor(209, 250, 229); // #D1FAE5
  pdf.setFont("DejaVuSans", "normal");
  pdf.setFontSize(10);
  const subtitleText = nfc(
    `${report.subtitle} · Möwsüm: ${report.season} · ${
      report.seasonCompleted ? "Möwsüm tamamlandy" : "Dowam edýär"
    }`,
  );
  const subLines = pdf.splitTextToSize(subtitleText, headerMaxW);
  pdf.text(subLines[0] ?? subtitleText, textX, 54);

  pdf.setTextColor(229, 185, 78); // #E5B94E
  pdf.setFont("DejaVuSans", "bold");
  pdf.setFontSize(8.5);
  pdf.text(nfc(`Taýýarlanan senesi: ${todayStr}`), textX, 74);

  y = 118;

  const drawSectionTitle = (title: string) => {
    ensureSpace(36);
    pdf.setTextColor(4, 120, 87); // #047857
    pdf.setFont("DejaVuSans", "bold");
    pdf.setFontSize(12);
    pdf.text(nfc(title), PAD, y);
    y += 5;
    pdf.setFillColor(209, 250, 229); // #D1FAE5
    pdf.rect(PAD, y, CONTENT_W, 1.2, "F");
    y += 14;
  };

  // Podium Summary
  if (report.standings.length > 0) {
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
      pdf.setFont("DejaVuSans", "bold");
      pdf.setFontSize(8.5);
      pdf.text(`${idx + 1}-nji orun`, x + 9, y + 15);

      pdf.setTextColor(2, 61, 45);
      pdf.setFont("DejaVuSans", "bold");
      pdf.setFontSize(11);
      const nameLines = pdf.splitTextToSize(nfc(p.name), cardW - 18);
      pdf.text(nameLines[0] ?? nfc(p.name), x + 9, y + 31);

      pdf.setTextColor(55, 65, 81);
      pdf.setFont("DejaVuSans", "normal");
      pdf.setFontSize(8.5);
      pdf.text(nfc(`${p.points} utuk · Reýting: ${p.rating}`), x + 9, y + 46);
    });
    y += cardH + 18;
  }

  // Standings Table
  if (report.standings.length > 0) {
    drawSectionTitle(`Liga tablisasy — ${report.sportLabel}`);
    const cols = [
      { label: "#", w: 24 },
      { label: "Komanda", w: 185 },
      { label: "O", w: 38 },
      { label: "Ý", w: 38 },
      { label: "D", w: 38 },
      { label: "Ý-ş", w: 38 },
      { label: "Tap", w: 48 },
      { label: "Utuk", w: 54 },
      { label: "Reýting", w: CONTENT_W - (24 + 185 + 38 + 38 + 38 + 38 + 48 + 54) },
    ];
    const rowH = 21;

    const drawStandHeader = () => {
      pdf.setFillColor(4, 120, 87);
      pdf.rect(PAD, y, CONTENT_W, rowH, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("DejaVuSans", "bold");
      pdf.setFontSize(8.5);
      let cx = PAD + 6;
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

      const nameTrimmed = pdf.splitTextToSize(nfc(r.name), cols[1].w - 10)[0] ?? nfc(r.name);
      const vals = [
        String(idx + 1),
        nameTrimmed,
        String(r.played),
        String(r.wins),
        String(r.draws),
        String(r.losses),
        r.diff > 0 ? `+${r.diff}` : String(r.diff),
        String(r.points),
        String(r.rating),
      ];
      let cx = PAD + 6;
      pdf.setFontSize(8.5);
      vals.forEach((v, cIdx) => {
        if (cIdx === 7) {
          pdf.setTextColor(4, 120, 87);
        } else {
          pdf.setTextColor(17, 24, 39);
        }
        pdf.setFont("DejaVuSans", cIdx === 1 || cIdx === 7 ? "bold" : "normal");
        pdf.text(nfc(v), cx, y + 13.5);
        cx += cols[cIdx].w;
      });
      y += rowH;
    });
    y += 16;
  }

  // Season Awards + Match MVPs
  if (report.awards.length > 0 || report.matchMvps.length > 0) {
    drawSectionTitle("Möwsümiň we oýunlaryň iň gowy oýunçylary");
    report.awards.forEach((a) => {
      const text = nfc(`★ ${a.award_title}: ${a.player_name} (${a.team_name ?? "—"})`);
      pdf.setFont("DejaVuSans", "bold");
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
      pdf.setFont("DejaVuSans", "normal");
      pdf.setFontSize(9);
      const lines = pdf.splitTextToSize(text, CONTENT_W - 12);
      ensureSpace(lines.length * 12 + 4);
      pdf.setTextColor(31, 41, 55);
      pdf.text(lines, PAD + 6, y);
      y += lines.length * 12 + 3;
    });
    y += 12;
  }

  // Matches + MVPs + Lineups
  if (report.matches.length > 0) {
    drawSectionTitle("Oýun netijeleri, MVP we Oýunçylaryň pozisiýalary");
    report.matches.slice(0, 40).forEach((m, idx) => {
      const scoreText = m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "Meýilleşdirilen";
      const headerStr = nfc(
        `${m.match_date} · ${SPORT_LABELS[m.sport] ?? m.sport} — ${m.team1_name} vs ${m.team2_name} (${scoreText})`,
      );
      pdf.setFont("DejaVuSans", "bold");
      pdf.setFontSize(9);
      const headerLines = pdf.splitTextToSize(headerStr, CONTENT_W - 16);

      const extraParts: string[] = [];
      if (m.mvp_name) extraParts.push(`Iň gowy oýunçy: ${m.mvp_name}`);
      if (m.lineup1?.length) extraParts.push(`${m.team1_name}: ${m.lineup1.join(", ")}`);
      if (m.lineup2?.length) extraParts.push(`${m.team2_name}: ${m.lineup2.join(", ")}`);

      pdf.setFont("DejaVuSans", "normal");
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
      pdf.setFont("DejaVuSans", "bold");
      pdf.setFontSize(9);
      pdf.text(headerLines, PAD + 8, cy);
      cy += headerLines.length * 12;

      if (extraLines.length > 0) {
        pdf.setTextColor(75, 85, 99);
        pdf.setFont("DejaVuSans", "normal");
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
    pdf.setFont("DejaVuSans", "normal");
    pdf.setFontSize(8.5);
    pdf.text(nfc(`"Sport" ulgamy · Sahypa ${i} / ${totalPages}`), PAD, H - 18);
  }

  pdf.save(`sport-hasabat-${safeFileSlug(report.sportLabel)}-${safeFileSlug(report.season)}.pdf`);
}

async function exportSeasonReportPdfCanvasFallback(report: SeasonReportPayload, logoPng: string | null) {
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
  ctx.font = "700 34px 'DejaVu Sans', 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(nfc(report.title), textX, 68);
  ctx.fillStyle = "#D1FAE5";
  ctx.font = "500 20px 'DejaVu Sans', 'DM Sans', system-ui, sans-serif";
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
  ctx.font = "600 16px 'DejaVu Sans', 'DM Sans', system-ui, sans-serif";
  ctx.fillText(`Taýýarlanan senesi: ${todayStr}`, textX, 134);

  y = 204;

  const drawSectionTitle = (title: string) => {
    ensureSpace(64);
    ctx.fillStyle = "#047857";
    ctx.font = "700 24px 'DejaVu Sans', 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(nfc(title), PAD, y);
    y += 10;
    ctx.fillStyle = "#D1FAE5";
    ctx.fillRect(PAD, y, W - PAD * 2, 2);
    y += 24;
  };

  if (report.standings.length > 0) {
    drawSectionTitle(`Liga tablisasy — ${report.sportLabel}`);
    report.standings.forEach((r, idx) => {
      ensureSpace(36);
      ctx.fillStyle = "#111827";
      ctx.font = "500 16px 'DejaVu Sans', 'DM Sans', system-ui, sans-serif";
      ctx.fillText(nfc(`${idx + 1}. ${r.name} — ${r.points} utuk (O: ${r.played}, Ý: ${r.wins}, Reýting: ${r.rating})`), PAD, y);
      y += 28;
    });
  }

  pages.forEach((p, idx) => {
    const pctx = p.getContext("2d")!;
    pctx.fillStyle = "#6B7280";
    pctx.font = "500 14px 'DejaVu Sans', 'DM Sans', system-ui, sans-serif";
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
