import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { ALL_SPORTS, INSTITUT_FACULTIES, SPORT_LABELS, teamParticipatesIn } from "@/lib/sports";
import { useSeasons } from "@/lib/use-seasons";
import { computeOverallTeamStats, type MatchLite } from "@/lib/standings";
import { uploadMedia } from "@/lib/media-upload";
import { SVG_CREST_PRESETS, buildTeamSvgFile } from "@/components/sport-logo";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Archive, Pencil, Plus, Search, Sparkles, Star, Trash2, Upload, UserCheck, UserPlus, Users } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

export interface Team {
  id: string;
  name: string;
  sport: string;
  sports?: string[] | null;
  coach_id: string | null;
  coach_name: string | null;
  logo_url: string | null;
  description?: string | null;
  rating?: number | null;
}

export interface TeamPlayer {
  id: string;
  team_id: string;
  full_name: string;
  sport?: string | null;
  jersey_number: number | null;
  position: string | null;
  group_name: string | null;
  photo_url: string | null;
  rating?: number | null;
  status?: "active" | "former" | null;
  seasons_played?: string | null;
  left_season?: string | null;
  faculty?: string | null;
  birth_year?: number | null;
  phone?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  bio?: string | null;
}

type TeamSortKey = "name" | "sports" | "coach_name" | "players" | "wins" | "rating";
type CardPlayerSortKey = "jersey" | "name" | "sport" | "rating";

function TeamsPage() {
  const { user, role } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [playersByTeam, setPlayersByTeam] = useState<Record<string, TeamPlayer[]>>({});
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [tableSort, setTableSort] = useState<SortState<TeamSortKey> | null>({
    key: "rating",
    dir: "desc",
  });
  const [cardPlayerSort, setCardPlayerSort] = useState<Record<string, SortState<CardPlayerSortKey>>>({});
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [loading, setLoading] = useState(true);

  const [teamDialogOpen, setTeamDialogOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [playerDialog, setPlayerDialog] = useState<{ team: Team; player?: TeamPlayer } | null>(null);

  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [confirmState, setConfirmState] = useState<
    | { type: "team"; team: Team }
    | { type: "bulk-teams"; ids: string[] }
    | { type: "player"; player: TeamPlayer }
    | { type: "bulk-players"; ids: string[] }
    | null
  >(null);

  const canManageTeam = role === "admin" || role === "coach";

  async function loadTeams() {
    setLoading(true);
    const [tRes, pRes, mRes] = await Promise.all([
      db.from("teams").select("*").order("rating", { ascending: false }),
      db.from("team_players").select("*").order("rating", { ascending: false }),
      db.from("matches").select("id,sport,season,status,team1_id,team2_id,player1_id,player2_id,score1,score2,details"),
    ]);
    setTeams((tRes.data as Team[]) ?? []);
    const grouped: Record<string, TeamPlayer[]> = {};
    (pRes.data as TeamPlayer[] | null)?.forEach((p) => {
      (grouped[p.team_id] ??= []).push(p);
    });
    setPlayersByTeam(grouped);
    setMatches((mRes.data as MatchLite[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadTeams();
    const off = db.subscribe(["teams", "team_players", "matches"], () => loadTeams());
    return off;
  }, []);

  const overallStats = useMemo(() => computeOverallTeamStats(teams, matches), [teams, matches]);

  const quickSortVal =
    tableSort?.key === "rating" && tableSort.dir === "desc"
      ? "rating_desc"
      : tableSort?.key === "name" && tableSort.dir === "asc"
        ? "name_asc"
        : tableSort?.key === "name" && tableSort.dir === "desc"
          ? "name_desc"
          : tableSort?.key === "wins" && tableSort.dir === "desc"
            ? "wins_desc"
            : tableSort?.key === "players" && tableSort.dir === "desc"
              ? "players_desc"
              : "custom";

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = teams
      .filter((t) => filter === "all" || teamParticipatesIn(t, filter))
      .filter((t) => {
        if (!q) return true;
        const players = playersByTeam[t.id] ?? [];
        return (
          t.name.toLowerCase().includes(q) ||
          (t.coach_name ?? "").toLowerCase().includes(q) ||
          players.some((p) => p.full_name.toLowerCase().includes(q))
        );
      });
    return sortRows(list, tableSort, (t, key) => {
      switch (key) {
        case "name":
          return t.name;
        case "sports":
          return ALL_SPORTS.filter((sp) => teamParticipatesIn(t, sp))
            .map((sp) => SPORT_LABELS[sp])
            .join(" ");
        case "coach_name":
          return t.coach_name ?? "";
        case "players":
          return playersByTeam[t.id]?.length ?? 0;
        case "wins":
          return overallStats[t.id]?.wins ?? 0;
        case "rating":
          return overallStats[t.id]?.rating ?? t.rating ?? 1000;
      }
    });
  }, [teams, filter, search, playersByTeam, overallStats, tableSort]);

  async function executeConfirmedDelete() {
    const c = confirmState;
    setConfirmState(null);
    if (!c) return;
    if (c.type === "team") {
      const { error } = await db.from("teams").delete().eq("id", c.team.id);
      if (error) return toast.error(error.message);
      toast.success("Komanda pozuldy");
      loadTeams();
    } else if (c.type === "player") {
      const { error } = await db.from("team_players").delete().eq("id", c.player.id);
      if (error) return toast.error(error.message);
      toast.success("Oýunçy pozuldy");
      loadTeams();
    } else if (c.type === "bulk-teams" || c.type === "bulk-players") {
      const table = c.type === "bulk-teams" ? "teams" : "team_players";
      const res = await apiFetch("/api/db/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table, ids: c.ids }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) return toast.error(body?.error?.message ?? "Pozup bolmady");
      toast.success(`${body?.deleted ?? c.ids.length} ýazgy pozuldy`);
      if (c.type === "bulk-teams") setSelectedTeamIds([]);
      else setSelectedPlayerIds([]);
      loadTeams();
    }
  }

  const allVisibleTeamsSelected =
    visible.length > 0 && visible.every((t) => selectedTeamIds.includes(t.id));

  const toggleAllVisibleTeams = () => {
    if (allVisibleTeamsSelected) {
      setSelectedTeamIds((prev) => prev.filter((id) => !visible.some((t) => t.id === id)));
    } else {
      setSelectedTeamIds((prev) => Array.from(new Set([...prev, ...visible.map((t) => t.id)])));
    }
  };

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight">Bitewi Komandalar</h1>
          <p className="text-muted-foreground mt-1.5">
            Ähli sport görnüşleri boýunça bitewi komandalar, SVG logotipler, reýting we sport boýunça oýunçy düzümi.
          </p>
        </div>
        {canManageTeam && (
          <Dialog open={teamDialogOpen} onOpenChange={setTeamDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="size-4" /> Täze komanda
              </Button>
            </DialogTrigger>
            <TeamFormDialog
              userId={user!.id}
              onSaved={() => {
                setTeamDialogOpen(false);
                loadTeams();
              }}
            />
          </Dialog>
        )}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="all">Ählisi ({teams.length})</TabsTrigger>
            {ALL_SPORTS.map((s) => (
              <TabsTrigger key={s} value={s}>
                {SPORT_LABELS[s]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Komanda ýa-da oýunçy gözle..."
              className="pl-9 h-9"
            />
          </div>
          <Select
            value={quickSortVal}
            onValueChange={(v) => {
              if (v === "rating_desc") setTableSort({ key: "rating", dir: "desc" });
              else if (v === "name_asc") setTableSort({ key: "name", dir: "asc" });
              else if (v === "name_desc") setTableSort({ key: "name", dir: "desc" });
              else if (v === "wins_desc") setTableSort({ key: "wins", dir: "desc" });
              else if (v === "players_desc") setTableSort({ key: "players", dir: "desc" });
            }}
          >
            <SelectTrigger className="w-44 h-9 text-xs">
              <SelectValue placeholder="Tertiple" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="rating_desc">Reýting boýunça</SelectItem>
              <SelectItem value="name_asc">A–Z (Komanda ady)</SelectItem>
              <SelectItem value="name_desc">Z–A (Komanda ady)</SelectItem>
              <SelectItem value="wins_desc">Ýeňiş sany boýunça</SelectItem>
              <SelectItem value="players_desc">Oýunçy sany boýunça</SelectItem>
              {quickSortVal === "custom" && <SelectItem value="custom">Sütün tertibi</SelectItem>}
            </SelectContent>
          </Select>
          <div className="flex items-center rounded-lg border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                viewMode === "cards" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              Kartlar
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                viewMode === "table" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              Reýting tablisasy
            </button>
          </div>
        </div>
      </div>

      {canManageTeam && (selectedTeamIds.length > 0 || selectedPlayerIds.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5 text-sm">
          <span>
            Saýlanan:{" "}
            {selectedTeamIds.length > 0 && <strong>{selectedTeamIds.length} komanda </strong>}
            {selectedPlayerIds.length > 0 && <strong>{selectedPlayerIds.length} oýunçy</strong>}
          </span>
          <div className="flex items-center gap-2">
            {selectedTeamIds.length > 0 && (
              <Button
                size="sm"
                variant="destructive"
                className="gap-1.5"
                onClick={() => setConfirmState({ type: "bulk-teams", ids: selectedTeamIds })}
              >
                <Trash2 className="size-3.5" /> Saýlanan komandalary poz
              </Button>
            )}
            {selectedPlayerIds.length > 0 && (
              <Button
                size="sm"
                variant="destructive"
                className="gap-1.5"
                onClick={() => setConfirmState({ type: "bulk-players", ids: selectedPlayerIds })}
              >
                <Trash2 className="size-3.5" /> Saýlanan oýunçylary poz
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSelectedTeamIds([]);
                setSelectedPlayerIds([]);
              }}
            >
              Arassala
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card className="p-16 text-center">
          <Users className="size-10 mx-auto text-muted-foreground/60" />
          <p className="mt-4 font-semibold">Entäk komanda ýok</p>
          <p className="text-sm text-muted-foreground mt-1">
            Ilkinji komandany goşmak üçin ýokardaky düwmä basyň.
          </p>
        </Card>
      ) : viewMode === "table" ? (
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                {canManageTeam && (
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allVisibleTeamsSelected}
                      onCheckedChange={toggleAllVisibleTeams}
                      aria-label="Ählisini saýla"
                    />
                  </TableHead>
                )}
                <TableHead className="w-12">#</TableHead>
                <SortableHead
                  label="Komanda"
                  sortKey="name"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Sport görnüşleri"
                  sortKey="sports"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Trener"
                  sortKey="coach_name"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Oýunçy"
                  sortKey="players"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                  align="center"
                />
                <SortableHead
                  label="Ý / U"
                  sortKey="wins"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                  align="center"
                />
                <SortableHead
                  label="Reýting"
                  sortKey="rating"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                  align="right"
                />
                {canManageTeam && <TableHead className="w-24 text-right">Hereket</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((t, idx) => {
                const st = overallStats[t.id] ?? { played: 0, wins: 0, draws: 0, losses: 0, rating: t.rating ?? 1000 };
                const players = playersByTeam[t.id] ?? [];
                const activeSports = ALL_SPORTS.filter((sp) => teamParticipatesIn(t, sp));
                return (
                  <TableRow key={t.id}>
                    {canManageTeam && (
                      <TableCell>
                        <Checkbox
                          checked={selectedTeamIds.includes(t.id)}
                          onCheckedChange={(chk) =>
                            setSelectedTeamIds((prev) =>
                              chk ? [...prev, t.id] : prev.filter((x) => x !== t.id),
                            )
                          }
                          aria-label={`${t.name} saýla`}
                        />
                      </TableCell>
                    )}
                    <TableCell className="font-mono font-bold tabular-nums">{idx + 1}</TableCell>
                    <TableCell>
                      <Link to={`/teams/${t.id}`} className="flex items-center gap-2.5 font-semibold hover:underline">
                        {t.logo_url ? (
                          <img
                            src={t.logo_url}
                            alt={t.name}
                            className="size-8 rounded-lg object-contain border bg-background p-0.5 shrink-0"
                          />
                        ) : (
                          <div className="size-8 rounded-lg bg-primary/10 text-primary grid place-items-center text-xs font-bold shrink-0">
                            {t.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span>{t.name}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-60 truncate">
                      {activeSports.map((sp) => SPORT_LABELS[sp]).join(" · ")}
                    </TableCell>
                    <TableCell className="text-sm">{t.coach_name ?? "—"}</TableCell>
                    <TableCell className="text-center tabular-nums">{players.length}</TableCell>
                    <TableCell className="text-center font-mono text-xs tabular-nums">
                      {st.wins} / {st.losses}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-primary tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Star className="size-3.5 text-gold" /> {st.rating}
                      </span>
                    </TableCell>
                    {canManageTeam && (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" onClick={() => setEditingTeam(t)}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setConfirmState({ type: "team", team: t })}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visible.map((t) => {
            const allPlayers = playersByTeam[t.id] ?? [];
            const activePlayers = allPlayers.filter((p) => (p.status ?? "active") !== "former");
            const formerPlayers = allPlayers.filter((p) => p.status === "former");
            const cardPlayersRaw =
              filter === "all"
                ? activePlayers
                : activePlayers.filter((p) => (p.sport || t.sport) === filter);
            const activeCardSort = cardPlayerSort[t.id] ?? { key: "rating", dir: "desc" };
            const cardPlayers = sortRows(cardPlayersRaw, activeCardSort, (p, key) => {
              switch (key) {
                case "jersey":
                  return p.jersey_number;
                case "name":
                  return p.full_name;
                case "sport":
                  return SPORT_LABELS[p.sport || t.sport] ?? (p.sport || t.sport);
                case "rating":
                  return p.rating ?? 1000;
              }
            });
            const owns = role === "admin" || (role === "coach" && (t.coach_id === user?.id || canManageTeam));
            const st = overallStats[t.id] ?? { played: 0, wins: 0, draws: 0, losses: 0, rating: t.rating ?? 1000 };
            const activeSports = ALL_SPORTS.filter((sp) => teamParticipatesIn(t, sp));
            const cardAllSelected =
              cardPlayers.length > 0 && cardPlayers.every((p) => selectedPlayerIds.includes(p.id));

            const toggleCardPlayers = () => {
              if (cardAllSelected) {
                setSelectedPlayerIds((prev) =>
                  prev.filter((id) => !cardPlayers.some((p) => p.id === id)),
                );
              } else {
                setSelectedPlayerIds((prev) =>
                  Array.from(new Set([...prev, ...cardPlayers.map((p) => p.id)])),
                );
              }
            };

            return (
              <Card key={t.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {t.logo_url ? (
                      <img
                        src={t.logo_url}
                        alt={t.name}
                        referrerPolicy="no-referrer"
                        className="size-14 rounded-xl object-contain bg-muted/40 border p-1 shrink-0"
                      />
                    ) : (
                      <div className="size-14 rounded-xl bg-primary/10 text-primary grid place-items-center font-bold text-lg shrink-0">
                        {t.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-xl truncate">
                          <Link to={`/teams/${t.id}`} className="hover:underline">
                            {t.name}
                          </Link>
                        </CardTitle>
                        <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-primary">
                          <Star className="size-3.5 text-gold" /> {st.rating}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{activePlayers.length} häzirki</span>
                        {formerPlayers.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <Link to={`/teams/${t.id}?roster=former`} className="text-primary hover:underline">
                              {formerPlayers.length} öňki oýunçy
                            </Link>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{st.wins} ýeňiş / {st.played} oýun</span>
                        {t.coach_name && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Trener: {t.coach_name}</span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-primary/90 truncate">
                        {activeSports.map((sp) => SPORT_LABELS[sp]).join(" · ")}
                      </div>
                    </div>
                  </div>
                  {owns && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 whitespace-nowrap"
                        onClick={() => setPlayerDialog({ team: t })}
                      >
                        <UserPlus className="size-3.5" /> Oýunçy
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Komandany we SVG logotipi üýtget"
                        onClick={() => setEditingTeam(t)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Komandany poz"
                        onClick={() => setConfirmState({ type: "team", team: t })}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent>
                  {cardPlayers.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">
                      Bu sport boýunça oýunçylar entäk goşulmady.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {owns && (
                            <TableHead className="w-9">
                              <Checkbox
                                checked={cardAllSelected}
                                onCheckedChange={toggleCardPlayers}
                                aria-label="Topardaky oýunçylaryň ählisini saýla"
                              />
                            </TableHead>
                          )}
                          <SortableHead
                            label="№"
                            sortKey="jersey"
                            sort={activeCardSort}
                            onSort={(k) =>
                              setCardPlayerSort((prev) => ({
                                ...prev,
                                [t.id]: toggleSort(activeCardSort, k),
                              }))
                            }
                            className="w-12"
                          />
                          <SortableHead
                            label="Ady"
                            sortKey="name"
                            sort={activeCardSort}
                            onSort={(k) =>
                              setCardPlayerSort((prev) => ({
                                ...prev,
                                [t.id]: toggleSort(activeCardSort, k),
                              }))
                            }
                          />
                          <SortableHead
                            label="Sport"
                            sortKey="sport"
                            sort={activeCardSort}
                            onSort={(k) =>
                              setCardPlayerSort((prev) => ({
                                ...prev,
                                [t.id]: toggleSort(activeCardSort, k),
                              }))
                            }
                          />
                          <SortableHead
                            label="Reýting"
                            sortKey="rating"
                            sort={activeCardSort}
                            onSort={(k) =>
                              setCardPlayerSort((prev) => ({
                                ...prev,
                                [t.id]: toggleSort(activeCardSort, k, "desc"),
                              }))
                            }
                            align="right"
                          />
                          {owns && <TableHead className="w-16" />}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cardPlayers.map((p) => {
                          const pSport = p.sport || t.sport;
                          return (
                            <TableRow key={p.id}>
                              {owns && (
                                <TableCell>
                                  <Checkbox
                                    checked={selectedPlayerIds.includes(p.id)}
                                    onCheckedChange={(chk) =>
                                      setSelectedPlayerIds((prev) =>
                                        chk ? [...prev, p.id] : prev.filter((x) => x !== p.id),
                                      )
                                    }
                                    aria-label={`${p.full_name} saýla`}
                                  />
                                </TableCell>
                              )}
                              <TableCell className="font-mono tabular-nums">{p.jersey_number ?? "-"}</TableCell>
                              <TableCell className="font-medium">
                                <Link to={`/players/${p.id}`} className="flex items-center gap-2 hover:underline">
                                  {p.photo_url && (
                                    <img
                                      src={p.photo_url}
                                      alt={p.full_name}
                                      className="size-7 rounded-full object-cover border shrink-0"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="truncate">{p.full_name}</div>
                                    {(p.position || p.group_name) && (
                                      <div className="text-[11px] text-muted-foreground truncate">
                                        {[p.position, p.group_name].filter(Boolean).join(" · ")}
                                      </div>
                                    )}
                                  </div>
                                </Link>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                {SPORT_LABELS[pSport] ?? pSport}
                              </TableCell>
                              <TableCell className="text-right font-mono tabular-nums font-semibold">
                                {p.rating ?? 1000}
                              </TableCell>
                              {owns && (
                                <TableCell>
                                  <div className="flex items-center justify-end gap-0.5">
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="size-7"
                                      onClick={() => setPlayerDialog({ team: t, player: p })}
                                    >
                                      <Pencil className="size-3.5" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="size-7"
                                      onClick={() => setConfirmState({ type: "player", player: p })}
                                    >
                                      <Trash2 className="size-3.5 text-destructive" />
                                    </Button>
                                  </div>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit existing team + SVG logo */}
      <Dialog open={!!editingTeam} onOpenChange={(o) => !o && setEditingTeam(null)}>
        {editingTeam && (
          <TeamFormDialog
            userId={user!.id}
            existing={editingTeam}
            onSaved={() => {
              setEditingTeam(null);
              loadTeams();
            }}
          />
        )}
      </Dialog>

      {/* Add / Edit player */}
      <Dialog open={!!playerDialog} onOpenChange={(o) => !o && setPlayerDialog(null)}>
        {playerDialog && (
          <PlayerFormDialog
            team={playerDialog.team}
            existing={playerDialog.player}
            defaultSport={filter !== "all" ? filter : undefined}
            onSaved={() => {
              setPlayerDialog(null);
              loadTeams();
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmState}
        onOpenChange={(o) => !o && setConfirmState(null)}
        title="Pozmagy tassyklamaly?"
        description={
          confirmState?.type === "team"
            ? `"${confirmState.team.name}" komandasy we onuň oýunçylary pozular.`
            : confirmState?.type === "player"
              ? `"${confirmState.player.full_name}" oýunçyny pozmalymy?`
              : `Saýlanan ${confirmState && "ids" in confirmState ? confirmState.ids.length : 0} sany ýazgy pozular.`
        }
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeConfirmedDelete()}
      />
    </div>
  );
}

export function TeamFormDialog({
  userId,
  existing,
  onSaved,
}: {
  userId: string;
  existing?: Team;
  onSaved: () => void;
}) {
  const initialSports =
    existing?.sports && existing.sports.length > 0
      ? existing.sports
      : existing?.sport
        ? [existing.sport]
        : [...ALL_SPORTS];

  const [name, setName] = useState(existing?.name ?? "");
  const [sports, setSports] = useState<string[]>(initialSports);
  const [coachName, setCoachName] = useState(existing?.coach_name ?? "");
  const [rating, setRating] = useState(String(existing?.rating ?? 1000));
  const [description, setDescription] = useState(existing?.description ?? "");
  const [logoUrl, setLogoUrl] = useState(existing?.logo_url ?? "");
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoDrag, setLogoDrag] = useState(false);

  function toggleSport(sp: string) {
    setSports((prev) =>
      prev.includes(sp)
        ? prev.length > 1
          ? prev.filter((x) => x !== sp)
          : prev
        : [...prev, sp],
    );
  }

  async function setLogoFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      return toast.error("Diňe SVG, PNG, JPG, WEBP ýa-da GIF logotip saýlaň");
    }
    setLogoBusy(true);
    try {
      const result = await uploadMedia(file, { purpose: "logo" });
      setLogoUrl(result.url);
      toast.success("Logotip faýly ýüklendi");
    } catch (e: any) {
      toast.error(e.message || "Logotip ýüklenmedi");
    } finally {
      setLogoBusy(false);
    }
  }

  async function createSvgCrest(bg: string, accent: string) {
    if (!name.trim()) return toast.error("Ilki komandanyň adyny ýazyň");
    const svgFile = buildTeamSvgFile(name.trim(), bg, accent);
    await setLogoFile(svgFile);
  }

  async function submit() {
    if (!name.trim()) return toast.error("Komandanyň ady gerek");
    const primarySport = sports[0] ?? "voleybol";
    const parsedRating = Math.max(500, Math.min(3000, Number(rating) || 1000));
    setSaving(true);
    let error;
    const payload = {
      name: name.trim(),
      sport: primarySport,
      sports,
      coach_name: coachName.trim() || null,
      logo_url: logoUrl.trim() || null,
      rating: parsedRating,
      description: description.trim() || null,
    };
    if (existing) {
      ({ error } = await db.from("teams").update(payload).eq("id", existing.id));
    } else {
      ({ error } = await db.from("teams").insert({
        ...payload,
        coach_id: userId,
        created_by: userId,
      }));
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(existing ? "Komanda täzelendi" : "Komanda goşuldy");
    onSaved();
  }

  return (
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{existing ? "Komandany üýtget" : "Täze bitewi komanda"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <Label>Komandanyň ady *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Nesil" />
          </div>
          <div className="space-y-1.5">
            <Label>Başlangyç reýting</Label>
            <Input
              type="number"
              min={500}
              max={3000}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Gatnaşýan sport görnüşleri</Label>
          <div className="flex flex-wrap gap-2">
            {ALL_SPORTS.map((sp) => {
              const active = sports.includes(sp);
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() => toggleSport(sp)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {SPORT_LABELS[sp]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Treneriň ady</Label>
            <Input
              value={coachName}
              onChange={(e) => setCoachName(e.target.value)}
              maxLength={100}
              placeholder="Aman Amanow"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Bellik / Fakultet</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={160}
              placeholder="Sanly tehnologiýalar fakulteti"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>SVG Logotip döret ýa-da faýl ýükle</Label>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1 mr-1">
              <Sparkles className="size-3 text-primary" /> Çalt SVG nyşan:
            </span>
            {SVG_CREST_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={logoBusy}
                onClick={() => void createSvgCrest(preset.bg, preset.accent)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] hover:bg-muted transition-colors"
              >
                <span className="size-3 rounded-full border" style={{ backgroundColor: preset.bg }} />
                {preset.label}
              </button>
            ))}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setLogoDrag(true);
            }}
            onDragLeave={() => setLogoDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setLogoDrag(false);
              void setLogoFile(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
              logoDrag ? "border-primary bg-primary/5" : "border-border"
            }`}
          >
            {logoUrl ? (
              <div className="flex flex-col items-center gap-2 mb-3">
                <img
                  src={logoUrl}
                  alt="Logotip"
                  className="size-20 rounded-xl object-contain border bg-background p-1"
                />
                <Button type="button" variant="ghost" size="sm" onClick={() => setLogoUrl("")}>
                  Logotipi aýyr
                </Button>
              </div>
            ) : (
              <Upload className="size-7 mx-auto text-muted-foreground mb-2" />
            )}
            <p className="text-xs text-muted-foreground">
              SVG / PNG / JPG / WEBP logo faýlyny şu ýere süýräň ýa-da saýlaň
            </p>
            <Input
              type="file"
              accept="image/svg+xml,image/png,image/jpeg,image/webp,image/gif"
              disabled={logoBusy}
              className="mt-3 cursor-pointer"
              onChange={(e) => void setLogoFile(e.target.files?.[0])}
            />
            {logoBusy && <p className="text-xs mt-2 text-primary">Logotip ýüklenýär...</p>}
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button onClick={submit} disabled={saving || logoBusy}>
          {saving ? "Saklanýar..." : "Sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export function PlayerFormDialog({
  team,
  teams,
  existing,
  defaultSport,
  onSaved,
}: {
  team: Team;
  teams?: Team[];
  existing?: TeamPlayer;
  defaultSport?: string;
  onSaved: () => void;
}) {
  const { seasonNames, currentSeason } = useSeasons();
  const [selectedTeamId, setSelectedTeamId] = useState(existing?.team_id ?? team.id);
  const currentTeam = useMemo(
    () => teams?.find((t) => t.id === selectedTeamId) ?? team,
    [teams, selectedTeamId, team],
  );
  const allowedSports = ALL_SPORTS.filter((sp) => teamParticipatesIn(currentTeam, sp));

  const initFac = (existing?.faculty ?? "").trim();
  const [fullName, setFullName] = useState(existing?.full_name ?? "");
  const [sport, setSport] = useState<string>(
    existing?.sport ?? defaultSport ?? allowedSports[0] ?? currentTeam.sport ?? "voleybol",
  );
  const [status, setStatus] = useState<"active" | "former">(
    existing?.status === "former" ? "former" : "active",
  );
  const [jersey, setJersey] = useState(existing?.jersey_number != null ? String(existing.jersey_number) : "");
  const [position, setPosition] = useState(existing?.position ?? "");
  const [groupName, setGroupName] = useState(existing?.group_name ?? "");
  const [facultySelect, setFacultySelect] = useState(
    !initFac ? "_none" : (INSTITUT_FACULTIES as readonly string[]).includes(initFac) ? initFac : "_custom",
  );
  const [facultyCustom, setFacultyCustom] = useState(
    initFac && !(INSTITUT_FACULTIES as readonly string[]).includes(initFac) ? initFac : "",
  );
  const [birthYear, setBirthYear] = useState(existing?.birth_year != null ? String(existing.birth_year) : "");
  const [heightCm, setHeightCm] = useState(existing?.height_cm != null ? String(existing.height_cm) : "");
  const [weightKg, setWeightKg] = useState(existing?.weight_kg != null ? String(existing.weight_kg) : "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [seasonsPlayed, setSeasonsPlayed] = useState(existing?.seasons_played ?? currentSeason);
  const initLeft = (existing?.left_season ?? "").trim();
  const [leftSeasonSelect, setLeftSeasonSelect] = useState(
    initLeft ? (seasonNames.includes(initLeft) ? initLeft : "_custom") : currentSeason,
  );
  const [leftSeasonCustom, setLeftSeasonCustom] = useState(
    initLeft && !seasonNames.includes(initLeft) ? initLeft : "",
  );
  const [bio, setBio] = useState(existing?.bio ?? "");
  const [rating, setRating] = useState(String(existing?.rating ?? 1000));
  const [photoUrl, setPhotoUrl] = useState(existing?.photo_url ?? "");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoDrag, setPhotoDrag] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handlePhotoFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Diňe PNG, JPG, WEBP ýa-da SVG surat saýlaň");
    setPhotoBusy(true);
    try {
      const res = await uploadMedia(file, { purpose: "player" });
      setPhotoUrl(res.url);
      toast.success("Oýunçynyň suraty ýüklendi");
    } catch (e: any) {
      toast.error(e.message || "Surat ýüklenmedi");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function submit() {
    if (!fullName.trim()) return toast.error("Oýunçynyň ady we familiýasy gerek");
    const parsedYear = birthYear.trim() ? Number(birthYear) : null;
    if (parsedYear !== null && (parsedYear < 1960 || parsedYear > 2018)) {
      return toast.error("Doglan ýyly 1960–2018 aralygynda bolmaly");
    }
    const parsedHeight = heightCm.trim() ? Number(heightCm) : null;
    if (parsedHeight !== null && (parsedHeight < 120 || parsedHeight > 240)) {
      return toast.error("Boýy 120–240 sm aralygynda bolmaly");
    }
    const parsedWeight = weightKg.trim() ? Number(weightKg) : null;
    if (parsedWeight !== null && (parsedWeight < 30 || parsedWeight > 180)) {
      return toast.error("Agramy 30–180 kg aralygynda bolmaly");
    }

    const facultyVal =
      facultySelect === "_none"
        ? ""
        : facultySelect === "_custom"
          ? facultyCustom.trim()
          : facultySelect;
    const leftSeasonVal =
      leftSeasonSelect === "_custom" ? leftSeasonCustom.trim() : leftSeasonSelect;

    setSaving(true);
    const payload = {
      team_id: selectedTeamId,
      full_name: fullName.trim(),
      sport,
      status,
      jersey_number: jersey.trim() ? Number(jersey) : null,
      position: position.trim() || null,
      group_name: groupName.trim() || null,
      faculty: facultyVal || null,
      birth_year: parsedYear,
      height_cm: parsedHeight,
      weight_kg: parsedWeight,
      phone: phone.trim() || null,
      seasons_played: seasonsPlayed.trim() || null,
      left_season: status === "former" ? leftSeasonVal || currentSeason : null,
      bio: bio.trim() || null,
      rating: Math.max(500, Math.min(3000, Number(rating) || 1000)),
      photo_url: photoUrl.trim() || null,
    };
    const { error } = existing
      ? await db.from("team_players").update(payload).eq("id", existing.id)
      : await db.from("team_players").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(existing ? "Oýunçynyň maglumatlary täzelendi" : "Oýunçy bazada saklandy");
    onSaved();
  }

  return (
    <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>
          {currentTeam.name} — {existing ? "oýunçynyň maglumatlaryny üýtget" : "täze oýunçy goş"}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        {/* Photo Dropzone */}
        <div className="space-y-1.5">
          <Label>Oýunçynyň suraty (faýl)</Label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setPhotoDrag(true);
            }}
            onDragLeave={() => setPhotoDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setPhotoDrag(false);
              void handlePhotoFile(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-xl border-2 border-dashed p-3.5 transition-colors flex flex-col sm:flex-row items-center gap-4 ${
              photoDrag ? "border-primary bg-primary/5" : "border-border bg-muted/20"
            }`}
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Oýunçynyň suraty"
                className="size-16 rounded-full object-cover border-2 border-primary/40 shrink-0"
              />
            ) : (
              <div className="size-16 rounded-full bg-primary/10 text-primary grid place-items-center shrink-0">
                <Upload className="size-5" />
              </div>
            )}
            <div className="flex-1 min-w-0 w-full space-y-2">
              <p className="text-xs text-muted-foreground">
                Surat faýlyny (PNG, JPG, WEBP) şu ýere süýräp goýuň ýa-da kompýuterden saýlaň
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  disabled={photoBusy}
                  className="h-8 text-xs cursor-pointer flex-1 min-w-44"
                  onChange={(e) => void handlePhotoFile(e.target.files?.[0])}
                />
                {photoUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPhotoUrl("")}>
                    Aýyr
                  </Button>
                )}
              </div>
              {photoBusy && <p className="text-xs text-primary">Surat ýüklenýär...</p>}
            </div>
          </div>
        </div>

        {/* Status selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Topardaky ýagdaýy</Label>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setStatus("active")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  status === "active"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserCheck className="size-3.5" /> Häzirki oýunçy
              </button>
              <button
                type="button"
                onClick={() => setStatus("former")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  status === "former"
                    ? "bg-amber-600 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Archive className="size-3.5" /> Öňki oýunçy
              </button>
            </div>
          </div>

          {teams && teams.length > 0 ? (
            <div className="space-y-1.5">
              <Label>Komanda</Label>
              <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Oýnan möwsümleri</Label>
              <Input
                value={seasonsPlayed}
                onChange={(e) => setSeasonsPlayed(e.target.value)}
                maxLength={60}
                placeholder="2022/2023 – 2025/2026"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <Label>Ady we Familiýasy *</Label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={120}
              placeholder="Aman Amanow"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Reýting</Label>
            <Input
              type="number"
              min={500}
              max={3000}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label>Sport görnüşi</Label>
            <Select value={sport} onValueChange={setSport}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_SPORTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {SPORT_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Belgi (№)</Label>
            <Input
              type="number"
              min={0}
              max={99}
              value={jersey}
              onChange={(e) => setJersey(e.target.value)}
              placeholder="7"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Pozisiýa / Dereje</Label>
            <Input
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              maxLength={50}
              placeholder="Hüjümçi / 1-nji stol"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Fakultet</Label>
            <Select value={facultySelect} onValueChange={setFacultySelect}>
              <SelectTrigger>
                <SelectValue placeholder="Fakultet saýlaň" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">Saýlanmadyk</SelectItem>
                {INSTITUT_FACULTIES.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
                <SelectItem value="_custom">Başga (özüm ýazjak)</SelectItem>
              </SelectContent>
            </Select>
            {facultySelect === "_custom" && (
              <Input
                value={facultyCustom}
                onChange={(e) => setFacultyCustom(e.target.value)}
                maxLength={120}
                placeholder="Fakultetiň ady"
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Topar / Kurs</Label>
            <Input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={50}
              placeholder="NS-301 / 3-nji kurs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <Label>Doglan ýyly</Label>
            <Input
              type="number"
              min={1960}
              max={2018}
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              placeholder="2004"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Boýy (sm)</Label>
            <Input
              type="number"
              min={120}
              max={240}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="185"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Agramy (kg)</Label>
            <Input
              type="number"
              min={30}
              max={180}
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="76"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Telefon</Label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={32}
              placeholder="+993 65 ..."
            />
          </div>
        </div>

        {teams && teams.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Oýnan möwsümleri</Label>
              <Input
                value={seasonsPlayed}
                onChange={(e) => setSeasonsPlayed(e.target.value)}
                maxLength={60}
                placeholder="2022/2023 – 2025/2026"
              />
            </div>
            {status === "former" && (
              <div className="space-y-1.5">
                <Label>Topardan çykan möwsümi</Label>
                <Select value={leftSeasonSelect} onValueChange={setLeftSeasonSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Möwsüm saýlaň" />
                  </SelectTrigger>
                  <SelectContent>
                    {seasonNames.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                    <SelectItem value="_custom">Başga möwsüm</SelectItem>
                  </SelectContent>
                </Select>
                {leftSeasonSelect === "_custom" && (
                  <Input
                    value={leftSeasonCustom}
                    onChange={(e) => setLeftSeasonCustom(e.target.value)}
                    maxLength={32}
                    placeholder="Meselem: 2024/2025"
                  />
                )}
              </div>
            )}
          </div>
        )}

        {(!teams || teams.length === 0) && status === "former" && (
          <div className="space-y-1.5">
            <Label>Topardan çykan möwsümi</Label>
            <Select value={leftSeasonSelect} onValueChange={setLeftSeasonSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Möwsüm saýlaň" />
              </SelectTrigger>
              <SelectContent>
                {seasonNames.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
                <SelectItem value="_custom">Başga möwsüm</SelectItem>
              </SelectContent>
            </Select>
            {leftSeasonSelect === "_custom" && (
              <Input
                value={leftSeasonCustom}
                onChange={(e) => setLeftSeasonCustom(e.target.value)}
                maxLength={32}
                placeholder="2024/2025 (Uçurym / Geçdi)"
              />
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Oýunçy barada maglumat / Gazanan üstünlikleri</Label>
          <Textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Meselem: 2024/2025 möwsüminiň iň gowy oýunçysy, esasy hüjümçi..."
          />
        </div>
      </div>
      <DialogFooter>
        <Button onClick={submit} disabled={saving || photoBusy}>
          {saving ? "Saklanýar..." : "Sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export default TeamsPage;
