import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { ALL_SPORTS, SPORT_LABELS } from "@/lib/sports";
import { PlayerFormDialog, type Team, type TeamPlayer } from "@/routes/_app/teams";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { Pencil, Plus, Search, Star, Trash2, User } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

function PlayersPage() {
  const { role } = useAuth();
  const [players, setPlayers] = useState<TeamPlayer[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"rating_desc" | "name_asc" | "name_desc" | "team_asc">("rating_desc");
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players
      .filter((p) => {
        const sp = p.sport || teamsMap[p.team_id]?.sport || "voleybol";
        if (filter !== "all" && sp !== filter) return false;
        if (teamFilter !== "all" && p.team_id !== teamFilter) return false;
        if (!q) return true;
        const teamName = teamsMap[p.team_id]?.name ?? "";
        return (
          p.full_name.toLowerCase().includes(q) ||
          teamName.toLowerCase().includes(q) ||
          (p.group_name ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "name_asc") {
          return a.full_name.localeCompare(b.full_name, "tk", { sensitivity: "base" });
        }
        if (sortBy === "name_desc") {
          return b.full_name.localeCompare(a.full_name, "tk", { sensitivity: "base" });
        }
        if (sortBy === "team_asc") {
          const tA = teamsMap[a.team_id]?.name ?? "";
          const tB = teamsMap[b.team_id]?.name ?? "";
          return (
            tA.localeCompare(tB, "tk", { sensitivity: "base" }) ||
            a.full_name.localeCompare(b.full_name, "tk", { sensitivity: "base" })
          );
        }
        return (b.rating ?? 1000) - (a.rating ?? 1000);
      });
  }, [players, teamsMap, filter, teamFilter, search, sortBy]);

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
            Bitewi komandalaryň ähli sport görnüşleri boýunça oýunçy düzümi we şahsy reýtingleri.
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

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="all">Ählisi ({players.length})</TabsTrigger>
          {ALL_SPORTS.map((s) => (
            <TabsTrigger key={s} value={s}>
              {SPORT_LABELS[s]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56 max-w-sm">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Oýunçy ýa-da komanda boýunça gözleg..."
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
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
          <SelectTrigger className="w-48 h-9 text-xs">
            <SelectValue placeholder="Tertiple" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="rating_desc">Reýting boýunça</SelectItem>
            <SelectItem value="name_asc">A–Z (Oýunçy ady)</SelectItem>
            <SelectItem value="name_desc">Z–A (Oýunçy ady)</SelectItem>
            <SelectItem value="team_asc">A–Z (Komanda boýunça)</SelectItem>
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
                <TableHead>Oýunçy</TableHead>
                <TableHead>Komanda</TableHead>
                <TableHead>Sport</TableHead>
                <TableHead>Topar / Pozisiýa</TableHead>
                <TableHead className="text-right">Reýting</TableHead>
                {canManage && <TableHead className="w-20" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p, idx) => {
                const team = teamsMap[p.team_id];
                const sp = p.sport || team?.sport || "voleybol";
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
                            className="size-7 rounded-full object-cover border"
                          />
                        ) : (
                          <div className="size-7 rounded-full bg-primary/10 text-primary grid place-items-center text-[10px] font-bold">
                            {p.full_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span>{p.full_name}</span>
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
                      {[p.group_name, p.position].filter(Boolean).join(" · ") || "—"}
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
