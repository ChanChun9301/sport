import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  computePlayerLeaderboard,
  computeTeamGoalAssistSummary,
  type MatchLite,
  type PlayerLeaderboardRow,
} from "@/lib/standings";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type LeaderboardSortKey =
  | "name"
  | "teamName"
  | "matchesPlayed"
  | "goals"
  | "assists"
  | "contributions"
  | "yellowCards"
  | "redCards"
  | "netScore";

type ChartMode = "players" | "teams";

interface Props {
  matches: MatchLite[];
  teams: Array<{ id: string; name: string; logo_url?: string | null }>;
  clubPlayers: Array<{ id: string; team_id: string; full_name: string }>;
  loading?: boolean;
}

function shortLabel(text: string, max = 14): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

export function TournamentPlayerAnalytics({ matches, teams, clubPlayers, loading }: Props) {
  const [chartMode, setChartMode] = useState<ChartMode>("players");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState<LeaderboardSortKey>>({
    key: "netScore",
    dir: "desc",
  });

  const teamMap = useMemo(
    () => Object.fromEntries(teams.map((t) => [t.id, t.name])),
    [teams],
  );

  const allPlayers = useMemo(
    () => computePlayerLeaderboard(matches, (id) => teamMap[id] ?? "—", clubPlayers),
    [matches, teamMap, clubPlayers],
  );

  const teamSummary = useMemo(
    () => computeTeamGoalAssistSummary(allPlayers),
    [allPlayers],
  );

  const availableTeams = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of allPlayers) {
      if (r.teamId && r.teamName !== "—") {
        seen.set(r.teamId, r.teamName);
      }
    }
    return Array.from(seen.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allPlayers]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allPlayers.filter((r) => {
      if (teamFilter !== "all" && r.teamId !== teamFilter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.teamName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return sortRows(list, sort, (r, key) => {
      switch (key) {
        case "name":
          return r.name;
        case "teamName":
          return r.teamName;
        case "matchesPlayed":
          return r.matchesPlayed;
        case "goals":
          return r.goals;
        case "assists":
          return r.assists;
        case "contributions":
          return r.contributions;
        case "yellowCards":
          return r.yellowCards;
        case "redCards":
          return r.redCards;
        case "netScore":
          return r.netScore;
      }
    });
  }, [allPlayers, teamFilter, search, sort]);

  const chartData = useMemo(() => {
    if (chartMode === "teams") {
      const base =
        teamFilter === "all"
          ? teamSummary
          : teamSummary.filter((t) => t.teamId === teamFilter);
      return base.slice(0, 10).map((t) => ({
        label: shortLabel(t.teamName, 14),
        fullName: t.teamName,
        subtitle: `${t.playersCount} oýunçy`,
        goals: t.goals,
        assists: t.assists,
        contributions: t.contributions,
        yellowCards: t.yellowCards,
        redCards: t.redCards,
      }));
    }

    const base = allPlayers
      .filter((r) => teamFilter === "all" || r.teamId === teamFilter)
      .slice()
      .sort((a, b) => {
        if (b.contributions !== a.contributions) return b.contributions - a.contributions;
        if (b.goals !== a.goals) return b.goals - a.goals;
        return b.assists - a.assists;
      })
      .slice(0, 10);

    return base.map((p) => ({
      label: shortLabel(p.name, 14),
      fullName: p.name,
      subtitle: p.teamName,
      goals: p.goals,
      assists: p.assists,
      contributions: p.contributions,
      yellowCards: p.yellowCards,
      redCards: p.redCards,
    }));
  }, [chartMode, teamFilter, teamSummary, allPlayers]);

  const totals = useMemo(() => {
    return filteredPlayers.reduce(
      (acc, r) => ({
        goals: acc.goals + r.goals,
        assists: acc.assists + r.assists,
        yellowCards: acc.yellowCards + r.yellowCards,
        redCards: acc.redCards + r.redCards,
      }),
      { goals: 0, assists: 0, yellowCards: 0, redCards: 0 },
    );
  }, [filteredPlayers]);

  if (loading) {
    return (
      <Card>
        <CardContent className="p-8 text-sm text-muted-foreground">
          Oýunçylaryň gol we kartoçka statistikasy ýüklenýär…
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Recharts Visual Chart: Top Scorers & Assist Leaders Across All Tournament Teams */}
      <Card>
        <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-border/50">
          <div>
            <CardTitle className="text-base font-semibold">
              Ähli komandalar boýunça bombardirler we pas liderleri
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Turnir oýunlaryndaky gollaryň we netijeli paslaryň deňeşdirmesi.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border/75 bg-muted/40 p-0.5">
              <Button
                type="button"
                size="sm"
                variant={chartMode === "players" ? "default" : "ghost"}
                className="h-7 px-3 text-xs"
                onClick={() => setChartMode("players")}
              >
                Oýunçylar (Top 10)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={chartMode === "teams" ? "default" : "ghost"}
                className="h-7 px-3 text-xs"
                onClick={() => setChartMode("teams")}
              >
                Komandalar boýunça
              </Button>
            </div>

            <Select value={teamFilter} onValueChange={setTeamFilter}>
              <SelectTrigger className="w-44 h-8 text-xs bg-background">
                <SelectValue placeholder="Komanda saýlaň" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Ähli komandalar</SelectItem>
                {availableTeams.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          {chartData.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Saýlanan süzgüç boýunça gol ýa-da pas statistikasy entäk ýok.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 20 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" vertical={false} />
                  <XAxis
                    dataKey="label"
                    interval={0}
                    angle={-16}
                    textAnchor="end"
                    height={52}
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
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0]?.payload;
                      if (!item) return null;
                      return (
                        <div className="rounded-lg border border-border/80 bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-sm space-y-1.5">
                          <div>
                            <div className="font-semibold text-sm">{item.fullName}</div>
                            <div className="text-muted-foreground">{item.subtitle}</div>
                          </div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1 border-t border-border/60 tabular-nums">
                            <span className="text-muted-foreground">Gollar:</span>
                            <span className="font-mono font-semibold text-right text-emerald-700 dark:text-emerald-400">
                              {item.goals}
                            </span>
                            <span className="text-muted-foreground">Paslar:</span>
                            <span className="font-mono font-semibold text-right text-amber-600 dark:text-amber-400">
                              {item.assists}
                            </span>
                            <span className="text-muted-foreground">Jemi (G+P):</span>
                            <span className="font-mono font-semibold text-right">{item.contributions}</span>
                            <span className="text-muted-foreground">Sary / Gyzyl kart:</span>
                            <span className="font-mono font-medium text-right">
                              {item.yellowCards} / {item.redCards}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    height={30}
                    wrapperStyle={{ fontSize: "12px" }}
                  />
                  <Bar
                    name="Gollar"
                    dataKey="goals"
                    fill="#047857"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    name="Paslar (Assist)"
                    dataKey="assists"
                    fill="#D97706"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sortable Leaderboard Table: Goals, Assists, Yellow/Red Cards */}
      <Card>
        <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-border/50">
          <div>
            <CardTitle className="text-base font-semibold">
              Gollary we sary/gyzyl kartoçkalary boýunça iň oňat oýunçylar
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Umumy baha = 3×Gol + 2×Pas − Sary kartoçka − 3×Gyzyl kartoçka. Sütüne basyp tertipläň.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3.5 text-xs text-muted-foreground tabular-nums">
              <span>
                Gol: <strong className="font-mono text-foreground">{totals.goals}</strong>
              </span>
              <span>
                Pas: <strong className="font-mono text-foreground">{totals.assists}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-2 h-3 rounded-[2px] bg-amber-400 border border-amber-600/40" aria-hidden="true" />
                <strong className="font-mono text-foreground">{totals.yellowCards}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-2 h-3 rounded-[2px] bg-red-600 border border-red-800/40" aria-hidden="true" />
                <strong className="font-mono text-foreground">{totals.redCards}</strong>
              </span>
            </div>

            <div className="relative w-52">
              <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Oýunçy ýa komanda gözle..."
                className="pl-8 h-8 text-xs bg-background"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {filteredPlayers.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                Saýlanan şertler boýunça oýunçy statistikasy tapylmady.
              </p>
              {(search || teamFilter !== "all") && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setTeamFilter("all");
                  }}
                >
                  Süzgüji arassala
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/60">
                  <TableHead className="w-11 pl-5">#</TableHead>
                  <SortableHead
                    label="Oýunçy"
                    sortKey="name"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label="Komanda"
                    sortKey="teamName"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label="Oýun"
                    sortKey="matchesPlayed"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead
                    label="Gollar"
                    sortKey="goals"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead
                    label="Paslar"
                    sortKey="assists"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead
                    label="G+P"
                    sortKey="contributions"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead
                    label="Sary kart"
                    sortKey="yellowCards"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead
                    label="Gyzyl kart"
                    sortKey="redCards"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="center"
                  />
                  <SortableHead
                    label="Umumy baha"
                    sortKey="netScore"
                    sort={sort}
                    onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))}
                    align="right"
                  />
                  <TableHead className="w-4 pr-3" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlayers.map((row: PlayerLeaderboardRow, idx: number) => (
                  <TableRow key={row.key} className="hover:bg-muted/35 border-border/50">
                    <TableCell className="pl-5 py-2.5 font-mono text-xs tabular-nums">
                      <span className={idx === 0 ? "font-bold text-primary" : "text-muted-foreground"}>
                        {idx + 1}
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 font-medium">
                      {row.playerId ? (
                        <Link to={`/players/${row.playerId}`} className="hover:text-primary transition-colors">
                          {row.name}
                        </Link>
                      ) : (
                        <span>{row.name}</span>
                      )}
                    </TableCell>
                    <TableCell className="py-2.5 text-muted-foreground">
                      {row.teamId ? (
                        <Link to={`/teams/${row.teamId}`} className="hover:text-primary transition-colors">
                          {row.teamName}
                        </Link>
                      ) : (
                        row.teamName
                      )}
                    </TableCell>
                    <TableCell className="py-2.5 text-center font-mono tabular-nums text-muted-foreground">
                      {row.matchesPlayed}
                    </TableCell>
                    <TableCell className="py-2.5 text-center font-mono font-semibold text-primary tabular-nums">
                      {row.goals}
                    </TableCell>
                    <TableCell className="py-2.5 text-center font-mono font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                      {row.assists}
                    </TableCell>
                    <TableCell className="py-2.5 text-center font-mono tabular-nums">
                      {row.contributions}
                    </TableCell>
                    <TableCell className="py-2.5 text-center font-mono text-xs tabular-nums">
                      <span className="inline-flex items-center justify-center gap-1.5">
                        <span
                          className={`inline-block w-2 h-3 rounded-[2px] border ${
                            row.yellowCards > 0
                              ? "bg-amber-400 border-amber-600/50"
                              : "bg-muted border-border"
                          }`}
                          aria-hidden="true"
                        />
                        <span className={row.yellowCards > 0 ? "font-medium text-foreground" : "text-muted-foreground"}>
                          {row.yellowCards}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 text-center font-mono text-xs tabular-nums">
                      <span className="inline-flex items-center justify-center gap-1.5">
                        <span
                          className={`inline-block w-2 h-3 rounded-[2px] border ${
                            row.redCards > 0
                              ? "bg-red-600 border-red-800/60"
                              : "bg-muted border-border"
                          }`}
                          aria-hidden="true"
                        />
                        <span className={row.redCards > 0 ? "font-medium text-destructive" : "text-muted-foreground"}>
                          {row.redCards}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-mono font-semibold tabular-nums">
                      {row.netScore > 0 ? `+${row.netScore}` : row.netScore}
                    </TableCell>
                    <TableCell className="w-4 pr-3" />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
