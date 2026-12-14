import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import {
  ALL_SPORTS,
  SPORT_LABELS,
  formatMatchParticipantsTitle,
  getMatchParticipants,
  getMatchSportLabel,
  teamParticipatesIn,
} from "@/lib/sports";
import { useSeasons } from "@/lib/use-seasons";
import { computeOverallTeamStats, type MatchLite } from "@/lib/standings";
import { TeamFormDialog, PlayerFormDialog, type TeamPlayer } from "@/routes/_app/teams";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { Archive, ArrowLeft, Pencil, Plus, RotateCcw, Star, Trash2, UserCheck } from "lucide-react";

type RosterSortKey = "jersey" | "name" | "sport" | "faculty" | "period" | "rating";
type MatchSortKey = "season" | "match_date" | "sport" | "opponent" | "score" | "status";

function TeamProfile() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, role } = useAuth();
  const { seasonNames, currentSeason } = useSeasons();
  const [team, setTeam] = useState<any>(null);
  const [players, setPlayers] = useState<TeamPlayer[]>([]);
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [rosterTab, setRosterTab] = useState<"active" | "former">(
    searchParams.get("roster") === "former" ? "former" : "active",
  );
  const [rosterSort, setRosterSort] = useState<SortState<RosterSortKey> | null>({
    key: "rating",
    dir: "desc",
  });
  const [matchSort, setMatchSort] = useState<SortState<MatchSortKey> | null>({
    key: "match_date",
    dir: "desc",
  });
  const [editOpen, setEditOpen] = useState(false);
  const [playerDialog, setPlayerDialog] = useState<{ player?: TeamPlayer } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  async function load() {
    if (!id) return;
    const [tRes, pRes, mRes, allTRes] = await Promise.all([
      db.from("teams").select("*").eq("id", id).maybeSingle(),
      db.from("team_players").select("*").eq("team_id", id).order("rating", { ascending: false }),
      db.from("matches").select("*").order("match_date", { ascending: false }),
      db.from("teams").select("id,name"),
    ]);
    setTeam(tRes.data);
    setPlayers((pRes.data as TeamPlayer[]) ?? []);
    const allMatches = (mRes.data ?? []) as MatchLite[];
    const related = allMatches.filter(
      (m) =>
        m.team1_id === id ||
        m.team2_id === id ||
        getMatchParticipants(m).some((p) => p.team_id === id || p.ref_id === id),
    );
    setMatches(related);
    const map: Record<string, string> = {};
    (allTRes.data ?? []).forEach((x: any) => (map[x.id] = x.name));
    setTeamNames(map);
  }

  useEffect(() => {
    load();
    const off = db.subscribe(["teams", "team_players", "matches"], () => load());
    return off;
  }, [id]);

  const seasons = useMemo(() => {
    const s = new Set<string>(seasonNames);
    matches.forEach((m) => m.season && s.add(m.season));
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [seasonNames, matches]);

  const getOpponentLabel = (m: any) => {
    const parts = getMatchParticipants(m);
    if (parts.length > 2) {
      return formatMatchParticipantsTitle(m, teamNames);
    }
    if (m.team1_id === id) {
      return teamNames[m.team2_id] ?? m.details?.custom_team2_name ?? "—";
    }
    if (m.team2_id === id) {
      return teamNames[m.team1_id] ?? m.details?.custom_team1_name ?? "—";
    }
    return formatMatchParticipantsTitle(m, teamNames);
  };

  const filteredMatches = useMemo(() => {
    const base =
      seasonFilter === "all"
        ? matches
        : matches.filter((m) => (m.season ?? currentSeason) === seasonFilter);
    return sortRows(base, matchSort, (m: any, key) => {
      switch (key) {
        case "season":
          return m.season ?? currentSeason;
        case "match_date":
          return m.match_date ?? "";
        case "sport":
          return getMatchSportLabel(m);
        case "opponent":
          return getOpponentLabel(m);
        case "score": {
          if (m.status !== "completed") return -9999;
          const mine = m.team1_id === id ? m.score1 ?? 0 : m.score2 ?? 0;
          const theirs = m.team1_id === id ? m.score2 ?? 0 : m.score1 ?? 0;
          return mine - theirs;
        }
        case "status":
          return m.status;
      }
    });
  }, [matches, seasonFilter, currentSeason, matchSort, teamNames, id]);

  const activePlayers = useMemo(
    () => players.filter((p) => (p.status ?? "active") !== "former"),
    [players],
  );
  const formerPlayers = useMemo(
    () => players.filter((p) => p.status === "former"),
    [players],
  );

  const filteredPlayers = useMemo(() => {
    const base = rosterTab === "former" ? formerPlayers : activePlayers;
    const bySport =
      sportFilter === "all"
        ? base
        : base.filter((p) => (p.sport ?? team?.sport) === sportFilter);
    return sortRows(bySport, rosterSort, (p, key) => {
      switch (key) {
        case "jersey":
          return p.jersey_number;
        case "name":
          return p.full_name;
        case "sport":
          return SPORT_LABELS[p.sport ?? team?.sport] ?? "";
        case "faculty":
          return [p.position, p.group_name, p.faculty].filter(Boolean).join(" ");
        case "period":
          return rosterTab === "former" ? p.left_season || p.seasons_played || "" : p.seasons_played || "";
        case "rating":
          return p.rating ?? 1000;
      }
    });
  }, [rosterTab, activePlayers, formerPlayers, sportFilter, team?.sport, rosterSort]);

  if (!team) return <div className="p-10 text-muted-foreground">Ýüklenýär...</div>;

  const canEdit = role === "admin" || role === "coach";
  const statsMap = computeOverallTeamStats([team], matches);
  const teamStats = statsMap[team.id] ?? { played: 0, wins: 0, draws: 0, losses: 0, rating: team.rating ?? 1000 };
  const activeSports = ALL_SPORTS.filter((sp) => teamParticipatesIn(team, sp));
  const allSelected = filteredPlayers.length > 0 && filteredPlayers.every((p) => selectedIds.includes(p.id));

  async function togglePlayerRosterStatus(p: TeamPlayer) {
    const nextStatus = p.status === "former" ? "active" : "former";
    const { error } = await db
      .from("team_players")
      .update({
        status: nextStatus,
        left_season: nextStatus === "former" ? p.left_season || currentSeason : null,
      })
      .eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success(
      nextStatus === "former"
        ? `${p.full_name} öňki oýunçylaryň sanawyna geçirildi`
        : `${p.full_name} häzirki düzüme gaýtaryldy`,
    );
    load();
  }

  async function executeDeletePlayers() {
    if (!confirmDelete || confirmDelete.length === 0) return;
    const ids = confirmDelete;
    setConfirmDelete(null);
    const res = await apiFetch("/api/db/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ table: "team_players", ids }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast.error(body?.error?.message ?? "Pozup bolmady");
    toast.success("Oýunçylar pozuldy");
    setSelectedIds([]);
    load();
  }

  return (
    <div className="p-6 lg:p-10 space-y-6 max-w-6xl">
      <Link
        to="/teams"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Komandalara dolan
      </Link>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {team.logo_url ? (
              <img
                src={team.logo_url}
                alt={team.name}
                referrerPolicy="no-referrer"
                className="size-20 rounded-xl object-contain bg-muted/40 border p-1.5"
              />
            ) : (
              <div className="size-20 rounded-xl bg-primary/10 text-primary grid place-items-center text-xl font-bold border">
                {team.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <CardTitle className="text-3xl">{team.name}</CardTitle>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{activeSports.map((sp) => SPORT_LABELS[sp]).join(" · ")}</span>
                {team.coach_name && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Trener: {team.coach_name}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{activePlayers.length} häzirki</span>
                <span aria-hidden="true">·</span>
                <span>{formerPlayers.length} öňki oýunçy</span>
              </div>
              {team.description && (
                <p className="text-sm text-muted-foreground mt-1.5">{team.description}</p>
              )}
            </div>
          </div>
          {canEdit && (
            <div className="flex items-center gap-2 shrink-0">
              <Button size="sm" className="gap-1.5" onClick={() => setPlayerDialog({})}>
                <Plus className="size-3.5" /> Oýunçy goş
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditOpen(true)}>
                <Pencil className="size-3.5" /> Redaktirle
              </Button>
            </div>
          )}
        </CardHeader>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Jemi oýun" value={teamStats.played} />
        <StatCard label="Ýeňiş" value={teamStats.wins} />
        <StatCard label="Utulma" value={teamStats.losses} />
        <StatCard label="Komanda reýtingi" value={teamStats.rating} highlight />
      </div>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Toparyň oýunçylary (Häzirki düzüm we Öňki oýunçylar)</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && selectedIds.length > 0 && (
                <Button
                  size="sm"
                  variant="destructive"
                  className="gap-1.5"
                  onClick={() => setConfirmDelete(selectedIds)}
                >
                  <Trash2 className="size-3.5" /> Saýlananlary poz ({selectedIds.length})
                </Button>
              )}
              <Select value={sportFilter} onValueChange={setSportFilter}>
                <SelectTrigger className="w-44 h-9">
                  <SelectValue placeholder="Sport" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Ähli sportlar</SelectItem>
                  {ALL_SPORTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SPORT_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Tabs
            value={rosterTab}
            onValueChange={(v) => {
              const next = v as "active" | "former";
              setRosterTab(next);
              setSelectedIds([]);
              setSearchParams(next === "former" ? { roster: "former" } : {});
            }}
          >
            <TabsList>
              <TabsTrigger value="active" className="gap-1.5">
                <UserCheck className="size-3.5" /> Häzirki düzüm ({activePlayers.length})
              </TabsTrigger>
              <TabsTrigger value="former" className="gap-1.5">
                <Archive className="size-3.5" /> Öňki oýunçylar ({formerPlayers.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {filteredPlayers.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {rosterTab === "former"
                ? "Bu komandada öňki oýunçylar ýok. Häzirki oýunçyny arhiwe geçirip bilersiňiz."
                : "Bu sport boýunça häzirki düzümde oýunçy ýok."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {canEdit && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={(chk) =>
                          setSelectedIds(chk ? filteredPlayers.map((p) => p.id) : [])
                        }
                        aria-label="Ählisini saýla"
                      />
                    </TableHead>
                  )}
                  <SortableHead
                    label="№"
                    sortKey="jersey"
                    sort={rosterSort}
                    onSort={(k) => setRosterSort((p) => toggleSort(p, k))}
                    className="w-14"
                  />
                  <SortableHead
                    label="Oýunçy"
                    sortKey="name"
                    sort={rosterSort}
                    onSort={(k) => setRosterSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label="Sport"
                    sortKey="sport"
                    sort={rosterSort}
                    onSort={(k) => setRosterSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label="Pozisiýa / Fakultet"
                    sortKey="faculty"
                    sort={rosterSort}
                    onSort={(k) => setRosterSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label={rosterTab === "former" ? "Möwsümler / Çykan ýyly" : "Döwür / Boýy"}
                    sortKey="period"
                    sort={rosterSort}
                    onSort={(k) => setRosterSort((p) => toggleSort(p, k))}
                  />
                  <SortableHead
                    label="Reýting"
                    sortKey="rating"
                    sort={rosterSort}
                    onSort={(k) => setRosterSort((p) => toggleSort(p, k, "desc"))}
                    align="right"
                  />
                  {canEdit && <TableHead className="w-28 text-right">Hereket</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlayers.map((p) => (
                  <TableRow key={p.id}>
                    {canEdit && (
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(p.id)}
                          onCheckedChange={(chk) =>
                            setSelectedIds((prev) =>
                              chk ? [...prev, p.id] : prev.filter((x) => x !== p.id),
                            )
                          }
                          aria-label={`${p.full_name} saýla`}
                        />
                      </TableCell>
                    )}
                    <TableCell className="font-mono tabular-nums">{p.jersey_number ?? "-"}</TableCell>
                    <TableCell>
                      <Link to={`/players/${p.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                        {p.photo_url ? (
                          <img
                            src={p.photo_url}
                            alt={p.full_name}
                            className="size-8 rounded-full object-cover border shrink-0"
                          />
                        ) : (
                          <div className="size-8 rounded-full bg-primary/10 text-primary grid place-items-center text-[10px] font-bold shrink-0">
                            {p.full_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate">{p.full_name}</div>
                          {p.bio && (
                            <div className="text-[11px] text-muted-foreground truncate max-w-52">
                              {p.bio}
                            </div>
                          )}
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {SPORT_LABELS[p.sport ?? team.sport] ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div>{[p.position, p.group_name].filter(Boolean).join(" · ") || "—"}</div>
                      {p.faculty && <div className="text-[11px] opacity-80">{p.faculty}</div>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {rosterTab === "former" ? (
                        <div>
                          <div>{p.seasons_played || "—"}</div>
                          {p.left_season && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                              Çykan möwsümi: {p.left_season}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          <div>{p.seasons_played || currentSeason}</div>
                          {(p.height_cm || p.birth_year) && (
                            <div className="text-[11px] opacity-80">
                              {[
                                p.birth_year ? `${p.birth_year} ý.` : null,
                                p.height_cm ? `${p.height_cm} sm` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold tabular-nums">
                      {p.rating ?? 1000}
                    </TableCell>
                    {canEdit && (
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            title={
                              p.status === "former"
                                ? "Häzirki düzüme gaýtar"
                                : "Öňki oýunçylara geçir"
                            }
                            onClick={() => void togglePlayerRosterStatus(p)}
                          >
                            {p.status === "former" ? (
                              <RotateCcw className="size-3.5 text-primary" />
                            ) : (
                              <Archive className="size-3.5 text-amber-600" />
                            )}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Maglumatlary üýtget"
                            onClick={() => setPlayerDialog({ player: p })}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Poz"
                            onClick={() => setConfirmDelete([p.id])}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle>Oýunlaryň taryhy</CardTitle>
          <Select value={seasonFilter} onValueChange={setSeasonFilter}>
            <SelectTrigger className="w-40 h-9">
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
        </CardHeader>
        <CardContent>
          {filteredMatches.length === 0 ? (
            <p className="text-sm text-muted-foreground">Saýlanan möwsümde oýun ýok.</p>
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
                    label="Sport"
                    sortKey="sport"
                    sort={matchSort}
                    onSort={(k) => setMatchSort((p) => toggleSort(p, k))}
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
                {filteredMatches.map((m: any) => {
                  const mine = m.team1_id === id ? m.score1 : m.score2;
                  const theirs = m.team1_id === id ? m.score2 : m.score1;
                  const isHoliday = m.details?.stage === "holiday";
                  const parts = getMatchParticipants(m);
                  const myParticipant = parts.find((p) => p.team_id === id || p.ref_id === id);
                  const scoreDisplay =
                    m.status !== "completed"
                      ? "—"
                      : parts.length > 2 && myParticipant
                        ? `${myParticipant.rank ? `${myParticipant.rank}-nji orun` : ""}${
                            myParticipant.score != null
                              ? `${myParticipant.rank ? " · " : ""}${myParticipant.score}${
                                  m.details?.score_unit ? ` ${m.details.score_unit}` : ""
                                }`
                              : ""
                          }` || "Tamamlandy"
                        : `${mine ?? 0} : ${theirs ?? 0}`;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs font-mono">{m.season ?? currentSeason}</TableCell>
                      <TableCell className="font-mono">{m.match_date}</TableCell>
                      <TableCell className="text-xs">
                        <div>{getMatchSportLabel(m)}</div>
                        {isHoliday && (
                          <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {m.details?.holiday_name || "Baýramçylyk oýny"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{getOpponentLabel(m)}</TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        {scoreDisplay}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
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
        {editOpen && (
          <TeamFormDialog
            userId={user!.id}
            existing={team}
            onSaved={() => {
              setEditOpen(false);
              load();
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!playerDialog} onOpenChange={(o) => !o && setPlayerDialog(null)}>
        {playerDialog && (
          <PlayerFormDialog
            team={team}
            existing={playerDialog.player}
            onSaved={() => {
              setPlayerDialog(null);
              load();
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Oýunçylary pozmalymy?"
        description="Saýlanan oýunçylar komandanyň düzüminden pozular."
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDeletePlayers()}
      />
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

export default TeamProfile;
