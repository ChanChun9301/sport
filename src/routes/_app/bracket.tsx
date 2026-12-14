import { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { useSeasons } from "@/lib/use-seasons";
import { DEFAULT_SEASONS, SPORT_LABELS, teamParticipatesIn } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import {
  computeMatchMvps,
  computeStandings,
  computeTopScorers,
  type MatchLite,
} from "@/lib/standings";
import {
  buildBracketPayloads,
  getMatchWinnerId,
  getNextRoundTarget,
  getParticipantId,
  pickBracketSize,
  type BracketMatch,
  type BracketParticipant,
  type BracketSize,
} from "@/lib/bracket";
import {
  buildAnalyticsSummary,
  buildBracketExportSummary,
  exportSeasonReportDocx,
  exportSeasonReportPdf,
  type SeasonReportPayload,
} from "@/lib/export-report";
import { LeagueBracket } from "@/components/league-bracket";
import { ReportExportDialog } from "@/components/report-export-dialog";
import { SeasonAwardDialog, type IndividualLite } from "@/components/season-award-dialog";
import {
  buildScorersFromPlayerStats,
  initPlayerStatsFromDetails,
  MatchLineupEditor,
  MatchMvpPicker,
  MatchPlayerStatsEditor,
  type ClubPlayerLite,
  type LineupSlot,
  type MatchLineups,
  type MatchMvpValue,
  type PlayerMatchStatEntry,
} from "@/components/match-extras-editor";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Flame,
  GitBranch,
  Medal,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Star,
  Table2,
  Trash2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const BRACKET_SIZES: BracketSize[] = [8, 6, 4, 2];

type SeasonAwardRow = {
  id: string;
  season: string;
  sport: string;
  award_title: string;
  player_id: string | null;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  notes: string | null;
};

type LeagueScope = "league" | "all";
type LeagueStatusFilter = "all" | "qualified" | "bye" | "league" | "played";
type LeagueSortBy = "points" | "rating" | "wins" | "diff" | "played" | "name_asc" | "name_desc";

type LeagueSortKey = "rank" | "name" | "played" | "wins" | "draws" | "losses" | "scored" | "diff" | "winRate" | "points" | "rating" | "status";

function formatLineupSlots(slots: LineupSlot[] | undefined): string[] {
  if (!Array.isArray(slots)) return [];
  return slots
    .filter((s) => s?.player_name?.trim())
    .map((s) => `${s.player_name}${s.position ? ` (${s.position})` : ""}`);
}

function BracketPage() {
  const { user, role } = useAuth();
  const { seasonNames, currentSeason } = useSeasons();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSport = (searchParams.get("sport") as SportKind) || "voleybol";
  const [sport, setSport] = useState<SportKind>(
    Object.keys(SPORT_LABELS).includes(initialSport) ? initialSport : "voleybol",
  );
  const [season, setSeason] = useState<string>(DEFAULT_SEASONS[0]);
  const [seasonInitialized, setSeasonInitialized] = useState(false);

  useEffect(() => {
    if (!seasonInitialized && currentSeason) {
      setSeason(currentSeason);
      setSeasonInitialized(true);
    }
  }, [currentSeason, seasonInitialized]);

  const [matches, setMatches] = useState<BracketMatch[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [clubPlayers, setClubPlayers] = useState<ClubPlayerLite[]>([]);
  const [individuals, setIndividuals] = useState<IndividualLite[]>([]);
  const [seasonAwards, setSeasonAwards] = useState<SeasonAwardRow[]>([]);
  const [sportModes, setSportModes] = useState<Record<string, { mode?: string; bracket_size?: BracketSize }>>({});
  const [seasonStatuses, setSeasonStatuses] = useState<Record<string, "active" | "completed">>({});
  const [venues, setVenues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSize, setSelectedSize] = useState<BracketSize>(8);
  const [generating, setGenerating] = useState(false);
  const [editingMatch, setEditingMatch] = useState<BracketMatch | null>(null);
  const [awardDialogOpen, setAwardDialogOpen] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "docx" | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { type: "regenerate"; size: BracketSize }
    | { type: "clear" }
    | null
  >(null);

  // League standings filters & auto-calculation scope
  const [leagueScope, setLeagueScope] = useState<LeagueScope>("league");
  const [leagueSearch, setLeagueSearch] = useState("");
  const [leagueStatusFilter, setLeagueStatusFilter] = useState<LeagueStatusFilter>("all");
  const [leagueSortBy, setLeagueSortBy] = useState<LeagueSortBy>("points");
  const [leagueTableSort, setLeagueTableSort] = useState<SortState<LeagueSortKey> | null>(null);

  const canManage = role === "admin" || role === "coach";

  async function loadAll() {
    setLoading(true);
    const [mRes, tRes, cpRes, indRes, awRes, sRes, vRes] = await Promise.all([
      db.from("matches").select("*").order("round_number", { ascending: true }),
      db.from("teams").select("id,name,sport,sports,logo_url,rating"),
      db.from("team_players").select("id,team_id,full_name,sport,position,jersey_number").order("full_name"),
      db.from("individual_registrations").select("id,full_name,sport").order("full_name"),
      db.from("season_awards").select("*").order("created_at", { ascending: false }),
      db.from("app_settings").select("sport_modes,season_statuses").limit(1).maybeSingle(),
      db.from("venues").select("id,name").eq("active", true).order("name"),
    ]);
    setMatches((mRes.data as BracketMatch[]) ?? []);
    setTeams(tRes.data ?? []);
    setClubPlayers((cpRes.data as ClubPlayerLite[]) ?? []);
    setIndividuals((indRes.data as IndividualLite[]) ?? []);
    setSeasonAwards((awRes.data as SeasonAwardRow[]) ?? []);
    setSportModes((sRes.data as any)?.sport_modes ?? {});
    setSeasonStatuses((sRes.data as any)?.season_statuses ?? {});
    setVenues(vRes.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    const off = db.subscribe(
      ["matches", "teams", "team_players", "individual_registrations", "season_awards", "app_settings", "venues", "seasons"],
      () => loadAll(),
    );
    return off;
  }, []);

  const availableSeasons = useMemo(() => {
    const set = new Set<string>(seasonNames);
    matches.forEach((m) => {
      if (m.season) set.add(m.season);
    });
    seasonAwards.forEach((a) => {
      if (a.season) set.add(a.season);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [seasonNames, matches, seasonAwards]);

  const sportParticipants = useMemo<BracketParticipant[]>(() => {
    return teams
      .filter((t) => teamParticipatesIn(t, sport))
      .map((t) => ({
        id: t.id,
        name: t.name,
        logo_url: t.logo_url,
        rating: t.rating ?? 1000,
      }));
  }, [sport, teams]);

  const participantsMap = useMemo(() => {
    const map: Record<string, BracketParticipant> = {};
    sportParticipants.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [sportParticipants]);

  const allTeamNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    teams.forEach((t) => {
      map[t.id] = t.name;
    });
    return map;
  }, [teams]);

  const baseRatingsMap = useMemo(() => {
    const map: Record<string, number> = {};
    sportParticipants.forEach((p) => {
      map[p.id] = p.rating ?? 1000;
    });
    return map;
  }, [sportParticipants]);

  const seasonSportMatches = useMemo(
    () =>
      matches.filter(
        (m) => m.sport === sport && (m.season ?? DEFAULT_SEASONS[0]) === season,
      ),
    [matches, sport, season],
  );

  const savedBracketMatches = useMemo(
    () => seasonSportMatches.filter((m) => m.details?.stage === "bracket"),
    [seasonSportMatches],
  );

  const leagueMatches = useMemo(
    () =>
      seasonSportMatches.filter(
        (m) =>
          m.details?.stage !== "bracket" &&
          !(m.details?.stage === "holiday" && m.details?.exclude_from_league !== false),
      ),
    [seasonSportMatches],
  );

  const standingsSourceMatches = leagueScope === "all" ? seasonSportMatches : leagueMatches;

  const standings = useMemo(
    () =>
      computeStandings(
        sport,
        standingsSourceMatches as MatchLite[],
        (id) => participantsMap[id]?.name ?? allTeamNamesMap[id] ?? "—",
        baseRatingsMap,
      ),
    [sport, standingsSourceMatches, participantsMap, allTeamNamesMap, baseRatingsMap],
  );

  const autoSize = pickBracketSize(sportParticipants.length);

  useEffect(() => {
    const existingSize = savedBracketMatches[0]?.details?.bracket_size as BracketSize | undefined;
    if (existingSize && BRACKET_SIZES.includes(existingSize)) {
      setSelectedSize(existingSize);
    } else {
      setSelectedSize(autoSize);
    }
  }, [sport, season, savedBracketMatches, autoSize]);

  // Master ordered standings including teams with 0 completed games yet
  const orderedParticipants = useMemo<BracketParticipant[]>(() => {
    const rankedIds = standings.map((s) => s.id);
    const remaining = sportParticipants
      .filter((p) => !rankedIds.includes(p.id))
      .sort((a, b) => (b.rating ?? 1000) - (a.rating ?? 1000));
    return [...rankedIds.map((id) => participantsMap[id]).filter(Boolean), ...remaining];
  }, [standings, participantsMap, sportParticipants]);

  // Combined ranked rows for the League Table (with live calculated stats + original rank)
  const fullStandingsRows = useMemo(() => {
    const byId = new Map(standings.map((s) => [s.id, s]));
    return orderedParticipants.map((p, idx) => {
      const st = byId.get(p.id);
      return {
        rank: idx + 1,
        participant: p,
        row: st ?? {
          id: p.id,
          name: p.name,
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          pointsFor: 0,
          pointsAgainst: 0,
          diff: 0,
          points: 0,
          winRate: 0,
          rating: p.rating ?? 1000,
        },
        qualified: idx < selectedSize,
        bye: selectedSize === 6 && idx < 2,
      };
    });
  }, [orderedParticipants, standings, selectedSize]);

  const filteredStandingsRows = useMemo(() => {
    const q = leagueSearch.trim().toLowerCase();
    const list = fullStandingsRows.filter((item) => {
      if (q && !item.participant.name.toLowerCase().includes(q)) return false;
      if (leagueStatusFilter === "bye" && !item.bye) return false;
      if (leagueStatusFilter === "qualified" && !item.qualified) return false;
      if (leagueStatusFilter === "league" && item.qualified) return false;
      if (leagueStatusFilter === "played" && item.row.played === 0) return false;
      return true;
    });

    if (leagueTableSort) {
      return sortRows(list, leagueTableSort, (item, key) => {
        switch (key) {
          case "rank":
            return item.rank;
          case "name":
            return item.participant.name;
          case "played":
            return item.row.played;
          case "wins":
            return item.row.wins;
          case "draws":
            return item.row.draws;
          case "losses":
            return item.row.losses;
          case "scored":
            return item.row.pointsFor;
          case "diff":
            return item.row.diff;
          case "winRate":
            return item.row.winRate;
          case "points":
            return item.row.points;
          case "rating":
            return item.row.rating;
          case "status":
            return item.bye ? 2 : item.qualified ? 1 : 0;
        }
      });
    }

    if (leagueSortBy === "points") return list;
    return [...list].sort((a, b) => {
      if (leagueSortBy === "name_asc") {
        return a.participant.name.localeCompare(b.participant.name, "tk", { sensitivity: "base" });
      }
      if (leagueSortBy === "name_desc") {
        return b.participant.name.localeCompare(a.participant.name, "tk", { sensitivity: "base" });
      }
      if (leagueSortBy === "played") return b.row.played - a.row.played || b.row.points - a.row.points;
      if (leagueSortBy === "rating") return b.row.rating - a.row.rating;
      if (leagueSortBy === "wins") return b.row.wins - a.row.wins || b.row.points - a.row.points;
      if (leagueSortBy === "diff") return b.row.diff - a.row.diff || b.row.points - a.row.points;
      return 0;
    });
  }, [fullStandingsRows, leagueSearch, leagueStatusFilter, leagueSortBy, leagueTableSort]);

  const tournamentAnalytics = useMemo(() => {
    const activeRows = fullStandingsRows.map((x) => x.row).filter((r) => r.played > 0);
    const completedMatches = standingsSourceMatches.filter((m) => m.status === "completed");
    const totalScored = activeRows.reduce((sum, r) => sum + r.pointsFor, 0);
    const avgPerMatch =
      completedMatches.length > 0 ? Math.round((totalScored / completedMatches.length) * 10) / 10 : 0;

    const bestAttack = [...activeRows].sort((a, b) => b.pointsFor - a.pointsFor)[0] ?? null;
    const bestDefense =
      [...activeRows].sort((a, b) => a.pointsAgainst - b.pointsAgainst || b.played - a.played)[0] ?? null;
    const bestDiff = [...activeRows].sort((a, b) => b.diff - a.diff || b.points - a.points)[0] ?? null;

    const chartData = [...activeRows]
      .sort((a, b) => b.diff - a.diff || b.points - a.points)
      .slice(0, 10)
      .map((r) => ({
        name: r.name.length > 14 ? `${r.name.slice(0, 13)}…` : r.name,
        fullName: r.name,
        diff: r.diff,
        scored: r.pointsFor,
        conceded: r.pointsAgainst,
        points: r.points,
        winRate: r.winRate,
      }));

    return {
      completedCount: completedMatches.length,
      totalScored,
      avgPerMatch,
      bestAttack,
      bestDefense,
      bestDiff,
      chartData,
    };
  }, [fullStandingsRows, standingsSourceMatches]);

  const previewBracketMatches = useMemo<BracketMatch[]>(() => {
    if (savedBracketMatches.length > 0 || sportParticipants.length < 2) return [];
    const payloads = buildBracketPayloads(sport, selectedSize, orderedParticipants, {
      startDate: new Date().toISOString().slice(0, 10),
      venue: venues[0]?.name ?? "Esasy sport zaly",
      userId: user?.id ?? "preview",
      season,
    });
    return payloads.map((p, idx) => ({
      id: `preview-${idx}`,
      ...p,
    })) as BracketMatch[];
  }, [savedBracketMatches.length, sportParticipants.length, sport, selectedSize, orderedParticipants, venues, user?.id, season]);

  const displayMatches = savedBracketMatches.length > 0 ? savedBracketMatches : previewBracketMatches;
  const isPreviewMode = savedBracketMatches.length === 0 && previewBracketMatches.length > 0;
  const currentMode = sportModes[sport]?.mode ?? (savedBracketMatches.length > 0 ? "bracket" : "league");

  // Season completion detection & summary data
  const manualSeasonStatus = seasonStatuses[season];
  const allSportMatchesDone =
    seasonSportMatches.length > 0 &&
    seasonSportMatches.every((m) => m.status === "completed" || m.status === "cancelled");
  const isSeasonCompleted =
    manualSeasonStatus === "completed" || (manualSeasonStatus !== "active" && allSportMatchesDone);

  const completedCount = seasonSportMatches.filter((m) => m.status === "completed").length;

  const finalMatch = savedBracketMatches.find((m) => m.details?.bracket_round === "final");
  const bracketChampionId = finalMatch ? getMatchWinnerId(finalMatch) : null;
  const bracketChampion = bracketChampionId ? participantsMap[bracketChampionId] : null;
  const bracketRunnerUpId =
    finalMatch && bracketChampionId
      ? getParticipantId(finalMatch, 1) === bracketChampionId
        ? getParticipantId(finalMatch, 2)
        : getParticipantId(finalMatch, 1)
      : null;
  const bracketRunnerUp = bracketRunnerUpId ? participantsMap[bracketRunnerUpId] : null;

  const matchMvpLeaders = useMemo(
    () =>
      computeMatchMvps(
        seasonSportMatches as MatchLite[],
        (id) => participantsMap[id]?.name ?? allTeamNamesMap[id] ?? "—",
      ),
    [seasonSportMatches, participantsMap, allTeamNamesMap],
  );

  const topScorers = useMemo(
    () =>
      computeTopScorers(
        seasonSportMatches as MatchLite[],
        (id) => participantsMap[id]?.name ?? allTeamNamesMap[id] ?? "—",
      ),
    [seasonSportMatches, participantsMap, allTeamNamesMap],
  );

  const filteredSeasonAwards = useMemo(
    () =>
      seasonAwards.filter(
        (a) => a.season === season && (a.sport === sport || a.sport === "general"),
      ),
    [seasonAwards, season, sport],
  );

  const podiumEntries = useMemo(() => {
    const entries: Array<{ place: string; name: string; logoUrl?: string | null; meta: string }> = [];
    if (bracketChampion) {
      const st = standings.find((s) => s.id === bracketChampion.id);
      entries.push({
        place: "1-nji orun (Çempion)",
        name: bracketChampion.name,
        logoUrl: bracketChampion.logo_url,
        meta: st ? `${st.points} utuk · Reýting ${st.rating}` : "Pleý-off ýeňijisi",
      });
      if (bracketRunnerUp) {
        const st2 = standings.find((s) => s.id === bracketRunnerUp.id);
        entries.push({
          place: "2-nji orun (Finalçy)",
          name: bracketRunnerUp.name,
          logoUrl: bracketRunnerUp.logo_url,
          meta: st2 ? `${st2.points} utuk · Reýting ${st2.rating}` : "Final gatnaşyjysy",
        });
      }
      const third = fullStandingsRows.find(
        (r) => r.participant.id !== bracketChampion.id && r.participant.id !== bracketRunnerUp?.id,
      );
      if (third) {
        entries.push({
          place: "3-nji orun",
          name: third.participant.name,
          logoUrl: third.participant.logo_url,
          meta: `${third.row.points} utuk · Reýting ${third.row.rating}`,
        });
      }
      return entries;
    }

    return fullStandingsRows.slice(0, 3).map((item, idx) => ({
      place: `${idx + 1}-nji orun`,
      name: item.participant.name,
      logoUrl: item.participant.logo_url,
      meta: `${item.row.points} utuk · ${item.row.wins} ýeňiş · Reýting ${item.row.rating}`,
    }));
  }, [bracketChampion, bracketRunnerUp, fullStandingsRows, standings]);

  async function toggleSeasonCompletion() {
    if (!canManage) return;
    const nextStatus = isSeasonCompleted ? "active" : "completed";
    const res = await apiFetch("/api/db/season-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ season, status: nextStatus }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      toast.error(body?.error?.message ?? "Möwsüm ýagdaýyny üýtgedip bolmady");
      return;
    }
    setSeasonStatuses(body.season_statuses ?? { ...seasonStatuses, [season]: nextStatus });
    toast.success(
      nextStatus === "completed"
        ? `${season} möwsümi tamamlandy — umumy netijeler açyldy`
        : `${season} möwsümi işjeň ýagdaýa geçirildi`,
    );
  }

  async function deleteSeasonAward(id: string) {
    const { error } = await db.from("season_awards").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Baýrak pozuldy");
    loadAll();
  }

  function buildExportPayload(): SeasonReportPayload {
    const standingsRows = filteredStandingsRows.map((r) => r.row);
    const lookupName = (id: string) => participantsMap[id]?.name ?? allTeamNamesMap[id] ?? "—";
    return {
      title: `"Sport" ulgamy — Möwsüm we Liga hasabaty`,
      subtitle: `${SPORT_LABELS[sport]} · Aýlawly liga we Pleý-off`,
      season,
      sportLabel: SPORT_LABELS[sport],
      seasonCompleted: isSeasonCompleted,
      standings: standingsRows,
      topScorers,
      bracket: buildBracketExportSummary(savedBracketMatches, lookupName, selectedSize),
      analytics: buildAnalyticsSummary(standingsRows, standingsSourceMatches),
      awards: filteredSeasonAwards,
      matchMvps: matchMvpLeaders,
      matches: seasonSportMatches.map((m) => ({
        match_date: m.match_date,
        match_time: m.match_time,
        sport: m.sport,
        round_number: m.round_number,
        team1_name: m.team1_id ? (allTeamNamesMap[m.team1_id] ?? "Topar 1") : "Topar 1",
        team2_name: m.team2_id ? (allTeamNamesMap[m.team2_id] ?? "Topar 2") : "Topar 2",
        score1: m.score1,
        score2: m.score2,
        status: m.status,
        venue: m.venue,
        mvp_name: m.details?.mvp_player_name ?? null,
        lineup1: formatLineupSlots(m.details?.lineups?.team1),
        lineup2: formatLineupSlots(m.details?.lineups?.team2),
      })),
    };
  }

  async function handleExport(kind: "pdf" | "docx") {
    setExporting(kind);
    try {
      const payload = buildExportPayload();
      if (kind === "pdf") {
        await exportSeasonReportPdf(payload);
        toast.success("PDF hasabaty taýýarlandy");
      } else {
        await exportSeasonReportDocx(payload);
        toast.success("DOCX hasabaty taýýarlandy");
      }
    } catch (e: any) {
      toast.error(e?.message || "Eksportda ýalňyşlyk ýüze çykdy");
    } finally {
      setExporting(null);
    }
  }

  async function executeGenerateBracket(size: BracketSize) {
    if (!canManage || !user) return;
    if (sportParticipants.length < 2) {
      return toast.error("Liga shemasyny gurmak üçin iň azyndan 2 topar gerek");
    }

    setGenerating(true);
    try {
      const payloads = buildBracketPayloads(sport, size, orderedParticipants, {
        startDate: new Date().toISOString().slice(0, 10),
        venue: venues[0]?.name ?? "Esasy sport zaly",
        userId: user.id,
        season,
      });

      const res = await apiFetch("/api/db/bracket/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sport,
          season,
          bracket_size: size,
          matches: payloads,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Liga shemasy döredilmedi");

      setSelectedSize(size);
      toast.success(`${SPORT_LABELS[sport]} (${season}) — ${size} toparly pleý-off shemasy täzelendi`);
      await loadAll();
    } catch (e: any) {
      toast.error(e.message || "Liga shemasy döredilmedi");
    } finally {
      setGenerating(false);
    }
  }

  async function executeClearBracket() {
    if (!canManage) return;
    setGenerating(true);
    try {
      const res = await apiFetch(
        `/api/db/bracket/${encodeURIComponent(sport)}?season=${encodeURIComponent(season)}`,
        { method: "DELETE" },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Shema arassalanyp bilmedi");
      toast.success(`${SPORT_LABELS[sport]} (${season}) pleý-off shemasy arassalandy`);
      await loadAll();
    } catch (e: any) {
      toast.error(e.message || "Shema arassalanyp bilmedi");
    } finally {
      setGenerating(false);
    }
  }

  function handleGenerateClick(size: BracketSize) {
    if (sportParticipants.length < 2) {
      toast.error("Liga shemasyny gurmak üçin iň azyndan 2 topar gerek");
      return;
    }
    if (savedBracketMatches.length > 0) {
      setConfirmAction({ type: "regenerate", size });
      return;
    }
    void executeGenerateBracket(size);
  }

  async function advanceWinnerIfNeeded(updatedMatch: BracketMatch) {
    const winnerId = getMatchWinnerId(updatedMatch);
    const round = updatedMatch.details?.bracket_round;
    const slot = updatedMatch.details?.bracket_slot;
    const size = (updatedMatch.details?.bracket_size ?? selectedSize) as BracketSize;

    if (winnerId && round && typeof slot === "number") {
      const target = getNextRoundTarget(size, round, slot);
      if (target) {
        const nextMatch = savedBracketMatches.find(
          (m) =>
            m.details?.bracket_round === target.nextRound &&
            m.details?.bracket_slot === target.nextSlot,
        );
        if (nextMatch) {
          const teamField = target.side === 1 ? "team1_id" : "team2_id";
          await db
            .from("matches")
            .update({ [teamField]: winnerId })
            .eq("id", nextMatch.id);
        }
      }
    }
  }

  async function handleQuickScore(
    match: BracketMatch,
    score1: number,
    score2: number,
    complete = false,
  ) {
    if (match.id.startsWith("preview-")) {
      toast.error("Ilki 'Pleý-off shemasyny işe giriz' düwmesine basyp oýunlary bazada ýatda saklaň.");
      return;
    }
    const nextStatus = complete ? "completed" : match.status === "planned" ? "ongoing" : match.status;
    const { error } = await db
      .from("matches")
      .update({ score1, score2, status: nextStatus })
      .eq("id", match.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    const updatedMatch: BracketMatch = { ...match, score1, score2, status: nextStatus };
    if (nextStatus === "completed") {
      await advanceWinnerIfNeeded(updatedMatch);
      toast.success("Oýun tamamlandy we ýeňiji indiki tapgyra geçirildi");
    }
    loadAll();
  }

  async function handleSaveMatch(
    match: BracketMatch,
    values: {
      score1: number | null;
      score2: number | null;
      status: string;
      date: string;
      time: string;
      venue: string;
      details: Record<string, any>;
    },
  ) {
    if (match.id.startsWith("preview-")) {
      toast.error("Ilki 'Pleý-off shemasyny işe giriz' düwmesine basyp oýunlary bazada ýatda saklaň.");
      return;
    }

    const { error } = await db
      .from("matches")
      .update({
        score1: values.score1,
        score2: values.score2,
        status: values.status,
        match_date: values.date,
        match_time: values.time,
        venue: values.venue,
        details: values.details,
      })
      .eq("id", match.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    const updatedMatch: BracketMatch = {
      ...match,
      score1: values.score1,
      score2: values.score2,
      status: values.status,
      details: values.details,
    };
    await advanceWinnerIfNeeded(updatedMatch);

    toast.success("Oýun netijesi, MVP we pozisiýalar saklandy");
    setEditingMatch(null);
    loadAll();
  }

  return (
    <div className="p-6 lg:p-10 space-y-6 max-w-7xl">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
            <GitBranch className="size-3.5" /> Awtomatiki Liga we Pleý-off Shemasy
          </p>
          <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">
            Liga, Utuk hasaplaýjy we Pleý-off shemasy
          </h1>
          <p className="text-muted-foreground mt-1.5">
            Awtomatiki utuk hasaplamasy, filtrleme, oýnuň we möwsümiň iň gowy oýunçylary hem-de PDF/DOCX/CSV hasabat eksporty.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={season} onValueChange={setSeason}>
            <SelectTrigger className="w-36 h-9">
              <SelectValue placeholder="Möwsüm" />
            </SelectTrigger>
            <SelectContent>
              {availableSeasons.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 whitespace-nowrap"
            disabled={exporting !== null}
            onClick={() => void handleExport("pdf")}
          >
            <Download className="size-3.5 text-primary" />
            {exporting === "pdf" ? "PDF..." : "PDF"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 whitespace-nowrap"
            disabled={exporting !== null}
            onClick={() => void handleExport("docx")}
          >
            <FileText className="size-3.5 text-primary" />
            {exporting === "docx" ? "DOCX..." : "DOCX"}
          </Button>
          <ReportExportDialog buildPayload={buildExportPayload} buttonLabel="Hasabat eksporty" />

          <Button asChild variant="outline" size="sm" className="gap-1.5 whitespace-nowrap">
            <Link to="/stats">
              <Table2 className="size-4" /> Statistika
            </Link>
          </Button>

          {canManage && (
            <>
              <Button
                variant={isSeasonCompleted ? "outline" : "secondary"}
                size="sm"
                className="gap-1.5 whitespace-nowrap"
                onClick={() => void toggleSeasonCompletion()}
              >
                <CheckCircle2 className="size-3.5 text-primary" />
                {isSeasonCompleted ? "Möwsümi täzeden aç" : "Möwsümi tamamla"}
              </Button>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-muted border">
                {BRACKET_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      selectedSize === sz
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {sz} topar
                  </button>
                ))}
              </div>
              <Button
                onClick={() => handleGenerateClick(selectedSize)}
                disabled={generating || sportParticipants.length < 2}
                size="sm"
                className="gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`size-3.5 ${generating ? "animate-spin" : ""}`} />
                {savedBracketMatches.length > 0
                  ? "Shemany täzele"
                  : `Pleý-off shemasyny işe giriz (${selectedSize})`}
              </Button>
              {savedBracketMatches.length > 0 && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={generating}
                  onClick={() => setConfirmAction({ type: "clear" })}
                  className="gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="size-3.5" /> Arassala
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Sport selector */}
      <Tabs
        value={sport}
        onValueChange={(v) => {
          const next = v as SportKind;
          setSport(next);
          setSearchParams({ sport: next });
        }}
      >
        <TabsList className="flex flex-wrap h-auto">
          {Object.entries(SPORT_LABELS).map(([k, label]) => (
            <TabsTrigger key={k} value={k}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Auto status summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card px-5 py-3.5 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold">{SPORT_LABELS[sport]}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">
            Möwsüm: <strong className="text-foreground">{season}</strong>
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">
            Möwsüm ýagdaýy:{" "}
            <strong className={isSeasonCompleted ? "text-primary" : "text-foreground"}>
              {isSeasonCompleted ? "Tamamlandy" : "Dowam edýär"}
            </strong>
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">
            Topar sany: <strong className="text-foreground tabular-nums">{sportParticipants.length}</strong>
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">
            Awtomatiki shema: <strong className="text-primary">{autoSize} topar</strong>
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">
            Tapgyr:{" "}
            <strong className="text-foreground">
              {currentMode === "bracket" && savedBracketMatches.length > 0
                ? `Işjeň pleý-off (${selectedSize} topar)`
                : isPreviewMode
                  ? `Awtomatiki görkezilýän shema (${selectedSize} topar)`
                  : "Aýlawly liga"}
            </strong>
          </span>
        </div>
        {isPreviewMode && canManage && (
          <span className="text-xs text-primary flex items-center gap-1">
            <CheckCircle2 className="size-3.5" /> Hasap girizmek üçin "Pleý-off shemasyny işe giriz" düwmesine basyň
          </span>
        )}
      </div>

      {/* Visual Bracket Schema */}
      {loading ? (
        <Card>
          <CardContent className="p-12 text-center text-muted-foreground">Ýüklenýär...</CardContent>
        </Card>
      ) : sportParticipants.length < 2 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5 text-primary" />
              {SPORT_LABELS[sport]} üçin ýeterlik topar ýok
            </CardTitle>
            <CardDescription>
              Awtomatiki 8/6/4/2 liga we pleý-off shemasyny görkezmek üçin azyndan 2 topar goşuň.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">
              {SPORT_LABELS[sport]} ({season}) — {selectedSize} toparly Pleý-off shemasy
              {isPreviewMode ? " (Awtomatiki taslama)" : ""}
            </CardTitle>
            <CardDescription>
              {selectedSize === 8 && "Çärýek final (4 oýun) → Ýarym final (2 oýun) → Final → Çempion"}
              {selectedSize === 6 &&
                "Top 2 topar (#1 we #2) göni Ýarym finala geçýär (BYE), 3–6-njy orunlar Saýlama tapgyrynda duşuşýar"}
              {selectedSize === 4 && "Ýarym final (2 oýun) → Final → Çempion"}
              {selectedSize === 2 && "Göni Final duşuşygy → Çempion"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <LeagueBracket
              size={selectedSize}
              matches={displayMatches}
              participants={participantsMap}
              canEdit={canManage && !isPreviewMode}
              onSelectMatch={(m) => setEditingMatch(m)}
              onQuickScore={(m, s1, s2, comp) => void handleQuickScore(m, s1, s2, comp)}
            />
          </CardContent>
        </Card>
      )}

      {/* Season Completion Summary & Best Players (after Play-off bracket) */}
      <Card className={isSeasonCompleted ? "border-primary/50 bg-primary/[0.03]" : ""}>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Medal className="size-5 text-gold" />
              {isSeasonCompleted
                ? `Möwsümiň jemleýji netijeleri (${season})`
                : `Möwsümiň öňdebaryjylary we Iň gowy oýunçylar (${season})`}
            </CardTitle>
            <CardDescription>
              {isSeasonCompleted
                ? `${SPORT_LABELS[sport]} boýunça ${season} möwsümi tamamlandy — baýrakly orunlar, oýun MVP-leri we möwsümiň iň gowy oýunçylary.`
                : `Jemi ${completedCount} / ${seasonSportMatches.length} oýun tamamlandy. Möwsüm tamamlananda umumy netijeler awtomatiki jemlenýär.`}
            </CardDescription>
          </div>
          {canManage && (
            <Button size="sm" className="gap-1.5 shrink-0" onClick={() => setAwardDialogOpen(true)}>
              <Plus className="size-3.5" /> Möwsümiň iň gowy oýunçysyny saýla
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          {podiumEntries.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {podiumEntries.map((entry, idx) => (
                <div
                  key={entry.place}
                  className={`rounded-xl border p-4 flex items-center gap-3 ${
                    idx === 0 ? "border-gold/70 bg-gold/10" : "bg-card"
                  }`}
                >
                  {entry.logoUrl ? (
                    <img
                      src={entry.logoUrl}
                      alt={entry.name}
                      className="size-11 rounded-lg object-contain border bg-background p-1 shrink-0"
                    />
                  ) : (
                    <div className="size-11 rounded-lg bg-primary/10 text-primary grid place-items-center font-bold text-sm shrink-0">
                      #{idx + 1}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-primary">{entry.place}</div>
                    <div className="font-bold text-base truncate">{entry.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{entry.meta}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Official Season Awards */}
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  <Award className="size-4 text-gold" /> Möwsümiň resmi baýraklary
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {filteredSeasonAwards.length} baýrak
                </span>
              </div>
              {filteredSeasonAwards.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  Bu möwsüm üçin entäk baýrak bellenilmedi.
                </p>
              ) : (
                <div className="divide-y divide-border/70">
                  {filteredSeasonAwards.map((aw) => (
                    <div key={aw.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-primary font-semibold">{aw.award_title}</div>
                        <div className="text-sm font-medium truncate">
                          {aw.player_name}
                          {aw.team_name ? ` · ${aw.team_name}` : ""}
                        </div>
                        {aw.notes && (
                          <div className="text-xs text-muted-foreground truncate">{aw.notes}</div>
                        )}
                      </div>
                      {canManage && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 shrink-0"
                          onClick={() => void deleteSeasonAward(aw.id)}
                          aria-label="Baýragy poz"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Automatic Match MVP Leaderboard */}
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  <Star className="size-4 text-primary" /> Oýunlaryň iň gowy oýunçylary (MVP reýtingi)
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {matchMvpLeaders.length} oýunçy
                </span>
              </div>
              {matchMvpLeaders.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  Her oýundan soň saýlanan iň gowy oýunçylar şu ýerde jemlener.
                </p>
              ) : (
                <div className="divide-y divide-border/70">
                  {matchMvpLeaders.slice(0, 6).map((m, idx) => (
                    <div key={`${m.name}-${idx}`} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0 truncate">
                        <span className="font-mono text-xs text-muted-foreground mr-2">#{idx + 1}</span>
                        <span className="font-medium">{m.name}</span>
                        <span className="text-xs text-muted-foreground"> · {m.teamName}</span>
                      </div>
                      <span className="text-xs font-bold text-primary shrink-0 tabular-nums">
                        {m.mvpCount}× MVP
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Companion League Table with Automatic Points & Interactive Filters */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">
                {SPORT_LABELS[sport]} ({season}) — Awtomatiki Liga Tablisasy we Filtrler
              </CardTitle>
              <CardDescription className="mt-1">
                Utuklar tamamlanan oýunlardan awtomatiki hasaplanýar: Woleýbol (3:0/3:1 → 3u, 3:2 → 3+1u) · Kiçi-futbol (3/1/0) · Küşt/Şaşka (1/0.5/0) · Stol tennisi (1/0).
              </CardDescription>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-muted border self-start">
              <button
                type="button"
                onClick={() => setLeagueScope("league")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  leagueScope === "league"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Diňe liga oýunlary
              </button>
              <button
                type="button"
                onClick={() => setLeagueScope("all")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  leagueScope === "all"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Ähli oýunlar (Liga + Pleý-off)
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={leagueSearch}
                onChange={(e) => setLeagueSearch(e.target.value)}
                placeholder="Komanda gözle..."
                className="pl-8 h-9 text-sm"
              />
            </div>

            <Select
              value={leagueStatusFilter}
              onValueChange={(v) => setLeagueStatusFilter(v as LeagueStatusFilter)}
            >
              <SelectTrigger className="w-[195px] h-9 text-xs">
                <SelectValue placeholder="Status boýunça filtr" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Ähli komandalar</SelectItem>
                <SelectItem value="qualified">Pleý-offa geçenler</SelectItem>
                <SelectItem value="bye">Göni Ýarym final (BYE)</SelectItem>
                <SelectItem value="league">Diňe liga tapgyry</SelectItem>
                <SelectItem value="played">Oýun oýnanlar</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={leagueSortBy}
              onValueChange={(v) => {
                setLeagueSortBy(v as LeagueSortBy);
                setLeagueTableSort(null);
              }}
            >
              <SelectTrigger className="w-[190px] h-9 text-xs">
                <SelectValue placeholder="Tertipleme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="points">Utuk boýunça</SelectItem>
                <SelectItem value="rating">Reýting boýunça</SelectItem>
                <SelectItem value="wins">Ýeňiş sany boýunça</SelectItem>
                <SelectItem value="diff">Tapawut boýunça</SelectItem>
                <SelectItem value="played">Oýun sany boýunça</SelectItem>
                <SelectItem value="name_asc">A–Z (Komanda ady)</SelectItem>
                <SelectItem value="name_desc">Z–A (Komanda ady)</SelectItem>
              </SelectContent>
            </Select>

            {(leagueSearch || leagueStatusFilter !== "all" || leagueSortBy !== "points" || leagueTableSort !== null) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-xs"
                onClick={() => {
                  setLeagueSearch("");
                  setLeagueStatusFilter("all");
                  setLeagueSortBy("points");
                  setLeagueTableSort(null);
                }}
              >
                Filtrleri arassala
              </Button>
            )}

            <div className="ml-auto text-xs text-muted-foreground tabular-nums">
              Görkezilýär: <strong>{filteredStandingsRows.length}</strong> / {fullStandingsRows.length}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredStandingsRows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Saýlanan filtr boýunça komanda tapylmady
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableHead label="Orun" sortKey="rank" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k))} className="w-12" />
                  <SortableHead label="Komanda" sortKey="name" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k))} />
                  <SortableHead label="Oýun" sortKey="played" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Ýeňiş" sortKey="wins" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Deň" sortKey="draws" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Ýeňliş" sortKey="losses" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead
                    label={sport === "voleybol" ? "Setler (F:G)" : sport === "mini_futbol" ? "Gol (A:G)" : "Hasap (F:G)"}
                    sortKey="scored"
                    sort={leagueTableSort}
                    onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead label="Tapawut" sortKey="diff" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Ýeňiş %" sortKey="winRate" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Utuk" sortKey="points" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Reýting" sortKey="rating" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Pleý-off statusy" sortKey="status" sort={leagueTableSort} onSort={(k) => setLeagueTableSort((p) => toggleSort(p, k, "desc"))} align="right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStandingsRows.map(({ rank, participant: p, row: st, qualified, bye }) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono tabular-nums font-bold">#{rank}</TableCell>
                    <TableCell className="font-medium">
                      <Link to={`/teams/${p.id}`} className="flex items-center gap-2.5 hover:underline">
                        {p.logo_url ? (
                          <img
                            src={p.logo_url}
                            alt={p.name}
                            className="size-6 rounded object-contain border bg-background p-0.5"
                          />
                        ) : (
                          <div className="size-6 rounded bg-primary/10 text-primary grid place-items-center text-[10px] font-bold">
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span>{p.name}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{st.played}</TableCell>
                    <TableCell className="text-center tabular-nums">{st.wins}</TableCell>
                    <TableCell className="text-center tabular-nums">{st.draws}</TableCell>
                    <TableCell className="text-center tabular-nums">{st.losses}</TableCell>
                    <TableCell className="text-center font-mono text-xs tabular-nums text-muted-foreground">
                      {st.pointsFor} : {st.pointsAgainst}
                    </TableCell>
                    <TableCell
                      className={`text-center font-mono font-semibold tabular-nums ${
                        st.diff > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : st.diff < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-muted-foreground"
                      }`}
                    >
                      {st.diff > 0 ? `+${st.diff}` : st.diff}
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs tabular-nums">
                      {st.winRate}%
                    </TableCell>
                    <TableCell className="text-center font-bold text-primary tabular-nums">
                      {st.points}
                    </TableCell>
                    <TableCell className="text-center font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold">
                        <Star className="size-3 text-gold" />
                        {st.rating}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {bye ? (
                        <span className="font-semibold text-primary">Göni Ýarym final (BYE)</span>
                      ) : qualified ? (
                        <span className="text-foreground">Pleý-offa geçdi</span>
                      ) : (
                        <span className="text-muted-foreground">Liga tapgyry</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Detailed Tournament Standings & Goal Differential Analytics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <BarChart3 className="size-5 text-primary" />
            Turnir analitikasy we {sport === "voleybol" ? "Set" : sport === "mini_futbol" ? "Gol" : "Utuk"} tapawudy ({SPORT_LABELS[sport]})
          </CardTitle>
          <CardDescription>
            Tamamlanan oýunlar boýunça hüjüm, gorag, ortaça netije we toparlaryň +/- tapawut görkezijileri.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border bg-muted/20 p-4 space-y-1">
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <TrendingUp className="size-3.5 text-primary" /> Jemi netije / Ortaça
              </div>
              <div className="text-2xl font-bold tabular-nums">{tournamentAnalytics.totalScored}</div>
              <div className="text-xs text-muted-foreground">
                {tournamentAnalytics.completedCount} oýun · ortaça {tournamentAnalytics.avgPerMatch} / oýun
              </div>
            </div>

            <div className="rounded-xl border bg-muted/20 p-4 space-y-1">
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Flame className="size-3.5 text-emerald-600" /> Iň güýçli hüjüm
              </div>
              <div className="text-lg font-bold truncate">
                {tournamentAnalytics.bestAttack ? tournamentAnalytics.bestAttack.name : "—"}
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                {tournamentAnalytics.bestAttack
                  ? `${tournamentAnalytics.bestAttack.pointsFor} geçirilen (${tournamentAnalytics.bestAttack.played} oýun)`
                  : "Maglumat ýok"}
              </div>
            </div>

            <div className="rounded-xl border bg-muted/20 p-4 space-y-1">
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Shield className="size-3.5 text-primary" /> Iň berk gorag
              </div>
              <div className="text-lg font-bold truncate">
                {tournamentAnalytics.bestDefense ? tournamentAnalytics.bestDefense.name : "—"}
              </div>
              <div className="text-xs text-primary font-medium tabular-nums">
                {tournamentAnalytics.bestDefense
                  ? `${tournamentAnalytics.bestDefense.pointsAgainst} goýberilen (${tournamentAnalytics.bestDefense.played} oýun)`
                  : "Maglumat ýok"}
              </div>
            </div>

            <div className="rounded-xl border bg-muted/20 p-4 space-y-1">
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Trophy className="size-3.5 text-gold" /> Iň gowy tapawut (+/-)
              </div>
              <div className="text-lg font-bold truncate">
                {tournamentAnalytics.bestDiff ? tournamentAnalytics.bestDiff.name : "—"}
              </div>
              <div className="text-xs font-mono font-bold text-primary tabular-nums">
                {tournamentAnalytics.bestDiff
                  ? `${tournamentAnalytics.bestDiff.diff > 0 ? `+${tournamentAnalytics.bestDiff.diff}` : tournamentAnalytics.bestDiff.diff} tapawut (${tournamentAnalytics.bestDiff.winRate}% ýeňiş)`
                  : "Maglumat ýok"}
              </div>
            </div>
          </div>

          {tournamentAnalytics.chartData.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border bg-card p-4 space-y-3">
                <div className="text-sm font-semibold">Toparlaryň +/- Tapawut grafigi</div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={tournamentAnalytics.chartData} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="name" className="text-[11px]" interval={0} angle={-15} textAnchor="end" height={46} />
                      <YAxis className="text-xs" />
                      <Tooltip
                        formatter={(value: any) => [
                          Number(value) > 0 ? `+${value}` : `${value}`,
                          "Tapawut",
                        ]}
                        labelFormatter={(_label, items) => items?.[0]?.payload?.fullName ?? ""}
                      />
                      <ReferenceLine y={0} stroke="currentColor" className="text-muted-foreground/50" />
                      <Bar dataKey="diff" radius={[6, 6, 0, 0]}>
                        {tournamentAnalytics.chartData.map((entry, index) => (
                          <Cell
                            key={`diff-${index}`}
                            fill={entry.diff >= 0 ? "#047857" : "#e11d48"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border bg-card p-4 space-y-3">
                <div className="text-sm font-semibold">Geçirilen vs Goýberilen deňeşdirmesi</div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={tournamentAnalytics.chartData} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="name" className="text-[11px]" interval={0} angle={-15} textAnchor="end" height={46} />
                      <YAxis className="text-xs" />
                      <Tooltip labelFormatter={(_label, items) => items?.[0]?.payload?.fullName ?? ""} />
                      <Bar dataKey="scored" name="Geçirilen" fill="#047857" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="conceded" name="Goýberilen" fill="#d97706" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-4">
              Analitika grafiklerini görmek üçin tamamlanan oýun netijeleri gerek.
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editingMatch} onOpenChange={(o) => !o && setEditingMatch(null)}>
        {editingMatch && (
          <BracketMatchScoreDialog
            match={editingMatch}
            participants={participantsMap}
            clubPlayers={clubPlayers}
            venues={venues}
            onSave={(vals) => void handleSaveMatch(editingMatch, vals)}
            onClose={() => setEditingMatch(null)}
          />
        )}
      </Dialog>

      <Dialog open={awardDialogOpen} onOpenChange={setAwardDialogOpen}>
        {awardDialogOpen && (
          <SeasonAwardDialog
            defaultSeason={season}
            defaultSport={sport}
            seasons={availableSeasons}
            teams={teams.map((t) => ({ id: t.id, name: t.name }))}
            clubPlayers={clubPlayers}
            individuals={individuals}
            userId={user?.id ?? null}
            onClose={() => setAwardDialogOpen(false)}
            onSaved={() => {
              setAwardDialogOpen(false);
              loadAll();
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmAction}
        onOpenChange={(o) => !o && setConfirmAction(null)}
        title={
          confirmAction?.type === "clear"
            ? "Pleý-off shemasyny arassalamalymy?"
            : "Pleý-off shemasyny täzelemelimi?"
        }
        description={
          confirmAction?.type === "clear"
            ? `${SPORT_LABELS[sport]} (${season}) boýunça pleý-off shemasyndaky oýunlar bazadan pozular we sport aýlawly liga moduna geçiriler.`
            : `${SPORT_LABELS[sport]} (${season}) üçin bar bolan pleý-off shemasy täze ${confirmAction?.type === "regenerate" ? confirmAction.size : selectedSize} toparly shema çalşyrylar.`
        }
        confirmLabel={confirmAction?.type === "clear" ? "Arassala" : "Täzele"}
        destructive={confirmAction?.type === "clear"}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (action?.type === "clear") {
            void executeClearBracket();
          } else if (action?.type === "regenerate") {
            void executeGenerateBracket(action.size);
          }
        }}
      />
    </div>
  );
}

function BracketMatchScoreDialog({
  match,
  participants,
  clubPlayers,
  venues,
  onSave,
  onClose,
}: {
  match: BracketMatch;
  participants: Record<string, BracketParticipant>;
  clubPlayers: ClubPlayerLite[];
  venues: Array<{ id: string; name: string }>;
  onSave: (v: {
    score1: number | null;
    score2: number | null;
    status: string;
    date: string;
    time: string;
    venue: string;
    details: Record<string, any>;
  }) => void;
  onClose: () => void;
}) {
  const id1 = getParticipantId(match, 1);
  const id2 = getParticipantId(match, 2);
  const name1 = id1 ? participants[id1]?.name ?? "Topar 1" : "Garaşylýar";
  const name2 = id2 ? participants[id2]?.name ?? "Topar 2" : "Garaşylýar";

  const [score1, setScore1] = useState(match.score1?.toString() ?? "");
  const [score2, setScore2] = useState(match.score2?.toString() ?? "");
  const [status, setStatus] = useState(match.status ?? "planned");
  const [date, setDate] = useState(match.match_date);
  const [time, setTime] = useState(match.match_time?.slice(0, 5) ?? "15:00");

  const initialVenue = match.venue || venues[0]?.name || "Esasy sport zaly";
  const inVenueList = venues.some((v) => v.name === initialVenue);
  const [venueSelect, setVenueSelect] = useState(inVenueList || venues.length === 0 ? initialVenue : "_custom");
  const [customVenue, setCustomVenue] = useState(!inVenueList && venues.length > 0 ? initialVenue : "");

  const [mvp, setMvp] = useState<MatchMvpValue>({
    mvp_player_id: match.details?.mvp_player_id ?? null,
    mvp_player_name: match.details?.mvp_player_name ?? "",
    mvp_team_id: match.details?.mvp_team_id ?? null,
    mvp_note: match.details?.mvp_note ?? "",
  });

  const [lineups, setLineups] = useState<MatchLineups>({
    team1: Array.isArray(match.details?.lineups?.team1) ? match.details.lineups.team1 : [],
    team2: Array.isArray(match.details?.lineups?.team2) ? match.details.lineups.team2 : [],
  });

  const [playerStats, setPlayerStats] = useState<PlayerMatchStatEntry[]>(() =>
    initPlayerStatsFromDetails(match.details),
  );

  const resolvedVenue = (venueSelect === "_custom" ? customVenue : venueSelect).trim() || "Esasy sport zaly";

  return (
    <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Liga shemasy — Netije, MVP we Oýunçy pozisiýalary</DialogTitle>
        <DialogDescription>
          {name1} vs {name2}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="truncate block">{name1}</Label>
            <Input
              type="number"
              min={0}
              value={score1}
              onChange={(e) => setScore1(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="truncate block">{name2}</Label>
            <Input
              type="number"
              min={0}
              value={score2}
              onChange={(e) => setScore2(e.target.value)}
              placeholder="0"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Ýagdaýy</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="planned">Meýilleşdirilen</SelectItem>
                <SelectItem value="ongoing">Dowam edýär</SelectItem>
                <SelectItem value="completed">Tamamlandy (Ýeňiji geçer)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Meýdança</Label>
            <Select value={venueSelect} onValueChange={setVenueSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Meýdança saýlaň" />
              </SelectTrigger>
              <SelectContent>
                {venues.map((v) => (
                  <SelectItem key={v.id} value={v.name}>
                    {v.name}
                  </SelectItem>
                ))}
                <SelectItem value="_custom">Başga meýdança ýaz...</SelectItem>
              </SelectContent>
            </Select>
            {venueSelect === "_custom" && (
              <Input
                value={customVenue}
                onChange={(e) => setCustomVenue(e.target.value)}
                placeholder="Meýdançanyň adyny ýazyň"
              />
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Sene</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Wagt</Label>
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>

        <MatchMvpPicker
          sport={match.sport}
          team1Id={id1}
          team2Id={id2}
          team1Name={name1}
          team2Name={name2}
          clubPlayers={clubPlayers}
          value={mvp}
          onChange={setMvp}
        />

        <MatchLineupEditor
          sport={match.sport}
          team1Id={id1}
          team2Id={id2}
          team1Name={name1}
          team2Name={name2}
          clubPlayers={clubPlayers}
          value={lineups}
          onChange={setLineups}
        />

        {(id1 || id2) && (
          <MatchPlayerStatsEditor
            sport={match.sport}
            team1Id={id1}
            team2Id={id2}
            team1Name={name1}
            team2Name={name2}
            clubPlayers={clubPlayers}
            value={playerStats}
            onChange={setPlayerStats}
          />
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Goý bolsun
        </Button>
        <Button
          onClick={() => {
            const cleanStats = playerStats
              .filter((s) => s.name.trim())
              .map((s) => ({
                ...s,
                name: s.name.trim(),
                goals: Math.max(0, Number(s.goals) || 0),
                assists: Math.max(0, Number(s.assists) || 0),
                yellow_cards: Math.max(0, Number(s.yellow_cards) || 0),
                red_cards: Math.max(0, Number(s.red_cards) || 0),
              }));
            onSave({
              score1: score1 === "" ? null : Number(score1),
              score2: score2 === "" ? null : Number(score2),
              status,
              date,
              time,
              venue: resolvedVenue,
              details: {
                ...(match.details ?? {}),
                mvp_player_id: mvp.mvp_player_id || null,
                mvp_player_name: mvp.mvp_player_name.trim() || null,
                mvp_team_id: mvp.mvp_team_id || null,
                mvp_team_name:
                  mvp.mvp_team_id === id1 ? name1 : mvp.mvp_team_id === id2 ? name2 : null,
                mvp_note: mvp.mvp_note?.trim() || null,
                lineups: {
                  team1: lineups.team1.filter((s) => s.player_name.trim()),
                  team2: lineups.team2.filter((s) => s.player_name.trim()),
                },
                player_stats: cleanStats,
                scorers: buildScorersFromPlayerStats(cleanStats),
              },
            });
          }}
        >
          Ýatda sakla
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export default BracketPage;
