import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SPORT_LABELS } from "@/lib/sports";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowLeft, Star } from "lucide-react";

function PlayerProfile() {
  const { id } = useParams();
  const [player, setPlayer] = useState<any>(null);
  const [kind, setKind] = useState<"team" | "individual" | null>(null);
  const [team, setTeam] = useState<any>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [nameLookup, setNameLookup] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: tp } = await db.from("team_players").select("*").eq("id", id).maybeSingle();
      if (tp) {
        setPlayer(tp);
        setKind("team");
        const [tRes, mRes, allTeamsRes] = await Promise.all([
          db.from("teams").select("*").eq("id", tp.team_id).maybeSingle(),
          db
            .from("matches")
            .select("*")
            .or(`team1_id.eq.${tp.team_id},team2_id.eq.${tp.team_id}`)
            .order("match_date", { ascending: false }),
          db.from("teams").select("id,name"),
        ]);
        setTeam(tRes.data);
        const playerSport = tp.sport || tRes.data?.sport;
        const allM = mRes.data ?? [];
        setMatches(
          playerSport
            ? allM.filter((m: any) => m.sport === playerSport)
            : allM,
        );
        const map: Record<string, string> = {};
        (allTeamsRes.data ?? []).forEach((x: any) => (map[x.id] = x.name));
        setNameLookup(map);
        return;
      }
      const { data: ir } = await db.from("individual_registrations").select("*").eq("id", id).maybeSingle();
      if (ir) {
        setPlayer(ir);
        setKind("individual");
        const { data: m } = await db
          .from("matches")
          .select("*")
          .or(`player1_id.eq.${id},player2_id.eq.${id}`)
          .order("match_date", { ascending: false });
        setMatches(m ?? []);
        const { data: regs } = await db.from("individual_registrations").select("id,full_name");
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

  const playerSport = player.sport || team?.sport;
  const displayRating = (player.rating ?? 1000) + wins * 15 - losses * 6;

  return (
    <div className="p-6 lg:p-10 max-w-5xl space-y-6">
      <Link
        to="/players"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Oýunçylara dolan
      </Link>

      <Card>
        <CardHeader className="flex flex-row items-start gap-4">
          {player.photo_url ? (
            <img
              src={player.photo_url}
              alt={player.full_name}
              className="size-20 rounded-full object-cover border"
            />
          ) : (
            <div className="size-20 rounded-full bg-primary/10 text-primary grid place-items-center text-xl font-bold">
              {player.full_name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <CardTitle className="text-3xl">{player.full_name}</CardTitle>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {playerSport && <span>{SPORT_LABELS[playerSport] ?? playerSport}</span>}
              {kind === "team" && team && (
                <>
                  <span>·</span>
                  <Link to={`/teams/${team.id}`} className="text-primary font-medium hover:underline">
                    {team.name}
                  </Link>
                </>
              )}
              {player.jersey_number != null && (
                <>
                  <span>·</span>
                  <span className="font-mono">№ {player.jersey_number}</span>
                </>
              )}
              {player.position && (
                <>
                  <span>·</span>
                  <span>{player.position}</span>
                </>
              )}
              {player.group_name && (
                <>
                  <span>·</span>
                  <span>Topar: {player.group_name}</span>
                </>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Oýun" value={completed.length} />
        <StatCard label="Ýeňiş" value={wins} />
        <StatCard label="Utulma" value={losses} />
        <StatCard label="Reýting" value={displayRating} highlight />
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
                  <TableHead>Möwsüm</TableHead>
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
                      <TableCell className="font-mono text-xs">{m.season ?? "2025/2026"}</TableCell>
                      <TableCell className="font-mono">{m.match_date}</TableCell>
                      <TableCell>{nameLookup[oppId] ?? "—"}</TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        {m.status === "completed" ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {m.status === "completed" ? "Tamamlandy" : "Meýilleşdirilen"}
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

function StatCard({ label, value, highlight }: { label: string; value: number | string; highlight?: boolean }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <div className={`text-3xl font-bold mt-1 tabular-nums flex items-center gap-1.5 ${highlight ? "text-primary" : ""}`}>
          {highlight && <Star className="size-5 text-gold" />}
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

export default PlayerProfile;
