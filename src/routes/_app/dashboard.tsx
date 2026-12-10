import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/db";
import { SPORT_LABELS, TEAM_SPORTS } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import { computeStandings, computeTopScorers, type MatchLite } from "@/lib/standings";
import {
  Trophy,
  Users,
  UserCircle,
  CalendarDays,
  ArrowUpRight,
  Plus,
  Volleyball,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";



type Team = { id: string; name: string; sport: SportKind };
type IndPlayer = { id: string; full_name: string; sport: SportKind };
type TeamPlayer = { id: string; team_id: string; full_name: string };

const SPORT_FILTERS: Array<{ key: "all" | SportKind; label: string }> = [
  { key: "all", label: "Ähli sportlar" },
  { key: "mini_futbol", label: "Kiçi-futbol" },
  { key: "voleybol", label: "Woleýbol" },
  { key: "shashka", label: "Şaşka" },
  { key: "kusht", label: "Küşt" },
  { key: "stol_tennis", label: "Stol tennisi" },
];

function Dashboard() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [indPlayers, setIndPlayers] = useState<IndPlayer[]>([]);
  const [teamPlayers, setTeamPlayers] = useState<TeamPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [sportFilter, setSportFilter] = useState<"all" | SportKind>("all");

  async function loadAll() {
    const [m, t, ip, tp] = await Promise.all([
      db
        .from("matches")
        .select(
          "id,sport,status,team1_id,team2_id,player1_id,player2_id,score1,score2,details,match_date,match_time,venue,round_number",
        )
        .order("match_date", { ascending: true }),
      db.from("teams").select("id,name,sport"),
      db.from("individual_registrations").select("id,full_name,sport"),
      db.from("team_players").select("id,team_id,full_name"),
    ]);
    if (m.data) setMatches(m.data as any);
    if (t.data) setTeams(t.data as any);
    if (ip.data) setIndPlayers(ip.data as any);
    if (tp.data) setTeamPlayers(tp.data as any);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    const off = db.subscribe(["matches", "teams", "team_players", "individual_registrations"], () =>
      loadAll(),
    );
    return off;
  }, []);

  const teamMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);
  const playerMap = useMemo(
    () => Object.fromEntries(indPlayers.map((p) => [p.id, p.full_name])),
    [indPlayers],
  );

  const filteredMatches = useMemo(
    () => (sportFilter === "all" ? matches : matches.filter((m) => m.sport === sportFilter)),
    [matches, sportFilter],
  );

  const totalPlayers = teamPlayers.length + indPlayers.length;
  const completed = matches.filter((m) => m.status === "completed");
  const planned = matches.filter((m) => m.status !== "completed");

  const kpis = [
    {
      label: "Oýunçylar",
      value: totalPlayers,
      sub: `${teamPlayers.length} komanda + ${indPlayers.length} indiwidual`,
      icon: UserCircle,
    },
    {
      label: "Komandalar",
      value: teams.length,
      sub: `${new Set(teams.map((t) => t.sport)).size} sport görnüşi`,
      icon: Users,
    },
    {
      label: "Geçirilen oýunlar",
      value: completed.length,
      sub: "Möwsüm 2025",
      icon: Trophy,
    },
    {
      label: "Galan oýunlar",
      value: planned.length,
      sub: "Meýilleşdirilen",
      icon: CalendarDays,
      gold: true,
    },
  ];

  // Sports to show standings for
  const sportsToRender: SportKind[] =
    sportFilter === "all"
      ? (Object.keys(SPORT_LABELS) as SportKind[])
      : [sportFilter as SportKind];

  const topScorers = useMemo(
    () => computeTopScorers(matches, (id) => teamMap[id] ?? "—").slice(0, 5),
    [matches, teamMap],
  );

  // Recent + Upcoming
  const recent = useMemo(
    () =>
      [...filteredMatches]
        .filter((m) => m.status === "completed")
        .sort((a: any, b: any) => (b.match_date > a.match_date ? 1 : -1))
        .slice(0, 5),
    [filteredMatches],
  );
  const upcoming = useMemo(
    () =>
      [...filteredMatches]
        .filter((m) => m.status !== "completed")
        .sort((a: any, b: any) => (a.match_date > b.match_date ? 1 : -1))
        .slice(0, 5),
    [filteredMatches],
  );

  // Activity trend: completed matches per day (last 14 days)
  const trend = useMemo(() => {
    const days: Record<string, number> = {};
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const k = d.toISOString().slice(5, 10);
      days[k] = 0;
    }
    for (const m of completed as any[]) {
      const k = (m.match_date ?? "").slice(5, 10);
      if (k in days) days[k]++;
    }
    return Object.entries(days).map(([date, count]) => ({ date, count }));
  }, [completed]);

  const nameOf = (m: MatchLite, side: 1 | 2) => {
    const isTeam = (TEAM_SPORTS as readonly string[]).includes(m.sport);
    const id = side === 1 ? (isTeam ? m.team1_id : m.player1_id) : isTeam ? m.team2_id : m.player2_id;
    if (!id) return "—";
    return (isTeam ? teamMap[id] : playerMap[id]) ?? "—";
  };


  return (
    <div className="p-10 max-w-[1600px] mx-auto">
      <header className="flex items-end justify-between mb-10 gap-6 flex-wrap">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">
            Salam, {user?.full_name || user?.username} 👋
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {upcoming[0] && (
            <div className="text-right pr-4 border-r border-border">
              <div className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                Indiki oýun
              </div>
              <div className="text-sm font-semibold">
                {nameOf(upcoming[0], 1)} vs {nameOf(upcoming[0], 2)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {(upcoming[0] as any).match_date} · {(upcoming[0] as any).match_time?.slice(0, 5)}
              </div>
            </div>
          )}
          <Link to="/schedule">
            <Button className="h-11 px-5 font-semibold gap-2 shadow-sm">
              <Plus className="size-4" />
              Täze oýun
            </Button>
          </Link>
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">
        {kpis.map((k) => (
          <div
            key={k.label}
            className={cn(
              "bg-card rounded-2xl border border-border/60 p-5 shadow-card relative overflow-hidden",
              k.gold && "ring-1 ring-gold/40",
            )}
          >
            <div className="flex items-start justify-between">
              <div
                className={cn(
                  "size-10 rounded-xl grid place-items-center",
                  k.gold ? "bg-gold/15 text-gold-foreground" : "bg-primary-soft text-primary",
                )}
              >
                <k.icon className="size-5" />
              </div>
              <span className="text-[10px] font-bold text-success flex items-center gap-1 bg-success/10 px-2 py-0.5 rounded">
                <Activity className="size-3" />
                Janly
              </span>
            </div>
            <div className="mt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {k.label}
              </div>
              <div className="text-3xl font-bold mt-1 tracking-tight tabular-nums">
                {loading ? "…" : k.value}
              </div>
              {k.sub && <div className="text-[11px] text-muted-foreground mt-1">{k.sub}</div>}
            </div>
          </div>
        ))}
      </div>

      {/* Sport filter */}
      <div className="flex gap-2 mb-8 overflow-x-auto pb-1">
        {SPORT_FILTERS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSportFilter(s.key)}
            className={cn(
              "px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors",
              sportFilter === s.key
                ? "bg-primary text-primary-foreground"
                : "bg-card border border-border text-muted-foreground hover:text-foreground hover:border-primary/40",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 mb-6">
        <section className="xl:col-span-7 bg-card rounded-3xl border border-border/60 shadow-card p-6">
          <h2 className="font-bold text-lg mb-1">Oýunlaryň aktiwligi</h2>
          <p className="text-xs text-muted-foreground mb-4">Soňky 14 günde geçirilen oýunlar</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="date" className="text-xs" />
                <YAxis allowDecimals={false} className="text-xs" />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-5 bg-card rounded-3xl border border-border/60 shadow-card p-6">
          <h2 className="font-bold text-lg mb-1">Utuk paýlanyşy</h2>
          <p className="text-xs text-muted-foreground mb-4">
            {sportFilter === "all" ? "Kiçi-futbol" : SPORT_LABELS[sportFilter]} — top 6
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(() => {
                  const sp: SportKind =
                    sportFilter === "all" ? "mini_futbol" : (sportFilter as SportKind);
                  const isTeam = (TEAM_SPORTS as readonly string[]).includes(sp);
                  const lookup = (id: string) => (isTeam ? teamMap[id] : playerMap[id]) ?? "—";
                  return computeStandings(sp, matches, lookup).slice(0, 6);
                })()}
              >
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" className="text-xs" hide />
                <YAxis allowDecimals={false} className="text-xs" />
                <Tooltip />
                <Bar dataKey="points" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Standings */}
        <section className="xl:col-span-8 bg-card rounded-3xl border border-border/60 shadow-card overflow-hidden">
          <div className="p-6 border-b border-border/60 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-lg">Turnir tablisalary</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Her sport boýunça awtomatik hasaplanýar
              </p>
            </div>
            <Link
              to="/stats"
              className="text-[11px] font-bold text-primary uppercase tracking-wider hover:underline"
            >
              Doly statistika
            </Link>
          </div>
          <div className="divide-y divide-border/60">
            {sportsToRender.map((sp) => {
              const isTeam = (TEAM_SPORTS as readonly string[]).includes(sp);
              const lookup = (id: string) => (isTeam ? teamMap[id] : playerMap[id]) ?? "—";
              const rows = computeStandings(sp, matches, lookup).slice(0, 5);
              return (
                <div key={sp} className="p-6">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                      {SPORT_LABELS[sp]}
                    </h3>
                    <span className="text-[10px] text-muted-foreground">
                      {rows.length} {isTeam ? "komanda" : "oýunçy"}
                    </span>
                  </div>
                  {rows.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      Maglumat ýok
                    </p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/40">
                          <th className="py-2 font-bold">{isTeam ? "Komanda" : "Oýunçy"}</th>
                          <th className="py-2 font-bold text-center w-10">O</th>
                          <th className="py-2 font-bold text-center w-10">Ý</th>
                          <th className="py-2 font-bold text-center w-12">Tap</th>
                          <th className="py-2 font-bold text-right w-12">Utuk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => (
                          <tr
                            key={row.id}
                            className="border-b border-border/30 last:border-0 hover:bg-muted/40"
                          >
                            <td className="py-2.5 font-semibold">
                              <div className="flex items-center gap-3">
                                <span
                                  className={cn(
                                    "w-6 text-[11px] font-bold tabular-nums",
                                    i < 3 ? "text-gold" : "text-muted-foreground/60",
                                  )}
                                >
                                  {String(i + 1).padStart(2, "0")}
                                </span>
                                {row.name}
                              </div>
                            </td>
                            <td className="py-2.5 text-center tabular-nums">{row.played}</td>
                            <td className="py-2.5 text-center tabular-nums text-success font-semibold">
                              {row.wins}
                            </td>
                            <td className="py-2.5 text-center tabular-nums">
                              {row.diff > 0 ? `+${row.diff}` : row.diff}
                            </td>
                            <td className="py-2.5 text-right font-bold tabular-nums">
                              {row.points}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Sidebar */}
        <aside className="xl:col-span-4 space-y-6">
          <section className="bg-card rounded-3xl border border-border/60 shadow-card p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-lg">Iň gowy bombardirler</h2>
              <Link
                to="/stats"
                className="text-[11px] font-bold text-primary uppercase tracking-wider hover:underline"
              >
                Hemmesi
              </Link>
            </div>
            {topScorers.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Henize gol ýazgysy ýok
              </p>
            ) : (
              <div className="space-y-5">
                {topScorers.map((p, i) => (
                  <div key={`${p.name}-${i}`} className="flex items-center gap-4">
                    <div className="size-10 rounded-full bg-primary-soft text-primary grid place-items-center text-xs font-bold">
                      {p.name
                        .split(" ")
                        .map((x) => x[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground uppercase tracking-wide truncate">
                        {p.team} · {p.goals} gol
                      </div>
                    </div>
                    <div
                      className={cn(
                        "text-2xl font-black tabular-nums",
                        i === 0 ? "text-gold" : "text-muted-foreground/25",
                      )}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {recent[0] && (
            <section className="bg-sidebar text-sidebar-foreground rounded-3xl shadow-elev p-6 relative overflow-hidden">
              <div className="absolute -top-12 -right-12 size-40 rounded-full bg-gold/10 blur-2xl" />
              <div className="relative z-10">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gold mb-4">
                  <Volleyball className="size-3.5" />
                  Soňky netije · {SPORT_LABELS[recent[0].sport]}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-center flex-1">
                    <div className="text-[11px] text-sidebar-muted italic mb-1 truncate">
                      {nameOf(recent[0], 1)}
                    </div>
                    <div className="text-3xl font-black tabular-nums">
                      {recent[0].score1 ?? 0}
                    </div>
                  </div>
                  <div className="text-[10px] font-bold text-sidebar-muted/60">VS</div>
                  <div className="text-center flex-1">
                    <div className="text-[11px] text-sidebar-muted italic mb-1 truncate">
                      {nameOf(recent[0], 2)}
                    </div>
                    <div className="text-3xl font-black tabular-nums">
                      {recent[0].score2 ?? 0}
                    </div>
                  </div>
                </div>
                <Link
                  to="/results"
                  className="mt-5 w-full flex items-center justify-center gap-1.5 py-2 bg-sidebar-foreground/10 hover:bg-gold hover:text-gold-foreground text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors"
                >
                  Jikme-jiklik <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </section>
          )}
        </aside>

        {/* Recent matches */}
        <section className="xl:col-span-7 bg-card rounded-3xl border border-border/60 shadow-card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-bold text-lg">Soňky oýunlar</h2>
            <Link
              to="/results"
              className="text-[11px] font-bold text-primary uppercase tracking-wider hover:underline"
            >
              Ählisi
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Geçirilen oýun ýok
            </p>
          ) : (
            <div className="divide-y divide-border/50">
              {recent.map((m: any) => (
                <div key={m.id} className="py-4 flex items-center gap-4 first:pt-0 last:pb-0">
                  <div className="w-20 text-[11px] text-muted-foreground">
                    <div className="font-bold text-foreground">{m.match_date}</div>
                    <div className="uppercase tracking-wide">{SPORT_LABELS[m.sport]}</div>
                  </div>
                  <div className="flex-1 flex items-center gap-3 text-sm">
                    <div className="flex-1 text-right font-semibold truncate">{nameOf(m, 1)}</div>
                    <div className="px-3 py-1 rounded-md bg-muted font-bold tabular-nums">
                      {m.score1 ?? 0} : {m.score2 ?? 0}
                    </div>
                    <div className="flex-1 font-semibold truncate">{nameOf(m, 2)}</div>
                  </div>
                  <span className="text-[10px] font-bold text-success bg-success/10 px-2 py-0.5 rounded uppercase">
                    Tamam
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Schedule */}
        <section className="xl:col-span-5 bg-card rounded-3xl border border-border/60 shadow-card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-bold text-lg">Raspisanýe</h2>
            <Link
              to="/schedule"
              className="text-[11px] font-bold text-primary uppercase tracking-wider hover:underline"
            >
              Ählisi
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Meýilleşdirilen oýun ýok
            </p>
          ) : (
            <div className="space-y-3">
              {upcoming.map((u: any, i) => (
                <div
                  key={u.id}
                  className={cn(
                    "p-3.5 rounded-2xl border flex items-center gap-3 transition-colors hover:border-primary/40",
                    i === 0 ? "border-gold/40 bg-gold/5" : "border-border/60",
                  )}
                >
                  <div className="text-center px-2 border-r border-border/60 pr-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {u.match_date}
                    </div>
                    <div className="text-sm font-bold mt-0.5">
                      {u.match_time?.slice(0, 5)}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold truncate">
                      {nameOf(u, 1)}{" "}
                      <span className="text-muted-foreground font-normal mx-1">vs</span>{" "}
                      {nameOf(u, 2)}
                    </div>
                    <div className="text-[11px] text-muted-foreground uppercase tracking-wide">
                      {SPORT_LABELS[u.sport]} · {u.venue}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}


export default Dashboard;
