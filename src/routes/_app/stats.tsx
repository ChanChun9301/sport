import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { SPORT_LABELS, TEAM_SPORTS } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import { computeStandings, computeTopScorers, type MatchLite } from "@/lib/standings";
import {
  Tabs, TabsList, TabsTrigger, TabsContent,
} from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart3, Medal, Trophy, Activity, Target } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";



function StatsPage() {
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [teams, setTeams] = useState<Record<string, string>>({});
  const [players, setPlayers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [m, t, p] = await Promise.all([
        db.from("matches").select("id,sport,status,team1_id,team2_id,player1_id,player2_id,score1,score2,details"),
        db.from("teams").select("id,name"),
        db.from("individual_registrations").select("id,full_name"),
      ]);
      if (m.data) setMatches(m.data as any);
      if (t.data) setTeams(Object.fromEntries(t.data.map((x: any) => [x.id, x.name])));
      if (p.data) setPlayers(Object.fromEntries(p.data.map((x: any) => [x.id, x.full_name])));
      setLoading(false);
    })();
  }, []);

  const completed = matches.filter(m => m.status === "completed");
  const totalGoals = completed
    .filter(m => m.sport === "mini_futbol")
    .reduce((s, m) => s + (m.score1 ?? 0) + (m.score2 ?? 0), 0);

  return (
    <div className="p-10 space-y-6">
      <div>
        <h1 className="text-4xl font-bold tracking-tight flex items-center gap-3">
          <BarChart3 className="size-8 text-primary" />
          Statistika
        </h1>
        <p className="text-muted-foreground mt-2">Liganyň turnir tablisasy we görkezijiler.</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Kpi icon={Activity} label="Geçirilen oýunlar" value={completed.length} />
        <Kpi icon={Trophy} label="Meýilleşdirilen" value={matches.length - completed.length} />
        <Kpi icon={Target} label="Jemi gollar (mini-futbol)" value={totalGoals} />
        <Kpi icon={Medal} label="Sport görnüşleri" value={Object.keys(SPORT_LABELS).length} />
      </div>

      <Tabs defaultValue="voleybol">
        <TabsList className="grid grid-cols-5 w-full">
          {Object.entries(SPORT_LABELS).map(([k, v]) => (
            <TabsTrigger key={k} value={k}>{v}</TabsTrigger>
          ))}
        </TabsList>

        {Object.keys(SPORT_LABELS).map((sport) => (
          <TabsContent key={sport} value={sport} className="space-y-6 mt-6">
            <SportSection
              sport={sport as SportKind}
              matches={matches}
              teams={teams}
              players={players}
              loading={loading}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function SportSection({ sport, matches, teams, players, loading }: {
  sport: SportKind; matches: MatchLite[]; teams: Record<string, string>; players: Record<string, string>; loading: boolean;
}) {
  const isTeam = (TEAM_SPORTS as readonly string[]).includes(sport);
  const lookup = (id: string) => (isTeam ? teams[id] : players[id]) ?? "—";
  const standings = useMemo(() => computeStandings(sport, matches, lookup), [sport, matches, teams, players]);
  const scorers = useMemo(() => computeTopScorers(matches, (id) => teams[id] ?? "—"), [matches, teams]);

  if (loading) return <div className="text-sm text-muted-foreground">Ýüklenýär…</div>;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-primary" />
            Turnir tablisasy — {SPORT_LABELS[sport]}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {standings.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Maglumat ýok</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>{isTeam ? "Komanda" : "Oýunçy"}</TableHead>
                  <TableHead className="text-center">O</TableHead>
                  <TableHead className="text-center">Ý</TableHead>
                  {sport === "mini_futbol" && <TableHead className="text-center">D</TableHead>}
                  {(sport === "kusht" || sport === "shashka") && <TableHead className="text-center">D</TableHead>}
                  <TableHead className="text-center">Ý-ş</TableHead>
                  {sport === "voleybol" && <>
                    <TableHead className="text-center">SF</TableHead>
                    <TableHead className="text-center">SG</TableHead>
                  </>}
                  {sport === "mini_futbol" && <>
                    <TableHead className="text-center">GA</TableHead>
                    <TableHead className="text-center">GG</TableHead>
                  </>}
                  <TableHead className="text-center">Tap</TableHead>
                  {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && (
                    <TableHead className="text-center">Ý%</TableHead>
                  )}
                  <TableHead className="text-center font-bold">Utuk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {standings.map((row, i) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Badge variant={i < 3 ? "default" : "outline"} className="font-mono">{i + 1}</Badge>
                    </TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-center">{row.played}</TableCell>
                    <TableCell className="text-center">{row.wins}</TableCell>
                    {(sport === "mini_futbol" || sport === "kusht" || sport === "shashka") && (
                      <TableCell className="text-center">{row.draws}</TableCell>
                    )}
                    <TableCell className="text-center">{row.losses}</TableCell>
                    {sport === "voleybol" && <>
                      <TableCell className="text-center">{row.setsFor ?? 0}</TableCell>
                      <TableCell className="text-center">{row.setsAgainst ?? 0}</TableCell>
                    </>}
                    {sport === "mini_futbol" && <>
                      <TableCell className="text-center">{row.goalsFor ?? 0}</TableCell>
                      <TableCell className="text-center">{row.goalsAgainst ?? 0}</TableCell>
                    </>}
                    <TableCell className="text-center font-mono">{row.diff > 0 ? `+${row.diff}` : row.diff}</TableCell>
                    {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && (
                      <TableCell className="text-center font-mono">{row.winRate}%</TableCell>
                    )}
                    <TableCell className="text-center font-bold text-primary">{row.points}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="mt-3 text-xs text-muted-foreground">
            O — oýunlar · Ý — ýeňiş · D — deňlik · Ý-ş — ýeňliş ·
            {sport === "voleybol" && " SF/SG — gazanan/giren setler · "}
            {sport === "mini_futbol" && " GA/GG — gazanan/giren gollar · "}
            Tap — tapawut · {(sport === "shashka" || sport === "kusht" || sport === "stol_tennis") && "Ý% — ýeňiş göterimi · "}Utuk — jemi
            {sport === "shashka" || sport === "kusht" ? " (Ýeňiş 1 · Deňlik 0.5 · Utulma 0)" : ""}
            {sport === "stol_tennis" ? " (Ýeňiş 1 · Utulma 0)" : ""}
          </div>
        </CardContent>
      </Card>

      {standings.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Utuk paýlanyşy</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={standings.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" className="text-xs" />
                  <YAxis className="text-xs" />
                  <Tooltip />
                  <Bar dataKey="points" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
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
                    <TableCell><Badge variant={i < 3 ? "default" : "outline"}>{i + 1}</Badge></TableCell>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.team}</TableCell>
                    <TableCell className="text-center font-bold">{s.goals}</TableCell>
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
          <div className="rounded-xl bg-primary/10 p-3"><Icon className="size-5 text-primary" /></div>
          <div>
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-2xl font-bold">{value}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}


export default StatsPage;
