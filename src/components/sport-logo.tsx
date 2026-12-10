import { cn } from "@/lib/utils";

export function SportBrandLogo({ className }: { className?: string }) {
  return (
    <img
      src="/sport-logo.svg"
      alt="Sport ulgamynyň logosy"
      className={cn("shrink-0 object-contain select-none", className)}
    />
  );
}

export const SVG_CREST_PRESETS = [
  { label: "Zümrüt", bg: "#0F766E", accent: "#FDE68A" },
  { label: "Gök", bg: "#1D4ED8", accent: "#93C5FD" },
  { label: "Altyn", bg: "#D97706", accent: "#FEF3C7" },
  { label: "Ýaşyl", bg: "#15803D", accent: "#BBF7D0" },
  { label: "Gyrmyzy", bg: "#BE123C", accent: "#FECDD3" },
  { label: "Benewşe", bg: "#6D28D9", accent: "#DDD6FE" },
];

export function buildTeamSvgFile(teamName: string, bgHex: string, accentHex: string): File {
  const cleanInitials =
    (teamName || "SP")
      .trim()
      .split(/\s+/)
      .map((w) => w[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase() || "SP";

  const escaped = cleanInitials.replace(/[^A-Z0-9ÄÖÜŇÇŞŽÝ]/gi, "").slice(0, 3) || "SP";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <path d="M32 4L56 13V31C56 46.2 45.6 56.8 32 60C18.4 56.8 8 46.2 8 31V13L32 4Z" fill="${bgHex}"/>
  <path d="M32 8L52 15.5V31C52 43.8 43.3 52.8 32 55.6C20.7 52.8 12 43.8 12 31V15.5L32 8Z" stroke="${accentHex}" stroke-width="2"/>
  <text x="32" y="38" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="18" font-weight="800">${escaped}</text>
</svg>`;
  return new File([svg], `${escaped.toLowerCase()}-logo.svg`, { type: "image/svg+xml" });
}
