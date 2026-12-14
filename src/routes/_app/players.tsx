import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { ALL_SPORTS, SPORT_LABELS } from "@/lib/sports";
import { PlayerFormDialog, type Team, type TeamPlayer } from "@/routes/_app/teams";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Archive, Pencil, Plus, Search, Star, Trash2, User, UserCheck, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

type PlayerSortKey = "full_name" | "team" | "sport" | "position" | "status" | "rating";

function PlayersPage() {
  const { role } = useAuth();
  const [players, setPlayers] = useState<TeamPlayer[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "former" | "all">("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [tableSort, setTableSort] = useState<SortState<PlayerSortKey> | null>({
    key: "rating",
    dir: "desc",
  });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [dialogState, setDialogState] = useState<{ team: Team; player?: TeamPlayer } | null>(null);

  const canManage = role === "admin" || role === "coach";

  async function load() {
    setLoading(true);
    const [pRes, tRes] = await Promise.all([
      db.from("team_players").select("*").order("rating", { ascending: false }),
      db.from("teams").select("*").order("name", { ascending: true }),
    ]);
    if (pRes.error) toast.error(pRes.error.message);
    setPlayers((pRes.data ?? []) as TeamPlayer[]);
    setTeams((tRes.data ?? []) as Team[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const off = db.subscribe(["team_players", "teams"], () => load());
    return off;
  }, []);

  const teamsMap = useMemo(() => {
    const map: Record<string, Team> = {};
    teams.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teams]);

  const activeCount = useMemo(
    () => players.filter((p) => (p.status ?? "active") !== "former").length,
    [players],
  );
  const formerCount = useMemo(
    () => players.filter((p) => p.status === "former").length,
    [players],
  );

  const quickSortVal =
    tableSort?.key === "rating" && tableSort.dir === "desc"
      ? "rating_desc"
      : tableSort?.key === "full_name" && tableSort.dir === "asc"
        ? "name_asc"
        : tableSort?.key === "full_name" && tableSort.dir === "desc"
          ? "name_desc"
          : tableSort?.key === "team" && tableSort.dir === "asc"
            ? "team_asc"
            : "custom";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      const st = p.status === "former" ? "former" : "active";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      const sp = p.sport || teamsMap[p.team_id]?.sport || "voleybol";
      if (filter !== "all" && sp !== filter) return false;
      if (teamFilter !== "all" && p.team_id !== teamFilter) return false;
      if (!q) return true;
      const teamName = teamsMap[p.team_id]?.name ?? "";
      return (
        p.full_name.toLowerCase().includes(q) ||
        teamName.toLowerCase().includes(q) ||
        (p.group_name ?? "").toLowerCase().includes(q) ||
        (p.faculty ?? "").toLowerCase().includes(q) ||
        (p.position ?? "").toLowerCase().includes(q) ||
        (p.seasons_played ?? "").toLowerCase().includes(q)
      );
    });
    return sortRows(list, tableSort, (p, key) => {
      switch (key) {
        case "full_name":
          return p.full_name;
        case "team":
          return teamsMap[p.team_id]?.name ?? "";
        case "sport":
          return SPORT_LABELS[p.sport || teamsMap[p.team_id]?.sport || "voleybol"] ?? "";
        case "position":
          return [p.group_name, p.position, p.faculty].filter(Boolean).join(" ");
        case "status":
          return p.status === "former" ? "Öňki" : "Häzirki";
        case "rating":
          return p.rating ?? 1000;
      }
    });
  }, [players, teamsMap, statusFilter, filter, teamFilter, search, tableSort]);

  const allSelected = filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id));

  async function executeDelete() {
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
    toast.success(`${body?.deleted ?? ids.length} oýunçy pozuldy`);
    setSelectedIds([]);
    load();
  }

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight">Oýunçylar we Reýting</h1>
          <p className="text-muted-foreground mt-1.5">
            Häzirki we öňki oýunçylaryň düzümi, suratlary, şahsy maglumatlary hem-de reýtingleri.
          </p>
        </div>
        {canManage && teams.length > 0 && (
          <Button
            className="gap-2 shrink-0"
            onClick={() => {
              const target = (teamFilter !== "all" ? teamsMap[teamFilter] : null) ?? teams[0];
              if (target) setDialogState({ team: target });
            }}
          >
            <Plus className="size-4" /> Oýunçy goş
          </Button>
        )}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="all">Ähli sportlar ({players.length})</TabsTrigger>
            {ALL_SPORTS.map((s) => (
              <TabsTrigger key={s} value={s}>
                {SPORT_LABELS[s]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="inline-flex items-center rounded-lg border bg-card p-1 self-start">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              statusFilter === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="size-3.5" /> Ählisi ({players.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("active")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              statusFilter === "active" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <UserCheck className="size-3.5" /> Häzirki ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("former")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              statusFilter === "former" ? "bg-amber-600 text-white" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Archive className="size-3.5" /> Öňki ({formerCount})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56 max-w-sm">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Oýunçy, fakultet ýa-da komanda boýunça gözleg..."
            className="pl-9 h-9"
          />
        </div>
        <Select value={teamFilter} onValueChange={setTeamFilter}>
          <SelectTrigger className="w-48 h-9">
            <SelectValue placeholder="Komanda boýunça" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli komandalar</SelectItem>
            {teams.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={quickSortVal}
          onValueChange={(v) => {
            if (v === "rating_desc") setTableSort({ key: "rating", dir: "desc" });
            else if (v === "name_asc") setTableSort({ key: "full_name", dir: "asc" });
            else if (v === "name_desc") setTableSort({ key: "full_name", dir: "desc" });
            else if (v === "team_asc") setTableSort({ key: "team", dir: "asc" });
          }}
        >
          <SelectTrigger className="w-48 h-9 text-xs">
            <SelectValue placeholder="Tertiple" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="rating_desc">Reýting boýunça</SelectItem>
            <SelectItem value="name_asc">A–Z (Oýunçy ady)</SelectItem>
            <SelectItem value="name_desc">Z–A (Oýunçy ady)</SelectItem>
            <SelectItem value="team_asc">A–Z (Komanda boýunça)</SelectItem>
            {quickSortVal === "custom" && <SelectItem value="custom">Sütün tertibi</SelectItem>}
          </SelectContent>
        </Select>
        {canManage && selectedIds.length > 0 && (
          <Button
            size="sm"
            variant="destructive"
            className="gap-1.5"
            onClick={() => setConfirmDelete(selectedIds)}
          >
            <Trash2 className="size-3.5" /> Saýlananlary poz ({selectedIds.length})
          </Button>
        )}
      </div>

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center">
            <User className="size-10 mx-auto text-muted-foreground/60" />
            <p className="mt-4 font-semibold">Oýunçy tapylmady</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={(chk) =>
                        setSelectedIds(chk ? filtered.map((p) => p.id) : [])
                      }
                      aria-label="Ählisini saýla"
                    />
                  </TableHead>
                )}
                <TableHead className="w-12">#</TableHead>
                <SortableHead
                  label="Oýunçy"
                  sortKey="full_name"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Komanda"
                  sortKey="team"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Sport"
                  sortKey="sport"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Pozisiýa / Maglumat"
                  sortKey="position"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Ýagdaý / Möwsüm"
                  sortKey="status"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Reýting"
                  sortKey="rating"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                  align="right"
                />
                {canManage && <TableHead className="w-20" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p, idx) => {
                const team = teamsMap[p.team_id];
                const sp = p.sport || team?.sport || "voleybol";
                const isFormer = p.status === "former";
                return (
                  <TableRow key={p.id}>
                    {canManage && (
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
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="font-medium">
                      <Link to={`/players/${p.id}`} className="flex items-center gap-2.5 hover:underline">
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
                          {p.jersey_number != null && (
                            <div className="text-[11px] font-mono text-muted-foreground">
                              № {p.jersey_number}
                            </div>
                          )}
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell>
                      {team ? (
                        <Link to={`/teams/${team.id}`} className="flex items-center gap-2 hover:underline text-sm">
                          {team.logo_url && (
                            <img src={team.logo_url} alt={team.name} className="size-5 rounded object-contain" />
                          )}
                          <span>{team.name}</span>
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {SPORT_LABELS[sp] ?? sp}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div>{[p.group_name, p.position].filter(Boolean).join(" · ") || "—"}</div>
                      {(p.faculty || p.height_cm || p.birth_year) && (
                        <div className="text-[11px] opacity-80 truncate max-w-56">
                          {[
                            p.faculty,
                            p.birth_year ? `${p.birth_year} ý.` : null,
                            p.height_cm ? `${p.height_cm} sm` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex flex-col items-start gap-0.5">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                            isFormer
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-primary/10 text-primary"
                          }`}
                        >
                          {isFormer ? "Öňki oýunçy" : "Häzirki"}
                        </span>
                        {(p.seasons_played || p.left_season) && (
                          <span className="text-[11px] text-muted-foreground">
                            {p.seasons_played || p.left_season}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-primary tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Star className="size-3.5 text-gold" /> {p.rating ?? 1000}
                      </span>
                    </TableCell>
                    {canManage && (
                      <TableCell>
                        <div className="flex items-center justify-end gap-0.5">
                          {team && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setDialogState({ team, player: p })}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setConfirmDelete([p.id])}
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
      </Card>

      <Dialog open={!!dialogState} onOpenChange={(o) => !o && setDialogState(null)}>
        {dialogState && (
          <PlayerFormDialog
            team={dialogState.team}
            teams={teams}
            existing={dialogState.player}
            defaultSport={filter !== "all" ? filter : undefined}
            onSaved={() => {
              setDialogState(null);
              load();
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Oýunçylary pozmalymy?"
        description="Saýlanan oýunçylar bazadan pozular."
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

export default PlayersPage;
