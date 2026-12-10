import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SPORT_LABELS } from "@/lib/sports";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowLeft } from "lucide-react";



function PlayerProfile() {
  const { id } = useParams();
  const [player, setPlayer] = useState<any>(null);
  const [kind, setKind] = useState<"team" | "individual" | null>(null);
  const [team, setTeam] = useState<any>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [nameLookup, setNameLookup] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      const { data: tp } = await db
        .from("team_players")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (tp) {
        setPlayer(tp);
        setKind("team");
        const { data: t } = await db
          .from("teams")
          .select("*")
          .eq("id", tp.team_id)
          .maybeSingle();
        setTeam(t);
        const { data: m } = await db
          .from("matches")
          .select("*")
          .or(`team1_id.eq.${tp.team_id},team2_id.eq.${tp.team_id}`)
          .order("match_date", { ascending: false });
        setMatches(m ?? []);
        const { data: allTeams } = await db.from("teams").select("id,name");
        const map: Record<string, string> = {};
        (allTeams ?? []).forEach((x: any) => (map[x.id] = x.name));
        setNameLookup(map);
        return;
      }
      const { data: ir } = await db
        .from("individual_registrations")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (ir) {
        setPlayer(ir);
        setKind("individual");
        const { data: m } = await db
          .from("matches")
          .select("*")
          .or(`player1_id.eq.${id},player2_id.eq.${id}`)
          .order("match_date", { ascending: false });
        setMatches(m ?? []);
        const { data: regs } = await db
          .from("individual_registrations")
          .select("id,full_name");
        const map: Record<string, string> = {};
        (regs ?? []).forEach((x: any) => (map[x.id] = x.full_name));
        setNameLookup(map);
      }
    })();
  }, [id]);

  if (!player) return <div className="p-10 text-muted-foreground">Ýüklenýär...</div>;

  const completed = matches.filter((m) => m.status === "completed");
  let wins = 0;
  let losses = 0;
  if (kind === "team") {
    completed.forEach((m) => {
      const mine = m.team1_id === player.team_id ? m.score1 : m.score2;
      const theirs = m.team1_id === player.team_id ? m.score2 : m.score1;
      if ((mine ?? 0) > (theirs ?? 0)) wins++;
      else losses++;
    });
  } else {
    completed.forEach((m) => {
      const mine = m.player1_id === id ? m.score1 : m.score2;
      const theirs = m.player1_id === id ? m.score2 : m.score1;
      if ((mine ?? 0) > (theirs ?? 0)) wins++;
      else losses++;
    });
  }

  return (
    <div className="p-10 max-w-5xl space-y-6">
      <Link to="/players" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Yza
      </Link>

      <Card>
        <CardHeader className="flex flex-row items-start gap-4">
          {player.photo_url ? (
            <img src={player.photo_url} alt={player.full_name} className="size-20 rounded-full object-cover border" />
          ) : (
            <div className="size-20 rounded-full bg-muted grid place-items-center text-xl font-bold">
              {player.full_name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="flex-1">
            <CardTitle className="text-3xl">{player.full_name}</CardTitle>
            <div className="mt-2 flex flex-wrap gap-2">
              {kind === "team" && team && (
                <>
                  <Badge variant="secondary">{SPORT_LABELS[team.sport]}</Badge>
                  <Link to={`/teams/${team.id}`}>
                    <Badge variant="outline">Komanda: {team.name}</Badge>
                  </Link>
                  {player.jersey_number && <Badge>№ {player.jersey_number}</Badge>}
                  {player.position && <Badge variant="outline">{player.position}</Badge>}
                  {player.group_name && <Badge variant="outline">Topar: {player.group_name}</Badge>}
                </>
              )}
              {kind === "individual" && (
                <Badge variant="secondary">{SPORT_LABELS[player.sport]}</Badge>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Oýun" value={completed.length} />
        <StatCard label="Ýeňiş" value={wins} />
        <StatCard label="Utulma" value={losses} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Oýunlary</CardTitle>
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
                  const oppId =
                    kind === "team"
                      ? m.team1_id === player.team_id
                        ? m.team2_id
                        : m.team1_id
                      : m.player1_id === id
                        ? m.player2_id
                        : m.player1_id;
                  return (
                    <TableRow key={m.id}>
                      <TableCell>{m.match_date}</TableCell>
                      <TableCell>{nameLookup[oppId] ?? "—"}</TableCell>
                      <TableCell className="font-medium">
                        {m.status === "completed"
                          ? `${m.score1 ?? 0} : ${m.score2 ?? 0}`
                          : "—"}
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


export default PlayerProfile;
