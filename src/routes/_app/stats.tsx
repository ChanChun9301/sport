import { Fragment, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { useSeasons } from "@/lib/use-seasons";
import {
  DEFAULT_SEASONS,
  SPORT_LABELS,
  formatMatchParticipantsFullList,
  formatMatchParticipantsTitle,
  formatMatchScoreSummary,
  getMatchParticipants,
  teamParticipatesIn,
} from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import {
  applyHistoryWindowToStandings,
  computeInstituteStandings,
  computeMatchMvps,
  computeStandings,
  computeTeamPointsDynamics,
  computeTopScorers,
  type FormResult,
  type MatchLite,
  type TeamMatchHistoryItem,
} from "@/lib/standings";
import { pickBracketSize, type BracketMatch } from "@/lib/bracket";
import {
  buildAnalyticsSummary,
  buildBracketExportSummary,
  exportSeasonReportDocx,
  exportSeasonReportPdf,
  type SeasonReportPayload,
} from "@/lib/export-report";
import { ReportExportDialog } from "@/components/report-export-dialog";
import { SeasonAwardDialog, type IndividualLite } from "@/components/season-award-dialog";
import { TournamentPlayerAnalytics } from "@/components/tournament-player-analytics";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  GitBranch,
  History,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  Legend,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const LINE_PALETTE = [
  "#047857",
  "#0284c7",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#475569",
];

type MatchStatsRow = MatchLite & {
  match_date?: string;
  match_time?: string;
  round_number?: number;
  venue?: string;
};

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

type TeamStatsSortKey =
  | "name"
  | "played"
  | "wins"
  | "draws"
  | "losses"
  | "scoredFor"
  | "scoredAgainst"
  | "diff"
  | "winRate"
  | "points"
  | "rating";
type PlayerStatsSortKey = "name" | "team" | "sport" | "rating";

function FormStrip({ form }: { form: FormResult[] }) {
  if (form.length === 0) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="inline-flex items-center gap-1" aria-label="Soňky oýunlar">
      {form.map((res, idx) => (
        <span
          key={idx}
          title={res === "W" ? "Ýeňiş" : res === "D" ? "Deňlik" : "Ýeňliş"}
          className={
            res === "W"
              ? "size-5 rounded text-[10px] font-mono font-semibold grid place-items-center bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
              : res === "D"
                ? "size-5 rounded text-[10px] font-mono font-semibold grid place-items-center bg-muted text-muted-foreground"
                : "size-5 rounded text-[10px] font-mono font-semibold grid place-items-center bg-rose-500/12 text-rose-700 dark:text-rose-300"
          }
        >
          {res === "W" ? "Ý" : res === "D" ? "D" : "U"}
        </span>
      ))}
    </div>
  );
}

function StatsPage() {
  const { user, role } = useAuth();
  const canManage = role === "admin" || role === "coach";
  const { seasonNames, currentSeason } = useSeasons();

  const [matches, setMatches] = useState<MatchStatsRow[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [clubPlayers, setClubPlayers] = useState<any[]>([]);
  const [individuals, setIndividuals] = useState<Record<string, string>>({});
  const [individualList, setIndividualList] = useState<IndividualLite[]>([]);
  const [seasonAwards, setSeasonAwards] = useState<SeasonAwardRow[]>([]);
  const [seasonStatuses, setSeasonStatuses] = useState<Record<string, "active" | "completed">>({});
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<string>("overall");
  const [activeSport, setActiveSport] = useState<SportKind>("voleybol");
  const [standingsSportScope, setStandingsSportScope] = useState<string>("all");
  const [standingsIncludeHoliday, setStandingsIncludeHoliday] = useState<boolean>(false);
  const [standingsSearch, setStandingsSearch] = useState<string>("");
  const [historyWindow, setHistoryWindow] = useState<"all" | "3" | "5" | "10">("all");
  const [recentResultFilter, setRecentResultFilter] = useState<
    "all" | "last_win" | "last_draw" | "last_loss" | "unbeaten" | "played"
  >("all");
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [dynamicsTeamFilter, setDynamicsTeamFilter] = useState<string>("top6");
  const [teamTableSort, setTeamTableSort] = useState<SortState<TeamStatsSortKey>>({
    key: "rating",
    dir: "desc",
  });
  const [playerTableSort, setPlayerTableSort] = useState<SortState<PlayerStatsSortKey>>({
    key: "rating",
    dir: "desc",
  });
  const [chartMetric, setChartMetric] = useState<"rating" | "points">("rating");
  const [awardDialogOpen, setAwardDialogOpen] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "docx" | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [m, t, cp, ind, aw, st] = await Promise.all([
      db
        .from("matches")
        .select(
          "id,sport,season,status,round_number,match_date,match_time,venue,team1_id,team2_id,player1_id,player2_id,score1,score2,details",
        ),
      db.from("teams").select("id,name,sport,sports,logo_url,rating"),
      db
        .from("team_players")
        .select("id,team_id,full_name,sport,position,jersey_number,rating")
        .order("rating", { ascending: false }),
      db.from("individual_registrations").select("id,full_name,sport").order("full_name"),
      db.from("season_awards").select("*").order("created_at", { ascending: false }),
      db.from("app_settings").select("season_statuses").limit(1).maybeSingle(),
    ]);
    if (m.data) setMatches(m.data as any);
    if (t.data) setTeams(t.data);
    if (cp.data) setClubPlayers(cp.data);
    if (ind.data) {
      setIndividualList(ind.data as IndividualLite[]);
      setIndividuals(Object.fromEntries(ind.data.map((x: any) => [x.id, x.full_name])));
    }
    if (aw.data) setSeasonAwards(aw.data as SeasonAwardRow[]);
    setSeasonStatuses((st.data as any)?.season_statuses ?? {});
    setLoading(false);
  };

  useEffect(() => {
    load();
    const off = db.subscribe(
      ["matches", "teams", "team_players", "individual_registrations", "season_awards", "app_settings", "seasons"],
      () => load(),
    );
    return off;
  }, []);

  const seasons = useMemo(() => {
    const set = new Set<string>(seasonNames);
    matches.forEach((m) => m.season && set.add(m.season));
    seasonAwards.forEach((a) => a.season && set.add(a.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [seasonNames, matches, seasonAwards]);

  const seasonMatches = useMemo(
    () =>
      seasonFilter === "all"
        ? matches
        : matches.filter((m) => (m.season ?? currentSeason ?? DEFAULT_SEASONS[0]) === seasonFilter),
    [matches, seasonFilter, currentSeason],
  );

  const teamMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);
  const baseRatings = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.id, t.rating ?? 1000])),
    [teams],
  );
  const instituteStandings = useMemo(
    () =>
      computeInstituteStandings(teams, seasonMatches, {
        sport: standingsSportScope,
        includeHoliday: standingsSportScope === "holiday" ? true : standingsIncludeHoliday,
      }),
    [teams, seasonMatches, standingsSportScope, standingsIncludeHoliday],
  );

  const pointsDynamics = useMemo(
    () =>
      computeTeamPointsDynamics(teams, seasonMatches, {
        sport: standingsSportScope,
        includeHoliday: standingsSportScope === "holiday" ? true : standingsIncludeHoliday,
        maxTeams: 6,
        selectedTeamIds: dynamicsTeamFilter !== "top6" ? [dynamicsTeamFilter] : undefined,
      }),
    [teams, seasonMatches, standingsSportScope, standingsIncludeHoliday, dynamicsTeamFilter],
  );

  const windowCount = historyWindow === "all" ? null : Number(historyWindow);

  const windowedStandings = useMemo(
    () => applyHistoryWindowToStandings(instituteStandings, pointsDynamics.historyByTeam, windowCount),
    [instituteStandings, pointsDynamics.historyByTeam, windowCount],
  );

  const rankedTeams = useMemo(() => {
    const q = standingsSearch.trim().toLowerCase();
    const filteredList = windowedStandings.filter((r) => {
      if (q && !r.name.toLowerCase().includes(q)) return false;
      const teamHistory = pointsDynamics.historyByTeam[r.id] ?? [];
      const scopedHistory = windowCount ? teamHistory.slice(-windowCount) : teamHistory;
      const lastMatch = scopedHistory[scopedHistory.length - 1];
      if (recentResultFilter === "played" && scopedHistory.length === 0) return false;
      if (recentResultFilter === "last_win" && lastMatch?.outcome !== "W") return false;
      if (recentResultFilter === "last_draw" && lastMatch?.outcome !== "D") return false;
      if (recentResultFilter === "last_loss" && lastMatch?.outcome !== "L") return false;
      if (
        recentResultFilter === "unbeaten" &&
        (scopedHistory.length === 0 || scopedHistory.some((h) => h.outcome === "L"))
      ) {
        return false;
      }
      return true;
    });
    return sortRows(filteredList, teamTableSort, (t, key) => {
      switch (key) {
        case "name":
          return t.name;
        case "played":
          return t.played;
        case "wins":
          return t.wins;
        case "draws":
          return t.draws;
        case "losses":
          return t.losses;
        case "scoredFor":
          return t.scoredFor;
        case "scoredAgainst":
          return t.scoredAgainst;
        case "diff":
          return t.diff;
        case "winRate":
          return t.winRate;
        case "points":
          return t.points;
        case "rating":
          return t.rating;
      }
    });
  }, [
    windowedStandings,
    standingsSearch,
    recentResultFilter,
    pointsDynamics.historyByTeam,
    windowCount,
    teamTableSort,
  ]);

  const sortedPlayers = useMemo(() => {
    return sortRows(clubPlayers, playerTableSort, (p, key) => {
      switch (key) {
        case "name":
          return p.full_name;
        case "team":
          return teamMap[p.team_id] ?? "";
        case "sport":
          return `${p.position ?? ""} ${SPORT_LABELS[p.sport] ?? ""}`;
        case "rating":
          return p.rating ?? 1000;
      }
    });
  }, [clubPlayers, playerTableSort, teamMap]);

  const totalCompleted = useMemo(
    () => seasonMatches.filter((m) => m.status === "completed").length,
    [seasonMatches],
  );

  const topRatedTeam = useMemo(() => {
    if (instituteStandings.length === 0) return null;
    return [...instituteStandings].sort((a, b) => b.rating - a.rating)[0];
  }, [instituteStandings]);

  const filteredAwards = useMemo(
    () =>
      seasonFilter === "all"
        ? seasonAwards
        : seasonAwards.filter((a) => a.season === seasonFilter),
    [seasonAwards, seasonFilter],
  );

  const matchMvpLeaders = useMemo(
    () => computeMatchMvps(seasonMatches, (id) => teamMap[id] ?? individuals[id] ?? "—"),
    [seasonMatches, teamMap, individuals],
  );

  const isSelectedSeasonCompleted =
    seasonFilter !== "all" &&
    (seasonStatuses[seasonFilter] === "completed" ||
      (seasonStatuses[seasonFilter] !== "active" &&
        seasonMatches.length > 0 &&
        seasonMatches.every((m) => m.status === "completed" || m.status === "cancelled")));

  const chartStandings = useMemo(() => {
    return [...instituteStandings]
      .sort((a, b) => (chartMetric === "rating" ? b.rating - a.rating : b.points - a.points))
      .slice(0, 10)
      .map((t) => ({
        name: t.name.length > 14 ? `${t.name.slice(0, 13)}…` : t.name,
        fullName: t.name,
        rating: t.rating,
        points: t.points,
        played: t.played,
        wins: t.wins,
      }));
  }, [instituteStandings, chartMetric]);

  async function deleteSeasonAward(id: string) {
    const { error } = await db.from("season_awards").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Baýrak pozuldy");
    void load();
  }

  function buildExportPayload(): SeasonReportPayload {
    const lookup = (id: string) => teamMap[id] ?? individuals[id] ?? "—";
    const sportStandings = computeStandings(
      activeSport,
      seasonMatches.filter(
        (m) =>
          m.details?.stage !== "bracket" &&
          !(m.details?.stage === "holiday" && m.details?.exclude_from_league !== false),
      ),
      lookup,
      baseRatings,
    );
    const sportMatches = seasonMatches.filter((m) => m.sport === activeSport);
    const sportBracket = buildBracketExportSummary(
      sportMatches.filter((m) => m.details?.stage === "bracket") as unknown as BracketMatch[],
      lookup,
    );
    const topScorers = computeTopScorers(seasonMatches, (id) => teamMap[id] ?? "—");
    const analytics = buildAnalyticsSummary(sportStandings, sportMatches);

    return {
      title: `"Sport" ulgamy — Umumy Statistika we Netijeler`,
      subtitle: `${SPORT_LABELS[activeSport]} · Turnir, Pleý-off we Bombardir hasabaty`,
      season: seasonFilter === "all" ? "Ähli möwsümler" : seasonFilter,
      sportLabel: SPORT_LABELS[activeSport],
      seasonCompleted: isSelectedSeasonCompleted,
      standings: sportStandings,
      topScorers,
      bracket: sportBracket,
      analytics,
      awards: filteredAwards.filter((a) => a.sport === activeSport || a.sport === "general"),
      matchMvps: matchMvpLeaders.filter((m) => m.sport === activeSport),
      matches: sportMatches.map((m) => {
        const parts = getMatchParticipants(m);
        const isMulti = parts.length > 2;
        return {
          match_date: m.match_date ?? "",
          match_time: m.match_time,
          sport: m.sport,
          custom_sport_name: m.details?.custom_sport_name ?? null,
          round_number: m.round_number,
          team1_name: isMulti
            ? formatMatchParticipantsTitle(m, teamMap, individuals)
            : m.team1_id
              ? lookup(m.team1_id)
              : m.details?.custom_team1_name ?? "Topar 1",
          team2_name: isMulti
            ? "—"
            : m.team2_id
              ? lookup(m.team2_id)
              : m.details?.custom_team2_name ?? "Topar 2",
          score1: m.score1,
          score2: m.score2,
          score_summary: isMulti ? formatMatchScoreSummary(m) : null,
          participants_summary:
            parts.length > 0 ? formatMatchParticipantsFullList(m, teamMap, individuals) : null,
          status: m.status,
          venue: m.venue,
          mvp_name: m.details?.mvp_player_name ?? null,
          lineup1: Array.isArray(m.details?.lineups?.team1)
            ? m.details.lineups.team1.map((s: any) => `${s.player_name}${s.position ? ` (${s.position})` : ""}`)
            : [],
          lineup2: Array.isArray(m.details?.lineups?.team2)
            ? m.details.lineups.team2.map((s: any) => `${s.player_name}${s.position ? ` (${s.position})` : ""}`)
            : [],
        };
      }),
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

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-10 py-8 space-y-7">
      {/* Minimal Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight">
            Umumy statistika we reýting
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Sport bäsleşikleri boýunça umumy tablisa, topar reýtingleri, oýunçy görkezijileri we hasabat eksporty.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={seasonFilter} onValueChange={setSeasonFilter}>
            <SelectTrigger className="w-40 h-9 text-xs bg-card">
              <SelectValue placeholder="Möwsüm" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ähli möwsümler</SelectItem>
              {seasons.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 h-9 text-xs"
            disabled={exporting !== null}
            onClick={() => void handleExport("pdf")}
          >
            <Download className="size-3.5 text-primary" />
            {exporting === "pdf" ? "PDF..." : "PDF"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 h-9 text-xs"
            disabled={exporting !== null}
            onClick={() => void handleExport("docx")}
          >
            <FileText className="size-3.5 text-primary" />
            {exporting === "docx" ? "DOCX..." : "DOCX"}
          </Button>
          <ReportExportDialog buildPayload={buildExportPayload} buttonLabel="Hasabat eksporty" />
        </div>
      </div>

      {/* Unified Calm 4-Column Metric Strip */}
      <div className="rounded-xl border border-border/75 bg-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
        <SummaryCell label="Geçirilen oýunlar" value={loading ? "—" : totalCompleted} />
        <SummaryCell label="Gatnaşýan komandalar" value={loading ? "—" : teams.length} />
        <SummaryCell label="Hasaba alnan oýunçylar" value={loading ? "—" : clubPlayers.length} />
        <SummaryCell
          label="Öňdebaryjy reýting"
          value={loading || !topRatedTeam ? "—" : topRatedTeam.rating}
          hint={topRatedTeam ? topRatedTeam.name : "Maglumat ýok"}
          accent
        />
      </div>

      {/* Primary Workspace Tabs */}
      <Tabs value={activeWorkspaceTab} onValueChange={setActiveWorkspaceTab} className="space-y-6">
        <TabsList className="bg-muted/60 p-1 rounded-xl w-full sm:w-fit h-auto flex-wrap justify-start">
          <TabsTrigger value="overall" className="rounded-lg text-xs sm:text-sm px-3.5 py-1.5">
            Umumy reýting we tablisa
          </TabsTrigger>
          <TabsTrigger value="players" className="rounded-lg text-xs sm:text-sm px-3.5 py-1.5">
            Oýunçylar we Bombardirler
          </TabsTrigger>
          <TabsTrigger value="sports" className="rounded-lg text-xs sm:text-sm px-3.5 py-1.5">
            Sport ugurlary
          </TabsTrigger>
          <TabsTrigger value="awards" className="rounded-lg text-xs sm:text-sm px-3.5 py-1.5">
            Baýraklar we MVP
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Overall Sports Competition Statistics & Rating Table */}
        <TabsContent value="overall" className="space-y-6 mt-0">
          <Card>
            <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border/50">
              <div>
                <CardTitle className="text-base font-semibold">
                  Sport bäsleşikleri boýunça umumy statistika we reýting tablisasy
                </CardTitle>
                <CardDescription className="mt-1 text-xs">
                  Ähli komandalaryň oýun sany, ýeňiş/deňlik/ýeňlişleri, tapawudy, soňky 5 oýun formasy, utugy we umumy reýtingi.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-40 sm:w-44">
                  <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={standingsSearch}
                    onChange={(e) => setStandingsSearch(e.target.value)}
                    placeholder="Komanda gözle..."
                    className="pl-8 h-8 text-xs bg-background"
                  />
                </div>
                <Select value={standingsSportScope} onValueChange={setStandingsSportScope}>
                  <SelectTrigger className="w-40 sm:w-44 h-8 text-xs bg-background">
                    <SelectValue placeholder="Sport ugry" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Ähli sportlar (Umumy)</SelectItem>
                    {Object.entries(SPORT_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                    <SelectItem value="holiday">Baýramçylyk ýaryşlary</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={historyWindow}
                  onValueChange={(v) => setHistoryWindow(v as "all" | "3" | "5" | "10")}
                >
                  <SelectTrigger className="w-36 h-8 text-xs bg-background">
                    <SelectValue placeholder="Duşuşyk taryhy" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Ähli taryh</SelectItem>
                    <SelectItem value="3">Soňky 3 oýun</SelectItem>
                    <SelectItem value="5">Soňky 5 oýun</SelectItem>
                    <SelectItem value="10">Soňky 10 oýun</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={recentResultFilter}
                  onValueChange={(v) =>
                    setRecentResultFilter(
                      v as "all" | "last_win" | "last_draw" | "last_loss" | "unbeaten" | "played",
                    )
                  }
                >
                  <SelectTrigger className="w-44 h-8 text-xs bg-background">
                    <SelectValue placeholder="Soňky netije filtri" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Ähli netijeler</SelectItem>
                    <SelectItem value="last_win">Soňky oýunda ýeňen</SelectItem>
                    <SelectItem value="last_draw">Soňky oýny deňlik</SelectItem>
                    <SelectItem value="last_loss">Soňky oýunda ýeňlen</SelectItem>
                    <SelectItem value="unbeaten">Ýeňilmedik seriýa</SelectItem>
                    <SelectItem value="played">Diňe oýun geçirenler</SelectItem>
                  </SelectContent>
                </Select>
                {standingsSportScope !== "holiday" && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none px-1">
                    <Checkbox
                      checked={standingsIncludeHoliday}
                      onCheckedChange={(v) => setStandingsIncludeHoliday(Boolean(v))}
                    />
                    <span>Baýramçylyklary goş</span>
                  </label>
                )}
                {(standingsSearch ||
                  standingsSportScope !== "all" ||
                  historyWindow !== "all" ||
                  recentResultFilter !== "all") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                    onClick={() => {
                      setStandingsSearch("");
                      setStandingsSportScope("all");
                      setHistoryWindow("all");
                      setRecentResultFilter("all");
                    }}
                  >
                    <X className="size-3.5" /> Arassala
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="p-8 text-sm text-muted-foreground text-center">Ýüklenýär…</div>
              ) : rankedTeams.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Saýlanan süzgüç şertleri boýunça komanda tapylmady.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setStandingsSearch("");
                      setRecentResultFilter("all");
                      setHistoryWindow("all");
                    }}
                  >
                    Süzgüji arassala
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-border/60">
                      <TableHead className="w-11 pl-5">#</TableHead>
                      <SortableHead
                        label="Komanda"
                        sortKey="name"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k))}
                      />
                      <SortableHead
                        label="O"
                        sortKey="played"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="Ý"
                        sortKey="wins"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="D"
                        sortKey="draws"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="Ý-ş"
                        sortKey="losses"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="GF"
                        sortKey="scoredFor"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="GA"
                        sortKey="scoredAgainst"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="Tap"
                        sortKey="diff"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="Ý%"
                        sortKey="winRate"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <TableHead className="text-center">Forma</TableHead>
                      <TableHead>Soňky oýun</TableHead>
                      <SortableHead
                        label="Utuk"
                        sortKey="points"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="center"
                      />
                      <SortableHead
                        label="Reýting"
                        sortKey="rating"
                        sort={teamTableSort}
                        onSort={(k) => setTeamTableSort((p) => toggleSort(p, k, "desc"))}
                        align="right"
                      />
                      <TableHead className="text-right pr-5">Taryh</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rankedTeams.map((t, i) => {
                      const fullHistory = pointsDynamics.historyByTeam[t.id] ?? [];
                      const visibleHistory = (
                        windowCount ? fullHistory.slice(-windowCount) : fullHistory
                      )
                        .slice()
                        .reverse();
                      const latestMatch = visibleHistory[0] ?? null;
                      const isExpanded = expandedTeamId === t.id;

                      return (
                        <Fragment key={t.id}>
                          <TableRow className="hover:bg-muted/35 border-border/50">
                            <TableCell className="pl-5 py-3 font-mono text-xs tabular-nums">
                              <span
                                className={
                                  i === 0
                                    ? "font-bold text-primary"
                                    : "font-medium text-muted-foreground"
                                }
                              >
                                {i + 1}
                              </span>
                            </TableCell>
                            <TableCell className="py-3">
                              <Link
                                to={`/teams/${t.id}`}
                                className="flex items-center gap-2.5 font-medium hover:text-primary transition-colors"
                              >
                                {t.logoUrl ? (
                                  <img
                                    src={t.logoUrl}
                                    alt={t.name}
                                    className="size-6 rounded-md object-contain border border-border/60 bg-background p-0.5 shrink-0"
                                  />
                                ) : (
                                  <div className="size-6 rounded-md bg-primary/10 text-primary grid place-items-center text-[10px] font-semibold shrink-0">
                                    {t.name.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="truncate leading-tight">{t.name}</div>
                                  {t.sportsCount > 0 && (
                                    <div className="text-[11px] text-muted-foreground font-normal">
                                      {t.sportsCount} sport ugry
                                    </div>
                                  )}
                                </div>
                              </Link>
                            </TableCell>
                            <TableCell className="py-3 text-center tabular-nums text-muted-foreground">
                              {t.played}
                            </TableCell>
                            <TableCell className="py-3 text-center tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                              {t.wins}
                            </TableCell>
                            <TableCell className="py-3 text-center tabular-nums text-muted-foreground">
                              {t.draws}
                            </TableCell>
                            <TableCell className="py-3 text-center tabular-nums text-rose-700 dark:text-rose-400">
                              {t.losses}
                            </TableCell>
                            <TableCell className="py-3 text-center tabular-nums">{t.scoredFor}</TableCell>
                            <TableCell className="py-3 text-center tabular-nums text-muted-foreground">
                              {t.scoredAgainst}
                            </TableCell>
                            <TableCell
                              className={`py-3 text-center font-mono text-xs tabular-nums ${
                                t.diff > 0
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : t.diff < 0
                                    ? "text-rose-700 dark:text-rose-400"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {t.diff > 0 ? `+${t.diff}` : t.diff}
                            </TableCell>
                            <TableCell className="py-3 text-center font-mono text-xs tabular-nums text-muted-foreground">
                              {t.winRate}%
                            </TableCell>
                            <TableCell className="py-3 text-center">
                              <FormStrip form={t.form} />
                            </TableCell>
                            <TableCell className="py-3 max-w-[170px]">
                              {latestMatch ? (
                                <div className="min-w-0">
                                  <div className="text-xs font-medium truncate tabular-nums">
                                    <span
                                      className={
                                        latestMatch.outcome === "W"
                                          ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                                          : latestMatch.outcome === "L"
                                            ? "text-rose-700 dark:text-rose-400 font-semibold"
                                            : "text-muted-foreground font-semibold"
                                      }
                                    >
                                      {latestMatch.scoreLabel}
                                    </span>{" "}
                                    <span className="text-muted-foreground">·</span>{" "}
                                    <span>{latestMatch.opponentLabel}</span>
                                  </div>
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    {latestMatch.date} · {latestMatch.sportLabel}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="py-3 text-center font-semibold text-primary tabular-nums">
                              {t.points}
                            </TableCell>
                            <TableCell className="py-3 text-right font-mono tabular-nums">
                              <span className="font-semibold">{t.rating}</span>
                              {t.ratingDelta !== 0 && (
                                <span
                                  className={`ml-1.5 text-[11px] ${
                                    t.ratingDelta > 0
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-rose-700 dark:text-rose-400"
                                  }`}
                                >
                                  {t.ratingDelta > 0 ? `+${t.ratingDelta}` : t.ratingDelta}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="py-3 pr-5 text-right">
                              <Button
                                type="button"
                                variant={isExpanded ? "secondary" : "ghost"}
                                size="sm"
                                className="h-7 px-2 text-xs gap-1 font-normal"
                                disabled={visibleHistory.length === 0}
                                onClick={() =>
                                  setExpandedTeamId((prev) => (prev === t.id ? null : t.id))
                                }
                              >
                                <History className="size-3.5 text-muted-foreground" />
                                <span className="tabular-nums">{visibleHistory.length}</span>
                                {isExpanded ? (
                                  <ChevronUp className="size-3.5" />
                                ) : (
                                  <ChevronDown className="size-3.5" />
                                )}
                              </Button>
                            </TableCell>
                          </TableRow>

                          {isExpanded && (
                            <TableRow className="bg-muted/20 hover:bg-muted/20 border-border/60">
                              <TableCell colSpan={15} className="p-0">
                                <TeamMatchHistoryPanel
                                  teamName={t.name}
                                  teamId={t.id}
                                  history={visibleHistory}
                                  windowLabel={
                                    windowCount ? `Soňky ${windowCount} oýun` : "Ähli duşuşyklar"
                                  }
                                  onClose={() => setExpandedTeamId(null)}
                                />
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Points Progression Dynamics Chart (Recharts LineChart) */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border/50">
              <div>
                <CardTitle className="text-base font-semibold">
                  Toparlaryň utuk alnyş dinamikasy
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Saýlanan möwsüm we sport ugry boýunça toparlaryň duşuşyklarda jemlän utuklarynyň ösüşi.
                </CardDescription>
              </div>
              <Select value={dynamicsTeamFilter} onValueChange={setDynamicsTeamFilter}>
                <SelectTrigger className="w-52 h-8 text-xs bg-background">
                  <SelectValue placeholder="Komanda saýla" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="top6">Öňdebaryjy 6 komanda</SelectItem>
                  {teams
                    .filter((t) => (pointsDynamics.historyByTeam[t.id]?.length ?? 0) > 0)
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="pt-4">
              {pointsDynamics.timeline.length === 0 || pointsDynamics.trackedTeams.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  Saýlanan şertler boýunça utuk dinamikasyny gurmak üçin tamamlanan oýunlar ýok.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={pointsDynamics.timeline}
                      margin={{ top: 10, right: 16, left: 0, bottom: 12 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        className="stroke-border/60"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="step"
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-muted-foreground"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-muted-foreground"
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload;
                          const sorted = [...payload].sort(
                            (a, b) => Number(b.value ?? 0) - Number(a.value ?? 0),
                          );
                          return (
                            <div className="rounded-lg border border-border/80 bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-sm space-y-1.5 min-w-44">
                              <div className="font-semibold border-b border-border/50 pb-1">
                                {row?.date ?? ""}
                              </div>
                              {sorted.map((entry) => (
                                <div
                                  key={String(entry.dataKey)}
                                  className="flex items-center justify-between gap-4 tabular-nums"
                                >
                                  <span className="flex items-center gap-1.5 truncate">
                                    <span
                                      className="size-2 rounded-full shrink-0"
                                      style={{ backgroundColor: entry.color }}
                                    />
                                    <span className="truncate">{entry.name}</span>
                                  </span>
                                  <span className="font-mono font-semibold">{entry.value} u</span>
                                </div>
                              ))}
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                      {pointsDynamics.trackedTeams.map((team, idx) => (
                        <Line
                          key={team.id}
                          type="monotone"
                          dataKey={team.id}
                          name={team.name}
                          stroke={LINE_PALETTE[idx % LINE_PALETTE.length]}
                          strokeWidth={2.25}
                          dot={{ r: 3 }}
                          activeDot={{ r: 5 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Clean Comparison Chart */}
          {chartStandings.length > 0 && (
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Top komandalaryň reýting we utuk deňeşdirmesi
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Iň ýokary 10 komandanyň umumy görkezijisi.
                  </CardDescription>
                </div>
                <div className="inline-flex rounded-lg border border-border/75 bg-muted/40 p-0.5 self-start sm:self-auto">
                  <Button
                    type="button"
                    size="sm"
                    variant={chartMetric === "rating" ? "default" : "ghost"}
                    className="h-7 px-3 text-xs"
                    onClick={() => setChartMetric("rating")}
                  >
                    Reýting
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={chartMetric === "points" ? "default" : "ghost"}
                    className="h-7 px-3 text-xs"
                    onClick={() => setChartMetric("points")}
                  >
                    Utuklar
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartStandings}
                      margin={{ top: 10, right: 12, left: 0, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" vertical={false} />
                      <XAxis
                        dataKey="name"
                        interval={0}
                        angle={-14}
                        textAnchor="end"
                        height={48}
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-muted-foreground"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-muted-foreground"
                      />
                      <Tooltip
                        cursor={{ fill: "var(--color-muted)", opacity: 0.35 }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const item = payload[0]?.payload;
                          if (!item) return null;
                          return (
                            <div className="rounded-lg border border-border/80 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm space-y-1">
                              <div className="font-semibold">{item.fullName}</div>
                              <div className="flex items-center justify-between gap-4 tabular-nums">
                                <span className="text-muted-foreground">Reýting:</span>
                                <span className="font-mono font-semibold">{item.rating}</span>
                              </div>
                              <div className="flex items-center justify-between gap-4 tabular-nums">
                                <span className="text-muted-foreground">Utuk / Oýun:</span>
                                <span className="font-mono font-semibold text-primary">
                                  {item.points} / {item.played}
                                </span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey={chartMetric}
                        fill="var(--color-primary)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tab 2: Players Analytics & Top Rated Players */}
        <TabsContent value="players" className="space-y-6 mt-0">
          <TournamentPlayerAnalytics
            matches={seasonMatches}
            teams={teams}
            clubPlayers={clubPlayers}
            loading={loading}
          />

          <Card>
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-base font-semibold">Iň ýokary reýtingli oýunçylar</CardTitle>
              <CardDescription className="text-xs">
                Komanda oýunçylarynyň şahsy reýting sanawy (Top 15).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {sortedPlayers.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Oýunçy maglumaty ýok.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-border/60">
                      <TableHead className="w-11 pl-5">#</TableHead>
                      <SortableHead
                        label="Oýunçy"
                        sortKey="name"
                        sort={playerTableSort}
                        onSort={(k) => setPlayerTableSort((p) => toggleSort(p, k))}
                      />
                      <SortableHead
                        label="Komanda"
                        sortKey="team"
                        sort={playerTableSort}
                        onSort={(k) => setPlayerTableSort((p) => toggleSort(p, k))}
                      />
                      <SortableHead
                        label="Pozisiýa / Sport"
                        sortKey="sport"
                        sort={playerTableSort}
                        onSort={(k) => setPlayerTableSort((p) => toggleSort(p, k))}
                      />
                      <SortableHead
                        label="Reýting"
                        sortKey="rating"
                        sort={playerTableSort}
                        onSort={(k) => setPlayerTableSort((p) => toggleSort(p, k, "desc"))}
                        align="right"
                      />
                      <TableHead className="w-4 pr-3" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedPlayers.slice(0, 15).map((p, i) => (
                      <TableRow key={p.id} className="hover:bg-muted/35 border-border/50">
                        <TableCell className="pl-5 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                          {i + 1}
                        </TableCell>
                        <TableCell className="py-2.5">
                          <Link
                            to={`/players/${p.id}`}
                            className="font-medium hover:text-primary transition-colors"
                          >
                            {p.full_name}
                          </Link>
                        </TableCell>
                        <TableCell className="py-2.5 text-sm text-muted-foreground">
                          {teamMap[p.team_id] ?? "—"}
                        </TableCell>
                        <TableCell className="py-2.5 text-xs text-muted-foreground">
                          {p.position ? `${p.position} · ` : ""}
                          {SPORT_LABELS[p.sport] ?? "—"}
                        </TableCell>
                        <TableCell className="py-2.5 text-right font-mono font-semibold text-primary tabular-nums">
                          {p.rating ?? 1000}
                        </TableCell>
                        <TableCell className="w-4 pr-3" />
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Per-Sport League Standings */}
        <TabsContent value="sports" className="space-y-6 mt-0">
          <Tabs value={activeSport} onValueChange={(v) => setActiveSport(v as SportKind)}>
            <TabsList className="grid grid-cols-2 sm:grid-cols-5 w-full h-auto bg-muted/60 p-1 rounded-xl">
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <TabsTrigger key={k} value={k} className="rounded-lg text-xs sm:text-sm py-1.5">
                  {v}
                </TabsTrigger>
              ))}
            </TabsList>

            {Object.keys(SPORT_LABELS).map((sport) => {
              const sKind = sport as SportKind;
              const count = teams.filter((t) => teamParticipatesIn(t, sKind)).length;
              return (
                <TabsContent key={sport} value={sport} className="space-y-6 mt-5">
                  <SportSection
                    sport={sKind}
                    participantCount={count}
                    matches={seasonMatches}
                    teams={teamMap}
                    individuals={individuals}
                    baseRatings={baseRatings}
                    loading={loading}
                  />
                </TabsContent>
              );
            })}
          </Tabs>
        </TabsContent>

        {/* Tab 4: Season Awards & Match MVPs (single flat surface, no nested cards) */}
        <TabsContent value="awards" className="space-y-6 mt-0">
          <Card className={isSelectedSeasonCompleted ? "border-primary/40" : ""}>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-4">
              <div>
                <CardTitle className="text-base font-semibold">
                  {isSelectedSeasonCompleted
                    ? `${seasonFilter} möwsüminiň jemleýji baýraklary`
                    : "Möwsümiň we oýunlaryň iň gowy oýunçylary"}
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  {isSelectedSeasonCompleted
                    ? "Möwsüm tamamlandy — resmi baýrak alanlar we MVP liderleri."
                    : "Her oýundan we möwsümden soň saýlanan iň gowy oýunçylar."}
                </CardDescription>
              </div>
              {canManage && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={() => setAwardDialogOpen(true)}>
                    <Plus className="size-3.5" /> Möwsümiň iň gowy oýunçysyny saýla
                  </Button>
                  <Button asChild size="sm" variant="outline" className="gap-1.5 h-8 text-xs">
                    <Link to={`/bracket?sport=${activeSport}`}>
                      <GitBranch className="size-3.5 text-primary" /> Liga shemasy
                    </Link>
                  </Button>
                </div>
              )}
            </CardHeader>

            <CardContent className="p-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-border/60">
              <div className="p-6 space-y-3">
                <div className="text-sm font-semibold">Möwsüm baýraklary</div>
                {filteredAwards.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">Saýlanan möwsüm boýunça baýrak ýok.</p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {filteredAwards.slice(0, 10).map((a) => (
                      <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <div className="text-xs text-primary font-medium">
                            {a.award_title} · {a.season}
                          </div>
                          <div className="font-medium truncate mt-0.5">
                            {a.player_name}
                            {a.team_name ? ` (${a.team_name})` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs text-muted-foreground">
                            {SPORT_LABELS[a.sport] ?? "Umumy"}
                          </span>
                          {canManage && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              onClick={() => void deleteSeasonAward(a.id)}
                              aria-label="Baýragy poz"
                            >
                              <Trash2 className="size-3.5 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-6 space-y-3">
                <div className="text-sm font-semibold">Oýunlaryň MVP liderleri</div>
                {matchMvpLeaders.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">Entäk oýun MVP-si bellenilmedi.</p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {matchMvpLeaders.slice(0, 10).map((m, i) => (
                      <div key={`${m.name}-${i}`} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0 truncate">
                          <span className="font-mono text-xs text-muted-foreground mr-2">#{i + 1}</span>
                          <span className="font-medium">{m.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            · {m.teamName} · {SPORT_LABELS[m.sport] ?? m.sport}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-primary shrink-0 tabular-nums">
                          {m.mvpCount}× MVP
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={awardDialogOpen} onOpenChange={setAwardDialogOpen}>
        {awardDialogOpen && (
          <SeasonAwardDialog
            defaultSeason={seasonFilter === "all" ? currentSeason : seasonFilter}
            defaultSport={activeSport}
            seasons={seasons}
            teams={teams.map((t) => ({ id: t.id, name: t.name }))}
            clubPlayers={clubPlayers}
            individuals={individualList}
            userId={user?.id ?? null}
            onClose={() => setAwardDialogOpen(false)}
            onSaved={() => {
              setAwardDialogOpen(false);
              void load();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function SummaryCell({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="px-5 py-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${
          accent ? "text-primary" : ""
        }`}
      >
        {value}
      </div>
      {hint && <div className="text-xs text-muted-foreground mt-0.5 truncate">{hint}</div>}
    </div>
  );
}

type SportStandingsSortKey =
  | "name"
  | "played"
  | "wins"
  | "draws"
  | "losses"
  | "scoredFor"
  | "scoredAgainst"
  | "diff"
  | "winRate"
  | "points"
  | "rating";
type ScorerSortKey = "name" | "team" | "goals";

function SportSection({
  sport,
  participantCount,
  matches,
  teams,
  individuals,
  baseRatings,
  loading,
}: {
  sport: SportKind;
  participantCount: number;
  matches: MatchLite[];
  teams: Record<string, string>;
  individuals: Record<string, string>;
  baseRatings: Record<string, number>;
  loading: boolean;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState<SportStandingsSortKey>>({ key: "points", dir: "desc" });
  const [scorerSort, setScorerSort] = useState<SortState<ScorerSortKey>>({ key: "goals", dir: "desc" });

  const lookup = (id: string) => teams[id] ?? individuals[id] ?? "—";
  const leagueMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.details?.stage !== "bracket" &&
          !(m.details?.stage === "holiday" && m.details?.exclude_from_league !== false),
      ),
    [matches],
  );
  const hasBracket = matches.some((m) => m.sport === sport && m.details?.stage === "bracket");
  const standings = useMemo(
    () => computeStandings(sport, leagueMatches, lookup, baseRatings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sport, leagueMatches, teams, individuals, baseRatings],
  );
  const visibleStandings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? standings.filter((r) => r.name.toLowerCase().includes(q)) : standings;
    return sortRows(list, sort, (r, key) => {
      switch (key) {
        case "name":
          return r.name;
        case "played":
          return r.played;
        case "wins":
          return r.wins;
        case "draws":
          return r.draws;
        case "losses":
          return r.losses;
        case "scoredFor":
          return sport === "voleybol" ? (r.setsFor ?? 0) : (r.goalsFor ?? 0);
        case "scoredAgainst":
          return sport === "voleybol" ? (r.setsAgainst ?? 0) : (r.goalsAgainst ?? 0);
        case "diff":
          return r.diff;
        case "winRate":
          return r.winRate;
        case "points":
          return r.points;
        case "rating":
          return r.rating;
      }
    });
  }, [standings, query, sort, sport]);

  const scorers = useMemo(
    () =>
      sortRows(
        computeTopScorers(matches, (id) => teams[id] ?? "—"),
        scorerSort,
        (s, key) => (key === "name" ? s.name : key === "team" ? s.team : s.goals),
      ),
    [matches, teams, scorerSort],
  );

  if (loading) return <div className="text-sm text-muted-foreground">Ýüklenýär…</div>;

  const recSize = pickBracketSize(participantCount);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border/75 bg-card px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-sm">
          <span className="font-semibold">{SPORT_LABELS[sport]}</span>
          <span className="text-muted-foreground ml-2">
            {hasBracket
              ? `Liga shemasy işjeň · ${participantCount} komanda`
              : `Aýlawly liga tablisasy · ${participantCount} komanda · maslahat: ${recSize} topar`}
          </span>
        </div>
        <Button asChild size="sm" variant={hasBracket ? "default" : "outline"} className="gap-1.5 h-8 text-xs shrink-0">
          <Link to={`/bracket?sport=${sport}`}>
            <GitBranch className="size-3.5" />
            {hasBracket ? "Liga shemasyny gör" : `Liga shemasyna geçir (${recSize})`}
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/50">
          <CardTitle className="text-base font-semibold">
            Turnir tablisasy — {SPORT_LABELS[sport]}
          </CardTitle>
          <div className="relative w-52">
            <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Komanda gözle..."
              className="pl-8 h-8 text-xs bg-background"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {visibleStandings.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Maglumat ýok</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/60">
                  <TableHead className="w-11 pl-5">#</TableHead>
                  <SortableHead label="Komanda" sortKey="name" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
                  <SortableHead label="O" sortKey="played" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Ý" sortKey="wins" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  {(sport === "mini_futbol" || sport === "kusht" || sport === "shashka") && (
                    <SortableHead label="D" sortKey="draws" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  )}
                  <SortableHead label="Ý-ş" sortKey="losses" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  {sport === "voleybol" && (
                    <>
                      <SortableHead label="SF" sortKey="scoredFor" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                      <SortableHead label="SG" sortKey="scoredAgainst" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                    </>
                  )}
                  {sport === "mini_futbol" && (
                    <>
                      <SortableHead label="GA" sortKey="scoredFor" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                      <SortableHead label="GG" sortKey="scoredAgainst" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                    </>
                  )}
                  <SortableHead label="Tap" sortKey="diff" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && (
                    <SortableHead label="Ý%" sortKey="winRate" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  )}
                  <SortableHead label="Utuk" sortKey="points" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <SortableHead label="Reýting" sortKey="rating" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="right" />
                  <TableHead className="w-4 pr-3" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleStandings.map((row, i) => (
                  <TableRow key={row.id} className="hover:bg-muted/35 border-border/50">
                    <TableCell className="pl-5 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                      {i + 1}
                    </TableCell>
                    <TableCell className="py-2.5 font-medium">{row.name}</TableCell>
                    <TableCell className="py-2.5 text-center tabular-nums text-muted-foreground">{row.played}</TableCell>
                    <TableCell className="py-2.5 text-center tabular-nums">{row.wins}</TableCell>
                    {(sport === "mini_futbol" || sport === "kusht" || sport === "shashka") && (
                      <TableCell className="py-2.5 text-center tabular-nums text-muted-foreground">{row.draws}</TableCell>
                    )}
                    <TableCell className="py-2.5 text-center tabular-nums text-muted-foreground">{row.losses}</TableCell>
                    {sport === "voleybol" && (
                      <>
                        <TableCell className="py-2.5 text-center tabular-nums">{row.setsFor ?? 0}</TableCell>
                        <TableCell className="py-2.5 text-center tabular-nums text-muted-foreground">{row.setsAgainst ?? 0}</TableCell>
                      </>
                    )}
                    {sport === "mini_futbol" && (
                      <>
                        <TableCell className="py-2.5 text-center tabular-nums">{row.goalsFor ?? 0}</TableCell>
                        <TableCell className="py-2.5 text-center tabular-nums text-muted-foreground">{row.goalsAgainst ?? 0}</TableCell>
                      </>
                    )}
                    <TableCell className="py-2.5 text-center font-mono text-xs tabular-nums">
                      {row.diff > 0 ? `+${row.diff}` : row.diff}
                    </TableCell>
                    {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && (
                      <TableCell className="py-2.5 text-center font-mono text-xs tabular-nums text-muted-foreground">
                        {row.winRate}%
                      </TableCell>
                    )}
                    <TableCell className="py-2.5 text-center font-semibold text-primary tabular-nums">
                      {row.points}
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-mono font-semibold tabular-nums">
                      {row.rating}
                    </TableCell>
                    <TableCell className="w-4 pr-3" />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {standings.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Utuk paýlanyşy</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={standings.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "currentColor" }} className="text-muted-foreground" />
                  <YAxis tick={{ fontSize: 11, fill: "currentColor" }} className="text-muted-foreground" />
                  <Tooltip />
                  <Bar dataKey="points" fill="var(--color-primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {sport === "mini_futbol" && scorers.length > 0 && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-base font-semibold">Iň gowy bombardirler</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/60">
                  <TableHead className="w-11 pl-5">#</TableHead>
                  <SortableHead label="Oýunçy" sortKey="name" sort={scorerSort} onSort={(k) => setScorerSort((p) => toggleSort(p, k))} />
                  <SortableHead label="Komanda" sortKey="team" sort={scorerSort} onSort={(k) => setScorerSort((p) => toggleSort(p, k))} />
                  <SortableHead label="Gollar" sortKey="goals" sort={scorerSort} onSort={(k) => setScorerSort((p) => toggleSort(p, k, "desc"))} align="center" />
                  <TableHead className="w-4 pr-3" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {scorers.slice(0, 10).map((s, i) => (
                  <TableRow key={i} className="hover:bg-muted/35 border-border/50">
                    <TableCell className="pl-5 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">{i + 1}</TableCell>
                    <TableCell className="py-2.5 font-medium">{s.name}</TableCell>
                    <TableCell className="py-2.5 text-muted-foreground">{s.team}</TableCell>
                    <TableCell className="py-2.5 text-center font-semibold text-primary tabular-nums">{s.goals}</TableCell>
                    <TableCell className="w-4 pr-3" />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function TeamMatchHistoryPanel({
  teamName,
  teamId,
  history,
  windowLabel,
  onClose,
}: {
  teamName: string;
  teamId: string;
  history: TeamMatchHistoryItem[];
  windowLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="px-6 py-4 space-y-3 border-t border-border/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-sm text-foreground">
            {teamName} — duşuşyk taryhy
          </span>
          <span className="text-muted-foreground">
            · {windowLabel} ({history.length} oýun)
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to={`/teams/${teamId}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            Komanda profiline geç →
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={onClose}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      {history.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">Duşuşyk taryhy ýok.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/60 text-muted-foreground text-left">
                <th className="py-2 pr-3 font-medium">Sene</th>
                <th className="py-2 pr-3 font-medium">Sport ugry</th>
                <th className="py-2 pr-3 font-medium">Garşydaş / Ýaryş</th>
                <th className="py-2 px-3 font-medium text-center">Hasap</th>
                <th className="py-2 px-3 font-medium text-center">Netije</th>
                <th className="py-2 px-3 font-medium text-right">Gazanylan utuk</th>
                <th className="py-2 pl-3 font-medium text-right">Jemi utuk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {history.map((item) => (
                <tr key={item.matchId} className="hover:bg-background/60 transition-colors">
                  <td className="py-2 pr-3 font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                    {item.date}
                    {item.time ? ` · ${item.time}` : ""}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {item.sportLabel}
                    {item.isHoliday ? " · Baýramçylyk" : ""}
                  </td>
                  <td className="py-2 pr-3 font-medium">
                    {item.opponentLabel}
                    {item.venue ? (
                      <span className="text-muted-foreground font-normal"> · {item.venue}</span>
                    ) : null}
                  </td>
                  <td className="py-2 px-3 text-center font-mono font-semibold tabular-nums whitespace-nowrap">
                    {item.scoreLabel}
                  </td>
                  <td className="py-2 px-3 text-center font-medium whitespace-nowrap">
                    <span
                      className={
                        item.outcome === "W"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : item.outcome === "L"
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-muted-foreground"
                      }
                    >
                      {item.outcome === "W"
                        ? "Ýeňiş"
                        : item.outcome === "D"
                          ? "Deňlik"
                          : "Ýeňliş"}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    {item.pointsEarned > 0 ? `+${item.pointsEarned}` : item.pointsEarned}
                  </td>
                  <td className="py-2 pl-3 text-right font-mono font-semibold text-primary tabular-nums">
                    {item.cumulativePoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default StatsPage;

