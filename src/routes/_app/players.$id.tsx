import { Link, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { SPORT_LABELS } from "@/lib/sports";
import { useSeasons } from "@/lib/use-seasons";
import { PlayerFormDialog } from "@/routes/_app/teams";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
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
  Archive,
  ArrowLeft,
  Calendar,
  GraduationCap,
  Pencil,
  Phone,
  RotateCcw,
  Ruler,
  Scale,
  Star,
  UserCheck,
} from "lucide-react";

type PlayerMatchSortKey = "season" | "match_date" | "opponent" | "score" | "status";

function PlayerProfile() {
  const { id } = useParams();
  const { role } = useAuth();
  const { currentSeason } = useSeasons();
  const [player, setPlayer] = useState<any>(null);
  const [kind, setKind] = useState<"team" | "individual" | null>(null);
  const [team, setTeam] = useState<any>(null);
  const [allTeams, setAllTeams] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [nameLookup, setNameLookup] = useState<Record<string, string>>({});
  const [matchSort, setMatchSort] = useState<SortState<PlayerMatchSortKey> | null>({
    key: "match_date",
    dir: "desc",
  });
  const [editOpen, setEditOpen] = useState(false);

  const canManage = role === "admin" || role === "coach";

  async function load() {
    if (!id) return;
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
        db.from("teams").select("*").order("name"),
      ]);
      setTeam(tRes.data);
      setAllTeams(allTeamsRes.data ?? []);
      const playerSport = tp.sport || tRes.data?.sport;
      const allM = mRes.data ?? [];
      setMatches(
        playerSport ? allM.filter((m: any) => m.sport === playerSport) : allM,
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
  }

  useEffect(() => {
    load();
    const off = db.subscribe(["team_players", "teams", "matches"], () => load());
    return off;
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
  const isFormer = kind === "team" && player.status === "former";

  const getOpponentLabel = (m: any) => {
    if (kind === "team") {
      if (m.team1_id === player?.team_id) {
        return nameLookup[m.team2_id] ?? m.details?.custom_team2_name ?? "—";
      }
      return nameLookup[m.team1_id] ?? m.details?.custom_team1_name ?? "—";
    }
    const oppId = m.player1_id === id ? m.player2_id : m.player1_id;
    return nameLookup[oppId] ?? "—";
  };

  const sortedMatches = useMemo(
    () =>
      sortRows(matches, matchSort, (m: any, key) => {
        switch (key) {
          case "season":
            return m.season ?? currentSeason;
          case "match_date":
            return m.match_date ?? "";
          case "opponent":
            return getOpponentLabel(m);
          case "score":
            return m.status === "completed" ? (m.score1 ?? 0) - (m.score2 ?? 0) : -9999;
          case "status":
            return m.status;
        }
      }),
    [matches, matchSort, currentSeason, nameLookup, kind, player?.team_id, id],
  );

  async function toggleStatus() {
    if (!player || kind !== "team") return;
    const next = isFormer ? "active" : "former";
    const { error } = await db
      .from("team_players")
      .update({
        status: next,
        left_season: next === "former" ? player.left_season || currentSeason : null,
      })
      .eq("id", player.id);
    if (error) return toast.error(error.message);
    toast.success(
      next === "former"
        ? "Oýunçy öňki oýunçylaryň sanawyna geçirildi"
        : "Oýunçy häzirki düzüme gaýtaryldy",
    );
    load();
  }

  return (
    <div className="p-6 lg:p-10 max-w-5xl space-y-6">
      <Link
        to="/players"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Oýunçylara dolan
      </Link>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {player.photo_url ? (
              <img
                src={player.photo_url}
                alt={player.full_name}
                className="size-24 rounded-full object-cover border-2 border-primary/30 shrink-0"
              />
            ) : (
              <div className="size-24 rounded-full bg-primary/10 text-primary grid place-items-center text-2xl font-bold shrink-0">
                {player.full_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-3xl">{player.full_name}</CardTitle>
                {kind === "team" && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                      isFormer
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                        : "bg-primary/10 text-primary border border-primary/25"
                    }`}
                  >
                    {isFormer ? (
                      <>
                        <Archive className="size-3" /> Öňki oýunçy
                      </>
                    ) : (
                      <>
                        <UserCheck className="size-3" /> Häzirki oýunçy
                      </>
                    )}
                  </span>
                )}
              </div>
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
              {player.bio && (
                <p className="mt-2.5 text-sm text-foreground/85 max-w-2xl leading-relaxed">
                  {player.bio}
                </p>
              )}
            </div>
          </div>

          {canManage && kind === "team" && team && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditOpen(true)}>
                <Pencil className="size-3.5" /> Maglumatlary üýtget
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void toggleStatus()}>
                {isFormer ? (
                  <>
                    <RotateCcw className="size-3.5 text-primary" /> Häzirki düzüme gaýtar
                  </>
                ) : (
                  <>
                    <Archive className="size-3.5 text-amber-600" /> Öňki oýunça geçir
                  </>
                )}
              </Button>
            </div>
          )}
        </CardHeader>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Oýun" value={completed.length} />
        <StatCard label="Ýeňiş" value={wins} />
        <StatCard label="Utulma" value={losses} />
        <StatCard label="Reýting" value={displayRating} highlight />
      </div>

      {kind === "team" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Şahsy maglumatlar we Sport taryhy</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <DetailField icon={GraduationCap} label="Fakultet / Topar" value={[player.faculty, player.group_name].filter(Boolean).join(" · ") || "—"} />
            <DetailField icon={Calendar} label="Doglan ýyly" value={player.birth_year ? `${player.birth_year}` : "—"} />
            <DetailField icon={Ruler} label="Boýy" value={player.height_cm ? `${player.height_cm} sm` : "—"} />
            <DetailField icon={Scale} label="Agramy" value={player.weight_kg ? `${player.weight_kg} kg` : "—"} />
            <DetailField icon={Phone} label="Telefon" value={player.phone || "—"} />
            <DetailField
              icon={Calendar}
              label={isFormer ? "Oýnan we çykan möwsümi" : "Oýnan möwsümleri"}
              value={
                isFormer
                  ? [player.seasons_played, player.left_season ? `Çykdy: ${player.left_season}` : null]
                      .filter(Boolean)
                      .join(" · ") || "—"
                  : player.seasons_played || "2025/2026"
              }
            />
          </CardContent>
        </Card>
      )}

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
                  <SortableHead
                    label="Möwsüm"
                    sortKey="season"
                    sort={matchSort}
                    onSort={(k) => setMatchSort((p) => toggleSort(p, k, "desc"))}
                  />
                  <SortableHead
                    label="Sene"
                    sortKey="match_date"
                    sort={matchSort}
                    onSort={(k) => setMatchSort((p) => toggleSort(p, k, "desc"))}
                  />
                  <SortableHead
                    label="Garşydaş"
                    sortKey="opponent"
                    sort={matchSort}
                    onSort={(k) => setMatchSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label="Hasap"
                    sortKey="score"
                    sort={matchSort}
                    onSort={(k) => setMatchSort((p) => toggleSort(p, k, "desc"))}
                  />
                  <SortableHead
                    label="Ýagdaý"
                    sortKey="status"
                    sort={matchSort}
                    onSort={(k) => setMatchSort((p) => toggleSort(p, k))}
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedMatches.map((m: any) => {
                  const isHoliday = m.details?.stage === "holiday";
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-mono text-xs">{m.season ?? currentSeason}</TableCell>
                      <TableCell className="font-mono">{m.match_date}</TableCell>
                      <TableCell>
                        <div>{getOpponentLabel(m)}</div>
                        {isHoliday && (
                          <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {m.details?.holiday_name || "Baýramçylyk oýny"}
                          </span>
                        )}
                      </TableCell>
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

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        {editOpen && team && kind === "team" && (
          <PlayerFormDialog
            team={team}
            teams={allTeams}
            existing={player}
            onSaved={() => {
              setEditOpen(false);
              load();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function DetailField({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-muted/20 p-3.5 flex items-start gap-3">
      <div className="size-8 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0 mt-0.5">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold mt-0.5 break-words">{value}</div>
      </div>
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
