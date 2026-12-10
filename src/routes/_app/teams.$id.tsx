import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SPORT_LABELS } from "@/lib/sports";
import { computeStandings, type MatchLite } from "@/lib/standings";
import { ArrowLeft } from "lucide-react";



function TeamProfile() {
  const { id } = useParams();
  const [team, setTeam] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      const { data: t } = await db.from("teams").select("*").eq("id", id).maybeSingle();
      setTeam(t);
      const { data: pls } = await db
        .from("team_players")
        .select("*")
        .eq("team_id", id)
        .order("jersey_number", { ascending: true });
      setPlayers(pls ?? []);
      const { data: m } = await db
        .from("matches")
        .select("*")
        .or(`team1_id.eq.${id},team2_id.eq.${id}`)
        .order("match_date", { ascending: false });
      setMatches((m ?? []) as MatchLite[]);
      const { data: allTeams } = await db.from("teams").select("id,name");
      const map: Record<string, string> = {};
      (allTeams ?? []).forEach((x: any) => (map[x.id] = x.name));
      setTeamNames(map);
    })();
  }, [id]);

  if (!team) return <div className="p-10 text-muted-foreground">Ýüklenýär...</div>;

  const completed = matches.filter((m) => m.status === "completed");
  const wins = completed.filter((m) =>
    m.team1_id === id ? (m.score1 ?? 0) > (m.score2 ?? 0) : (m.score2 ?? 0) > (m.score1 ?? 0),
  ).length;
  const losses = completed.length - wins;

  // sport-wide standings
  const standings = computeStandings(team.sport, matches, (i) => teamNames[i] ?? "—");
  const myRank = standings.findIndex((s) => s.id === id) + 1;

  return (
    <div className="p-10 space-y-6 max-w-5xl">
      <Link to="/teams" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Komandalara dolan
      </Link>

      <Card>
        <CardHeader className="flex flex-row items-start gap-4">
          {team.logo_url ? (
            <img src={team.logo_url} alt={team.name} className="size-20 rounded-xl object-cover border" />
          ) : (
            <div className="size-20 rounded-xl bg-muted grid place-items-center text-xl font-bold">
              {team.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="flex-1">
            <CardTitle className="text-3xl">{team.name}</CardTitle>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant="secondary">{SPORT_LABELS[team.sport]}</Badge>
              {team.coach_name && <Badge variant="outline">Trener: {team.coach_name}</Badge>}
              <Badge variant="outline">{players.length} oýunçy</Badge>
              {myRank > 0 && <Badge>Liga #{myRank}</Badge>}
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Oýun" value={completed.length} />
        <StatCard label="Ýeňiş" value={wins} />
        <StatCard label="Utulma" value={losses} />
        <StatCard label="Reýting" value={myRank || "—"} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Oýunçylar</CardTitle>
        </CardHeader>
        <CardContent>
          {players.length === 0 ? (
            <p className="text-sm text-muted-foreground">Oýunçy ýok.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">№</TableHead>
                  <TableHead>Ady</TableHead>
                  <TableHead>Topar</TableHead>
                  <TableHead>Pozisiýa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {players.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.jersey_number ?? "-"}</TableCell>
                    <TableCell>
                      <Link
                        to={`/players/${p.id}`}
                        className="font-medium hover:underline"
                      >
                        {p.full_name}
                      </Link>
                    </TableCell>
                    <TableCell>{p.group_name ?? "-"}</TableCell>
                    <TableCell>{p.position ?? "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Oýunlaryň taryhy</CardTitle>
        </CardHeader>
        <CardContent>
          {matches.length === 0 ? (
            <p className="text-sm text-muted-foreground">Oýun ýok.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sene</TableHead>
                  <TableHead>Garşydaş</TableHead>
                  <TableHead>Hasap</TableHead>
                  <TableHead>Ýagdaý</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matches.map((m: any) => {
                  const opp = m.team1_id === id ? m.team2_id : m.team1_id;
                  const mine = m.team1_id === id ? m.score1 : m.score2;
                  const theirs = m.team1_id === id ? m.score2 : m.score1;
                  return (
                    <TableRow key={m.id}>
                      <TableCell>{m.match_date}</TableCell>
                      <TableCell>{teamNames[opp] ?? "—"}</TableCell>
                      <TableCell className="font-medium">
                        {m.status === "completed" ? `${mine ?? 0} : ${theirs ?? 0}` : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.status === "completed" ? "default" : "outline"}>
                          {m.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="text-3xl font-bold mt-1">{value}</div>
      </CardContent>
    </Card>
  );
}


export default TeamProfile;
