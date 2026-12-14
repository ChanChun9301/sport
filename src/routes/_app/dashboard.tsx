import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useSeasons } from "@/lib/use-seasons";
import {
  DEFAULT_SEASONS,
  SPORT_LABELS,
  formatMatchParticipantsFullList,
  formatMatchParticipantsTitle,
  formatMatchScoreSummary,
  getMatchParticipants,
  getMatchSportLabel,
  teamParticipatesIn,
} from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import {
  computeInstituteStandings,
  computeStandings,
  type MatchLite,
} from "@/lib/standings";
import { pickBracketSize } from "@/lib/bracket";
import { SportBrandLogo } from "@/components/sport-logo";
import { UpcomingCountdownWidget } from "@/components/countdown-widget";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Trophy,
  Users,
  UserCircle,
  CalendarDays,
  ArrowUpRight,
  GitBranch,
  Image as ImageIcon,
  Play,
  Megaphone,
  MessageSquarePlus,
  Pin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Team = {
  id: string;
  name: string;
  sport: SportKind;
  sports?: string[] | null;
  logo_url?: string | null;
  rating?: number | null;
};
type IndPlayer = { id: string; full_name: string; sport: SportKind };
type TeamPlayer = { id: string; team_id: string; full_name: string; rating?: number | null };

const SPORT_FILTERS: Array<{ key: "all" | "custom" | SportKind; label: string }> = [
  { key: "all", label: "Ähli sportlar" },
  { key: "voleybol", label: "Woleýbol" },
  { key: "mini_futbol", label: "Kiçi-futbol" },
  { key: "shashka", label: "Şaşka" },
  { key: "kusht", label: "Küşt" },
  { key: "stol_tennis", label: "Stol tennisi" },
  { key: "custom", label: "Baýramçylyk ýörite" },
];

function Dashboard() {
  const { user, role } = useAuth();
  const isAdmin = role === "admin";
  const isGuest = role === "guest";
  const { seasonNames, currentSeason } = useSeasons();
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [indPlayers, setIndPlayers] = useState<IndPlayer[]>([]);
  const [teamPlayers, setTeamPlayers] = useState<TeamPlayer[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sportFilter, setSportFilter] = useState<"all" | "custom" | SportKind>("all");
  const [seasonFilter, setSeasonFilter] = useState<string>("all");

  async function loadAll() {
    const [m, t, ip, tp, medRes, annRes, sugRes] = await Promise.all([
      db
        .from("matches")
        .select(
          "id,sport,season,status,team1_id,team2_id,player1_id,player2_id,score1,score2,details,match_date,match_time,venue,round_number",
        )
        .order("match_date", { ascending: true }),
      db.from("teams").select("id,name,sport,sports,logo_url,rating"),
      db.from("individual_registrations").select("id,full_name,sport"),
      db.from("team_players").select("id,team_id,full_name,rating"),
      apiFetch("/api/media").then((r) => r.json()).catch(() => ({ data: [] })),
      apiFetch("/api/announcements").then((r) => r.json()).catch(() => ({ data: [] })),
      isGuest
        ? Promise.resolve({ data: [] })
        : apiFetch("/api/suggestions").then((r) => r.json()).catch(() => ({ data: [] })),
    ]);
    if (m.data) setMatches(m.data as any);
    if (t.data) setTeams(t.data as any);
    if (ip.data) setIndPlayers(ip.data as any);
    if (tp.data) setTeamPlayers(tp.data as any);
    if (medRes?.data) setMedia(medRes.data);
    if (annRes?.data) setAnnouncements(annRes.data);
    if (sugRes?.data) setSuggestions(sugRes.data);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    const off = db.subscribe(
      [
        "matches",
        "teams",
        "team_players",
        "individual_registrations",
        "media_assets",
        "announcements",
        "suggestions",
      ],
      () => loadAll(),
    );
    return off;
  }, [isGuest]);

  const seasons = useMemo(() => {
    const set = new Set<string>(seasonNames);
    matches.forEach((m) => m.season && set.add(m.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [seasonNames, matches]);

  const seasonMatches = useMemo(
    () =>
      seasonFilter === "all"
        ? matches
        : matches.filter((m) => (m.season ?? currentSeason ?? DEFAULT_SEASONS[0]) === seasonFilter),
    [matches, seasonFilter, currentSeason],
  );

  const teamMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);
  const playerMap = useMemo(
    () => Object.fromEntries(indPlayers.map((p) => [p.id, p.full_name])),
    [indPlayers],
  );
  const baseRatings = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.id, t.rating ?? 1000])),
    [teams],
  );

  const filteredMatches = useMemo(
    () => (sportFilter === "all" ? seasonMatches : seasonMatches.filter((m) => m.sport === sportFilter)),
    [seasonMatches, sportFilter],
  );

  const completed = seasonMatches.filter((m) => m.status === "completed");
  const planned = seasonMatches.filter((m) => m.status !== "completed");
  const pendingSuggestions = suggestions.filter((s) => s.status === "pending");

  const instituteStandings = useMemo(
    () => computeInstituteStandings(teams, seasonMatches, { sport: "all", includeHoliday: false }),
    [teams, seasonMatches],
  );

  const topClubs = useMemo(
    () => [...instituteStandings].sort((a, b) => b.rating - a.rating).slice(0, 6),
    [instituteStandings],
  );

  const kpis = [
    {
      label: "Oýunçylar",
      value: teamPlayers.length,
      sub: `${teams.length} bitewi komanda düzüminde`,
      icon: UserCircle,
    },
    {
      label: "Komandalar",
      value: teams.length,
      sub: "Ähli 5 sport görnüşinde",
      icon: Users,
    },
    {
      label: "Geçirilen oýunlar",
      value: completed.length,
      sub: seasonFilter === "all" ? "Ähli möwsümler" : `${seasonFilter} möwsümi`,
      icon: Trophy,
    },
    {
      label: "Galan oýunlar",
      value: planned.length,
      sub: "Meýilleşdirilen tertip",
      icon: CalendarDays,
    },
  ];

  const recent = useMemo(
    () =>
      filteredMatches
        .filter((m) => m.status === "completed")
        .slice(-5)
        .reverse(),
    [filteredMatches],
  );

  const upcoming = useMemo(
    () => filteredMatches.filter((m) => m.status !== "completed").slice(0, 5),
    [filteredMatches],
  );

  const nameOf = (m: any, side: 1 | 2) => {
    const tid = side === 1 ? m.team1_id : m.team2_id;
    const pid = side === 1 ? m.player1_id : m.player2_id;
    const board = side === 1 ? m.details?.player1_name : m.details?.player2_name;
    const custom = side === 1 ? m.details?.custom_team1_name : m.details?.custom_team2_name;
    if (tid) {
      const base = teamMap[tid] ?? "—";
      return board ? `${base} (${board})` : base;
    }
    if (pid) return playerMap[pid] ?? "—";
    if (custom) return String(custom);
    return "Garaşylýar";
  };

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-10 py-8 space-y-7">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <SportBrandLogo className="size-10 hidden sm:block mt-0.5" />
          <div>
            <p className="text-xs font-medium text-primary">
              "Sport" ulgamy · {isGuest ? "Myhman tertibi" : user?.full_name || user?.username}
            </p>
            <h1 className="mt-0.5 text-2xl lg:text-3xl font-semibold tracking-tight">
              Dolandyryş paneli
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Sport bäsleşikleri, umumy reýting, oýun tertibi we netijeler.
            </p>
          </div>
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

          <Button asChild variant="outline" size="sm" className="gap-1.5 h-9 text-xs">
            <Link to="/stats">
              <Trophy className="size-3.5 text-primary" /> Statistika we reýting
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5 h-9 text-xs">
            <Link to="/bracket">
              <GitBranch className="size-3.5" /> Liga shemasy
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-1.5 h-9 text-xs">
            <Link to="/announcements">
              <Megaphone className="size-3.5" /> Bildirişler
            </Link>
          </Button>
        </div>
      </div>

      {/* Unified Calm KPI Strip */}
      <div className="rounded-xl border border-border/75 bg-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
        {kpis.map((k) => (
          <div key={k.label} className="px-5 py-4">
            <div className="text-xs text-muted-foreground">{k.label}</div>
            <div className="text-2xl font-semibold mt-1 tracking-tight tabular-nums">
              {loading ? "—" : k.value}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5 truncate">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Upcoming Competitions & Matches Countdown Widget */}
      <UpcomingCountdownWidget
        matches={seasonMatches as any}
        announcements={announcements}
        resolveMatchTitle={(m) => formatMatchParticipantsTitle(m, teamMap, playerMap)}
        sportFilter={sportFilter}
      />

      {/* Announcements + Suggestions Command Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 bg-card rounded-2xl border border-border p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Megaphone className="size-4 text-primary" />
              <h2 className="font-bold text-lg">Oýunlaryň bildirişleri</h2>
            </div>
            <Link
              to="/announcements"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              {isAdmin ? "Goý / Redaktirle" : "Ählisi"} <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">Häzirlikçe täze bildiriş ýok.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {announcements.slice(0, 3).map((a: any) => (
                <div key={a.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {a.pinned && (
                      <span className="inline-flex items-center gap-1 text-primary font-semibold">
                        <Pin className="size-3" /> Berkidilen
                      </span>
                    )}
                    {a.sport && SPORT_LABELS[a.sport] && <span>{SPORT_LABELS[a.sport]}</span>}
                    {a.match_date && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{a.match_date}</span>
                      </>
                    )}
                    {a.venue && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{a.venue}</span>
                      </>
                    )}
                  </div>
                  <div className="font-semibold text-sm">{a.title}</div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{a.content}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-5 bg-card rounded-2xl border border-border p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="size-4 text-primary" />
              <h2 className="font-bold text-lg">
                {isGuest
                  ? "Myhman maglumaty"
                  : isAdmin
                    ? "Oýunçylaryň teklipleri"
                    : "Admina teklip ýazmak"}
              </h2>
            </div>
            {!isGuest && (
              <Link
                to="/suggestions"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                {isAdmin ? `Jogap ber (${pendingSuggestions.length})` : "Teklip ýaz"}{" "}
                <ArrowUpRight className="size-3.5" />
              </Link>
            )}
          </div>
          {isGuest ? (
            <div className="space-y-3 py-2">
              <p className="text-sm text-muted-foreground">
                Siz häzir myhman hökmünde diňe görýärsiňiz. Teklip ýazmak ýa-da maglumatlary üýtgetmek üçin öz hasabyňyz bilen giriň.
              </p>
              <Button asChild size="sm" variant="outline">
                <Link to="/stats">Reýting we statistika →</Link>
              </Button>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="space-y-3 py-2">
              <p className="text-sm text-muted-foreground">
                {isAdmin
                  ? "Häzirlikçe gelen teklip ýok."
                  : "Topar ýa-da oýun tertibi boýunça teklibiňiz bar bolsa admina ýazyň."}
              </p>
              <Button asChild size="sm" variant="outline">
                <Link to="/suggestions">Teklip sahypasyna geç</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {suggestions.slice(0, 3).map((s: any) => (
                <div key={s.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium truncate">{s.author_name}</span>
                    <span
                      className={cn(
                        "font-semibold shrink-0",
                        s.status === "pending"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-primary",
                      )}
                    >
                      {s.status === "pending" ? "Jogap garaşylýar" : "Jogap berildi"}
                    </span>
                  </div>
                  <div className="text-sm font-medium truncate">{s.subject}</div>
                  {s.admin_reply && (
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      Jogap: {s.admin_reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Sport Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-muted rounded-xl w-fit">
        {SPORT_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setSportFilter(f.key)}
            className={cn(
              "px-3 py-1.5 text-xs font-medium rounded-lg transition-colors",
              sportFilter === f.key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Standings preview + auto bracket links */}
        <section className="xl:col-span-8 bg-card rounded-2xl border border-border p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg">Liga tablisalary we Pleý-off</h2>
            <Link
              to="/bracket"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              8/6/4/2 Shema <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(["voleybol", "mini_futbol"] as SportKind[]).map((sp) => {
              const spTeams = teams.filter((t) => teamParticipatesIn(t, sp));
              const rows = computeStandings(
                sp,
                seasonMatches.filter(
                  (m) =>
                    m.details?.stage !== "bracket" &&
                    !(m.details?.stage === "holiday" && m.details?.exclude_from_league !== false),
                ),
                (id) => teamMap[id] ?? "—",
                baseRatings,
              ).slice(0, 5);
              return (
                <div key={sp} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">
                      {SPORT_LABELS[sp]} ({spTeams.length} topar)
                    </span>
                    <Link to={`/bracket?sport=${sp}`} className="text-xs text-primary hover:underline">
                      {pickBracketSize(spTeams.length)} toparly shema →
                    </Link>
                  </div>
                  {rows.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4">Tamamlanan oýun ýok</p>
                  ) : (
                    <div className="divide-y divide-border/60 text-sm">
                      {rows.map((r, i) => (
                        <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs text-muted-foreground w-4">{i + 1}</span>
                            <span className="font-medium truncate">{r.name}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs font-mono text-muted-foreground">{r.rating}</span>
                            <span className="font-mono font-bold text-primary tabular-nums">{r.points} u</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Top Rated Clubs — Overall Competition Table Preview */}
        <aside className="xl:col-span-4 bg-card rounded-xl border border-border/75 p-5">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-border/50">
            <h2 className="font-semibold text-base">Umumy reýting tablisasy</h2>
            <Link to="/stats" className="text-xs font-medium text-primary hover:underline">
              Doly tablisa →
            </Link>
          </div>
          {topClubs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Komanda ýok</p>
          ) : (
            <div className="divide-y divide-border/50">
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 pb-2 text-[11px] font-medium text-muted-foreground">
                <span>Komanda</span>
                <span className="text-center w-9">O / Ý</span>
                <span className="text-center w-8">Utuk</span>
                <span className="text-right w-12">Reýting</span>
              </div>
              {topClubs.map((t, i) => (
                <Link
                  key={t.id}
                  to={`/teams/${t.id}`}
                  className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 py-2.5 hover:bg-muted/35 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs text-muted-foreground w-4 shrink-0">{i + 1}</span>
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
                    <span className="text-sm font-medium truncate">{t.name}</span>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground text-center w-9 tabular-nums">
                    {t.played}/{t.wins}
                  </span>
                  <span className="text-xs font-mono font-semibold text-center w-8 tabular-nums">
                    {t.points}
                  </span>
                  <span className="text-xs font-mono font-semibold text-primary text-right w-12 tabular-nums">
                    {t.rating}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </aside>

        {/* Recent matches */}
        <section className="xl:col-span-7 bg-card rounded-2xl border border-border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-lg">Soňky netijeler</h2>
            <Link to="/results" className="text-xs font-semibold text-primary hover:underline">
              Ählisi
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Ýüklenýär...</p>
          ) : recent.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Geçirilen oýun ýok</p>
          ) : (
            <div className="divide-y divide-border/60">
              {recent.map((m: any) => {
                const participants = getMatchParticipants(m);
                const isMulti = participants.length > 2;
                return (
                  <div key={m.id} className="py-3 space-y-1">
                    <div className="flex items-center gap-3 text-sm">
                      <div className="w-24 shrink-0 text-xs text-muted-foreground">
                        <div className="font-mono text-foreground">{m.match_date}</div>
                        <div className="truncate">{getMatchSportLabel(m)}</div>
                      </div>
                      {isMulti ? (
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium truncate">
                              {formatMatchParticipantsTitle(m, teamMap, playerMap)}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {formatMatchParticipantsFullList(m, teamMap, playerMap)}
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded bg-muted font-mono text-xs font-bold tabular-nums shrink-0">
                            {formatMatchScoreSummary(m)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex-1 flex items-center gap-2 min-w-0">
                          <span className="flex-1 text-right font-medium truncate">{nameOf(m, 1)}</span>
                          <span className="px-2.5 py-0.5 rounded bg-muted font-mono font-bold tabular-nums shrink-0">
                            {m.score1 ?? 0} : {m.score2 ?? 0}
                          </span>
                          <span className="flex-1 font-medium truncate">{nameOf(m, 2)}</span>
                        </div>
                      )}
                    </div>
                    {m.details?.mvp_player_name && (
                      <div className="pl-[108px] text-[11px] text-muted-foreground truncate">
                        Iň gowy oýunçy: <span className="font-semibold text-primary">{m.details.mvp_player_name}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming schedule */}
        <section className="xl:col-span-5 bg-card rounded-2xl border border-border p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-lg">Ýakynlaşýan oýunlar</h2>
            <Link to="/schedule" className="text-xs font-semibold text-primary hover:underline">
              Ählisi
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Meýilleşdirilen oýun ýok</p>
          ) : (
            <div className="space-y-2.5">
              {upcoming.map((u: any) => (
                <div key={u.id} className="p-3 rounded-xl border border-border/80 flex items-center gap-3">
                  <div className="text-center pr-3 border-r border-border/60 shrink-0">
                    <div className="text-[11px] font-mono text-muted-foreground">{u.match_date}</div>
                    <div className="text-xs font-bold font-mono">{u.match_time?.slice(0, 5)}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">
                      {formatMatchParticipantsTitle(u, teamMap, playerMap)}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {getMatchSportLabel(u)} · {u.venue}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Gallery Highlights */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-xl flex items-center gap-2">
            <ImageIcon className="size-5 text-primary" /> Surat we wideo galereýasy
          </h2>
          <Link to="/media" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
            Ähli galereýa <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        {media.length === 0 ? (
          <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
            Galereýada entäk faýl ýok.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {media.slice(0, 4).map((item: any) => (
              <Link
                key={item.id}
                to="/media"
                className="group rounded-xl border bg-card overflow-hidden hover:border-primary/50 transition-colors"
              >
                <div className="aspect-video bg-muted relative overflow-hidden">
                  {item.media_type === "image" ? (
                    <img
                      src={item.url}
                      alt={item.title || item.original_name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-black grid place-items-center">
                      <Play className="size-8 text-white" />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="text-xs text-muted-foreground truncate">
                    {item.sport ? SPORT_LABELS[item.sport] : "Galereýa"}
                    {item.match_label ? ` · ${item.match_label}` : ""}
                  </div>
                  <div className="text-sm font-semibold truncate mt-0.5">
                    {item.title || item.original_name}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Dashboard;
