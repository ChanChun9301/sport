import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { DEFAULT_SEASONS, SPORT_LABELS, teamParticipatesIn } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import {
  computeMatchMvps,
  computeOverallTeamStats,
  computeStandings,
  computeTopScorers,
  type MatchLite,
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
  Award,
  CalendarCheck,
  Download,
  FileText,
  GitBranch,
  Medal,
  Search,
  Star,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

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

function StatsPage() {
  const { role } = useAuth();
  const [matches, setMatches] = useState<MatchStatsRow[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [clubPlayers, setClubPlayers] = useState<any[]>([]);
  const [individuals, setIndividuals] = useState<Record<string, string>>({});
  const [seasonAwards, setSeasonAwards] = useState<SeasonAwardRow[]>([]);
  const [seasonStatuses, setSeasonStatuses] = useState<Record<string, "active" | "completed">>({});
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [activeSport, setActiveSport] = useState<SportKind>("voleybol");
  const [teamSort, setTeamSort] = useState<"rating_desc" | "name_asc" | "name_desc" | "wins_desc">("rating_desc");
  const [playerSort, setPlayerSort] = useState<"rating_desc" | "name_asc" | "name_desc">("rating_desc");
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
        .select("id,team_id,full_name,sport,position,rating")
        .order("rating", { ascending: false }),
      db.from("individual_registrations").select("id,full_name"),
      db.from("season_awards").select("*").order("created_at", { ascending: false }),
      db.from("app_settings").select("season_statuses").limit(1).maybeSingle(),
    ]);
    if (m.data) setMatches(m.data as any);
    if (t.data) setTeams(t.data);
    if (cp.data) setClubPlayers(cp.data);
    if (ind.data) setIndividuals(Object.fromEntries(ind.data.map((x: any) => [x.id, x.full_name])));
    if (aw.data) setSeasonAwards(aw.data as SeasonAwardRow[]);
    setSeasonStatuses((st.data as any)?.season_statuses ?? {});
    setLoading(false);
  };

  useEffect(() => {
    load();
    const off = db.subscribe(["matches", "teams", "season_awards", "app_settings"], () => load());
    return off;
  }, []);

  const seasons = useMemo(() => {
    const set = new Set<string>(DEFAULT_SEASONS);
    matches.forEach((m) => m.season && set.add(m.season));
    seasonAwards.forEach((a) => a.season && set.add(a.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [matches, seasonAwards]);

  const seasonMatches = useMemo(
    () =>
      seasonFilter === "all"
        ? matches
        : matches.filter((m) => (m.season ?? DEFAULT_SEASONS[0]) === seasonFilter),
    [matches, seasonFilter],
  );

  const teamMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);
  const baseRatings = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.id, t.rating ?? 1000])),
    [teams],
  );
  const overallTeamStats = useMemo(
    () => computeOverallTeamStats(teams, seasonMatches),
    [teams, seasonMatches],
  );

  const rankedTeams = useMemo(
    () =>
      [...teams]
        .map((t) => ({
          ...t,
          stats: overallTeamStats[t.id] ?? {
            played: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            rating: t.rating ?? 1000,
          },
        }))
        .sort((a, b) => {
          if (teamSort === "name_asc") return a.name.localeCompare(b.name, "tk", { sensitivity: "base" });
          if (teamSort === "name_desc") return b.name.localeCompare(a.name, "tk", { sensitivity: "base" });
          if (teamSort === "wins_desc") return b.stats.wins - a.stats.wins;
          return b.stats.rating - a.stats.rating;
        }),
    [teams, overallTeamStats, teamSort],
  );

  const sortedPlayers = useMemo(() => {
    const list = [...clubPlayers];
    return list.sort((a, b) => {
      if (playerSort === "name_asc") return a.full_name.localeCompare(b.full_name, "tk", { sensitivity: "base" });
      if (playerSort === "name_desc") return b.full_name.localeCompare(a.full_name, "tk", { sensitivity: "base" });
      return (b.rating ?? 1000) - (a.rating ?? 1000);
    });
  }, [clubPlayers, playerSort]);

  const totalCompleted = useMemo(
    () => seasonMatches.filter((m) => m.status === "completed").length,
    [seasonMatches],
  );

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

  function buildExportPayload(): SeasonReportPayload {
    const lookup = (id: string) => teamMap[id] ?? individuals[id] ?? "—";
    const sportStandings = computeStandings(
      activeSport,
      seasonMatches.filter((m) => m.details?.stage !== "bracket"),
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
      matches: sportMatches.map((m) => ({
        match_date: m.match_date ?? "",
        match_time: m.match_time,
        sport: m.sport,
        round_number: m.round_number,
        team1_name: m.team1_id ? lookup(m.team1_id) : "Topar 1",
        team2_name: m.team2_id ? lookup(m.team2_id) : "Topar 2",
        score1: m.score1,
        score2: m.score2,
        status: m.status,
        venue: m.venue,
        mvp_name: m.details?.mvp_player_name ?? null,
        lineup1: Array.isArray(m.details?.lineups?.team1)
          ? m.details.lineups.team1.map((s: any) => `${s.player_name}${s.position ? ` (${s.position})` : ""}`)
          : [],
        lineup2: Array.isArray(m.details?.lineups?.team2)
          ? m.details.lineups.team2.map((s: any) => `${s.player_name}${s.position ? ` (${s.position})` : ""}`)
          : [],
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

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight">Statistika we Reýting</h1>
          <p className="text-muted-foreground mt-1.5">
            Möwsümler boýunça turnir tablisalary, pleý-off netijeleri, bombardirler we PDF/DOCX/CSV eksport.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={seasonFilter} onValueChange={setSeasonFilter}>
            <SelectTrigger className="w-44 h-9">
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
            className="gap-1.5"
            disabled={exporting !== null}
            onClick={() => void handleExport("pdf")}
          >
            <Download className="size-3.5 text-primary" />
            {exporting === "pdf" ? "PDF..." : "PDF eksport"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={exporting !== null}
            onClick={() => void handleExport("docx")}
          >
            <FileText className="size-3.5 text-primary" />
            {exporting === "docx" ? "DOCX..." : "DOCX eksport"}
          </Button>
          <ReportExportDialog buildPayload={buildExportPayload} buttonLabel="Hasabat eksporty" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi icon={Trophy} label="Geçirilen oýun" value={totalCompleted} />
        <Kpi icon={Users} label="Komandalar" value={teams.length} />
        <Kpi icon={CalendarCheck} label="Oýunçylar" value={clubPlayers.length} />
        <Kpi icon={Award} label="Möwsüm baýraklary" value={filteredAwards.length} />
      </div>

      {/* Season Summary & Best Players */}
      <Card className={isSelectedSeasonCompleted ? "border-primary/50 bg-primary/[0.03]" : ""}>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Medal className="size-5 text-gold" />
              {isSelectedSeasonCompleted
                ? `${seasonFilter} möwsüminiň jemleýji netijeleri`
                : "Möwsümiň we oýunlaryň iň gowy oýunçylary"}
            </CardTitle>
            <CardDescription>
              {isSelectedSeasonCompleted
                ? "Möwsüm tamamlandy — umumy reýting liderleri we resmi baýrak alan iň gowy oýunçylar."
                : "Her oýundan we möwsümden soň saýlanan iň gowy oýunçylar."}
            </CardDescription>
          </div>
          {(role === "admin" || role === "coach") && (
            <Button asChild size="sm" variant="outline" className="gap-1.5 shrink-0">
              <Link to={`/bracket?sport=${activeSport}`}>
                <Award className="size-3.5 text-primary" /> Liga sahypasynda baýrak belle
              </Link>
            </Button>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border bg-card p-4 space-y-2.5">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Award className="size-4 text-gold" /> Möwsüm baýraklary
            </div>
            {filteredAwards.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">Saýlanan möwsüm boýunça baýrak ýok.</p>
            ) : (
              <div className="divide-y divide-border/70">
                {filteredAwards.slice(0, 6).map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <div className="text-xs text-primary font-semibold">
                        {a.award_title} · {a.season}
                      </div>
                      <div className="font-medium truncate">
                        {a.player_name}
                        {a.team_name ? ` (${a.team_name})` : ""}
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {SPORT_LABELS[a.sport] ?? "Umumy"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border bg-card p-4 space-y-2.5">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Star className="size-4 text-primary" /> Oýunlaryň MVP liderleri
            </div>
            {matchMvpLeaders.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">Entäk oýun MVP-si bellenilmedi.</p>
            ) : (
              <div className="divide-y divide-border/70">
                {matchMvpLeaders.slice(0, 6).map((m, i) => (
                  <div key={`${m.name}-${i}`} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 truncate">
                      <span className="font-mono text-xs text-muted-foreground mr-2">#{i + 1}</span>
                      <span className="font-medium">{m.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        · {m.teamName} · {SPORT_LABELS[m.sport]}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-primary shrink-0 tabular-nums">
                      {m.mvpCount}× MVP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Overall Team & Player Ratings Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Star className="size-5 text-gold" /> Komandalaryň umumy reýtingi
            </CardTitle>
            <Select value={teamSort} onValueChange={(v) => setTeamSort(v as any)}>
              <SelectTrigger className="w-40 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="rating_desc">Reýting boýunça</SelectItem>
                <SelectItem value="name_asc">A–Z (Ady)</SelectItem>
                <SelectItem value="name_desc">Z–A (Ady)</SelectItem>
                <SelectItem value="wins_desc">Ýeňiş boýunça</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Komanda</TableHead>
                  <TableHead className="text-center">O</TableHead>
                  <TableHead className="text-center">Ý / D / U</TableHead>
                  <TableHead className="text-right">Reýting</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rankedTeams.slice(0, 8).map((t, i) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-mono font-bold tabular-nums">{i + 1}</TableCell>
                    <TableCell>
                      <Link to={`/teams/${t.id}`} className="flex items-center gap-2 font-medium hover:underline">
                        {t.logo_url && (
                          <img src={t.logo_url} alt={t.name} className="size-6 rounded object-contain border p-0.5" />
                        )}
                        <span>{t.name}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{t.stats.played}</TableCell>
                    <TableCell className="text-center font-mono text-xs tabular-nums">
                      {t.stats.wins} / {t.stats.draws} / {t.stats.losses}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-primary tabular-nums">
                      {t.stats.rating}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Star className="size-5 text-primary" /> Iň ýokary reýtingli oýunçylar
            </CardTitle>
            <Select value={playerSort} onValueChange={(v) => setPlayerSort(v as any)}>
              <SelectTrigger className="w-40 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="rating_desc">Reýting boýunça</SelectItem>
                <SelectItem value="name_asc">A–Z (Ady)</SelectItem>
                <SelectItem value="name_desc">Z–A (Ady)</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Oýunçy</TableHead>
                  <TableHead>Komanda</TableHead>
                  <TableHead>Pozisiýa / Sport</TableHead>
                  <TableHead className="text-right">Reýting</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedPlayers.slice(0, 8).map((p, i) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono font-bold tabular-nums">{i + 1}</TableCell>
                    <TableCell>
                      <Link to={`/players/${p.id}`} className="font-medium hover:underline">
                        {p.full_name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{teamMap[p.team_id] ?? "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {p.position ? `${p.position} · ` : ""}
                      {SPORT_LABELS[p.sport] ?? "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-primary tabular-nums">
                      {p.rating ?? 1000}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeSport} onValueChange={(v) => setActiveSport(v as SportKind)}>
        <TabsList className="grid grid-cols-2 sm:grid-cols-5 w-full h-auto">
          {Object.entries(SPORT_LABELS).map(([k, v]) => (
            <TabsTrigger key={k} value={k}>
              {v}
            </TabsTrigger>
          ))}
        </TabsList>

        {Object.keys(SPORT_LABELS).map((sport) => {
          const sKind = sport as SportKind;
          const count = teams.filter((t) => teamParticipatesIn(t, sKind)).length;
          return (
            <TabsContent key={sport} value={sport} className="space-y-6 mt-6">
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
    </div>
  );
}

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
  const [sortBy, setSortBy] = useState<"points" | "rating" | "wins" | "name_asc" | "name_desc">("points");

  const lookup = (id: string) => teams[id] ?? individuals[id] ?? "—";
  const leagueMatches = useMemo(
    () => matches.filter((m) => m.details?.stage !== "bracket"),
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
    if (sortBy === "points") return list;
    return [...list].sort((a, b) => {
      if (sortBy === "name_asc") return a.name.localeCompare(b.name, "tk", { sensitivity: "base" });
      if (sortBy === "name_desc") return b.name.localeCompare(a.name, "tk", { sensitivity: "base" });
      if (sortBy === "rating") return b.rating - a.rating;
      if (sortBy === "wins") return b.wins - a.wins || b.points - a.points;
      return 0;
    });
  }, [standings, query, sortBy]);
  const scorers = useMemo(
    () => computeTopScorers(matches, (id) => teams[id] ?? "—"),
    [matches, teams],
  );

  if (loading) return <div className="text-sm text-muted-foreground">Ýüklenýär…</div>;

  const recSize = pickBracketSize(participantCount);

  return (
    <>
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold">{SPORT_LABELS[sport]}:</span>{" "}
            <span className="text-muted-foreground">
              {hasBracket
                ? `Liga shemasy işjeň (${participantCount} komanda)`
                : `Aýlawly liga tablisasy (${participantCount} komanda · maslahat: ${recSize} toparly shema)`}
            </span>
          </div>
          <Button asChild size="sm" variant={hasBracket ? "default" : "outline"} className="gap-1.5 shrink-0">
            <Link to={`/bracket?sport=${sport}`}>
              <GitBranch className="size-4" />
              {hasBracket ? "Liga shemasyny gör" : `Liga shemasyna geçir (${recSize} topar)`}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-primary" />
            Turnir tablisasy — {SPORT_LABELS[sport]}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Komanda gözle..."
                className="pl-8 h-8 text-xs"
              />
            </div>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
              <SelectTrigger className="w-44 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="points">Utuk boýunça</SelectItem>
                <SelectItem value="rating">Reýting boýunça</SelectItem>
                <SelectItem value="wins">Ýeňiş boýunça</SelectItem>
                <SelectItem value="name_asc">A–Z (Komanda)</SelectItem>
                <SelectItem value="name_desc">Z–A (Komanda)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {visibleStandings.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Maglumat ýok</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Komanda</TableHead>
                  <TableHead className="text-center">O</TableHead>
                  <TableHead className="text-center">Ý</TableHead>
                  {(sport === "mini_futbol" || sport === "kusht" || sport === "shashka") && (
                    <TableHead className="text-center">D</TableHead>
                  )}
                  <TableHead className="text-center">Ý-ş</TableHead>
                  {sport === "voleybol" && (
                    <>
                      <TableHead className="text-center">SF</TableHead>
                      <TableHead className="text-center">SG</TableHead>
                    </>
                  )}
                  {sport === "mini_futbol" && (
                    <>
                      <TableHead className="text-center">GA</TableHead>
                      <TableHead className="text-center">GG</TableHead>
                    </>
                  )}
                  <TableHead className="text-center">Tap</TableHead>
                  {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && (
                    <TableHead className="text-center">Ý%</TableHead>
                  )}
                  <TableHead className="text-center font-bold">Utuk</TableHead>
                  <TableHead className="text-right">Reýting</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleStandings.map((row, i) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono tabular-nums font-semibold">{i + 1}</TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-center tabular-nums">{row.played}</TableCell>
                    <TableCell className="text-center tabular-nums">{row.wins}</TableCell>
                    {(sport === "mini_futbol" || sport === "kusht" || sport === "shashka") && (
                      <TableCell className="text-center tabular-nums">{row.draws}</TableCell>
                    )}
                    <TableCell className="text-center tabular-nums">{row.losses}</TableCell>
                    {sport === "voleybol" && (
                      <>
                        <TableCell className="text-center tabular-nums">{row.setsFor ?? 0}</TableCell>
                        <TableCell className="text-center tabular-nums">{row.setsAgainst ?? 0}</TableCell>
                      </>
                    )}
                    {sport === "mini_futbol" && (
                      <>
                        <TableCell className="text-center tabular-nums">{row.goalsFor ?? 0}</TableCell>
                        <TableCell className="text-center tabular-nums">{row.goalsAgainst ?? 0}</TableCell>
                      </>
                    )}
                    <TableCell className="text-center font-mono tabular-nums">
                      {row.diff > 0 ? `+${row.diff}` : row.diff}
                    </TableCell>
                    {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && (
                      <TableCell className="text-center font-mono tabular-nums">{row.winRate}%</TableCell>
                    )}
                    <TableCell className="text-center font-bold text-primary tabular-nums">
                      {row.points}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums">
                      {row.rating}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {standings.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Utuk paýlanyşy</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={standings.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" className="text-xs" />
                  <YAxis className="text-xs" />
                  <Tooltip />
                  <Bar dataKey="points" fill="var(--color-primary)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {sport === "mini_futbol" && scorers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="size-5 text-primary" /> Iň gowy bombardirler
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Oýunçy</TableHead>
                  <TableHead>Komanda</TableHead>
                  <TableHead className="text-center">Gollar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scorers.slice(0, 10).map((s, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono tabular-nums">{i + 1}</TableCell>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.team}</TableCell>
                    <TableCell className="text-center font-bold tabular-nums">{s.goals}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

function Kpi({ icon: Icon, label, value }: any) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <Icon className="size-5 text-primary" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-2xl font-bold tabular-nums">{value}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default StatsPage;
