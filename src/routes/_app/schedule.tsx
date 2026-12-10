import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { DEFAULT_SEASONS, INDIVIDUAL_SPORTS, SPORT_LABELS, teamParticipatesIn } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UpcomingCountdownWidget } from "@/components/countdown-widget";
import {
  MatchLineupEditor,
  type ClubPlayerLite,
  type MatchLineups,
} from "@/components/match-extras-editor";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, GitBranch, Search } from "lucide-react";

type MatchRow = {
  id: string;
  sport: SportKind;
  season?: string;
  round_number: number;
  team1_id: string | null;
  team2_id: string | null;
  player1_id: string | null;
  player2_id: string | null;
  match_date: string;
  match_time: string;
  duration_minutes: number;
  venue: string;
  referee: string | null;
  status: string;
  score1: number | null;
  score2: number | null;
  details: any;
};

type TeamRow = {
  id: string;
  name: string;
  sport: SportKind;
  sports?: string[] | null;
  logo_url?: string | null;
};

type ClubPlayerRow = ClubPlayerLite;

const STATUS_LABELS: Record<string, string> = {
  planned: "Meýilleşdirilen",
  ongoing: "Dowam edýär",
  completed: "Tamamlanan",
  cancelled: "Ýatyrylan",
};

function SchedulePage() {
  const { user, role } = useAuth();
  const canEdit = role === "admin" || role === "coach";

  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [clubPlayers, setClubPlayers] = useState<ClubPlayerRow[]>([]);
  const [individuals, setIndividuals] = useState<Array<{ id: string; full_name: string }>>([]);
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "name_asc" | "name_desc" | "venue_asc">("date_desc");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<MatchRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const loadAll = async () => {
    setLoading(true);
    const [mRes, tRes, cpRes, iRes] = await Promise.all([
      db.from("matches").select("*").order("match_date", { ascending: false }).order("match_time"),
      db.from("teams").select("id,name,sport,sports,logo_url").order("name"),
      db.from("team_players").select("id,team_id,full_name,sport,position,jersey_number").order("full_name"),
      db.from("individual_registrations").select("id,full_name"),
    ]);
    if (mRes.data) setMatches(mRes.data as any);
    if (tRes.data) setTeams(tRes.data as any);
    if (cpRes.data) setClubPlayers(cpRes.data as any);
    if (iRes.data) setIndividuals(iRes.data as any);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    const off = db.subscribe(["matches", "teams", "team_players", "individual_registrations"], () => loadAll());
    return off;
  }, []);

  const seasons = useMemo(() => {
    const set = new Set<string>(DEFAULT_SEASONS);
    matches.forEach((m) => m.season && set.add(m.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [matches]);

  const teamsMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);
  const indMap = useMemo(() => Object.fromEntries(individuals.map((i) => [i.id, i.full_name])), [individuals]);

  const nameOf = (m: MatchRow, side: 1 | 2) => {
    const tid = side === 1 ? m.team1_id : m.team2_id;
    const pid = side === 1 ? m.player1_id : m.player2_id;
    const boardPlayer = side === 1 ? m.details?.player1_name : m.details?.player2_name;
    if (tid) {
      const tName = teamsMap[tid] ?? "—";
      return boardPlayer ? `${tName} (${boardPlayer})` : tName;
    }
    if (pid) return indMap[pid] ?? "—";
    return "Garaşylýar";
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = matches.filter((m) => {
      if (sportFilter !== "all" && m.sport !== sportFilter) return false;
      if (seasonFilter !== "all" && (m.season ?? DEFAULT_SEASONS[0]) !== seasonFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (q) {
        const n1 = nameOf(m, 1).toLowerCase();
        const n2 = nameOf(m, 2).toLowerCase();
        const ven = (m.venue ?? "").toLowerCase();
        if (!n1.includes(q) && !n2.includes(q) && !ven.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === "date_desc") return list;
    return [...list].sort((a, b) => {
      if (sortBy === "date_asc") return a.match_date.localeCompare(b.match_date);
      if (sortBy === "name_asc") return nameOf(a, 1).localeCompare(nameOf(b, 1), "tk", { sensitivity: "base" });
      if (sortBy === "name_desc") return nameOf(b, 1).localeCompare(nameOf(a, 1), "tk", { sensitivity: "base" });
      if (sortBy === "venue_asc") return (a.venue ?? "").localeCompare(b.venue ?? "", "tk", { sensitivity: "base" });
      return 0;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, sportFilter, seasonFilter, statusFilter, search, sortBy, teamsMap, indMap]);

  const allSelected = filtered.length > 0 && filtered.every((m) => selectedIds.includes(m.id));

  const executeDelete = async () => {
    if (!confirmDelete || confirmDelete.length === 0) return;
    const ids = confirmDelete;
    setConfirmDelete(null);
    const res = await apiFetch("/api/db/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ table: "matches", ids }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast.error(body?.error?.message ?? "Pozup bolmady");
    toast.success(`${body?.deleted ?? ids.length} oýun pozuldy`);
    setSelectedIds([]);
    loadAll();
  };

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight">Raspisanýe</h1>
          <p className="text-muted-foreground mt-1.5">
            Oýun tertibi, bitewi komandalar, möwsüm arhiwi we meýdançalar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={seasonFilter} onValueChange={setSeasonFilter}>
            <SelectTrigger className="w-40">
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

          <Select value={sportFilter} onValueChange={setSportFilter}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Sport boýunça" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ähli sportlar</SelectItem>
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button asChild variant="outline" className="gap-2">
            <Link to={sportFilter !== "all" ? `/bracket?sport=${sportFilter}` : "/bracket"}>
              <GitBranch className="size-4" /> Liga shemasy
            </Link>
          </Button>

          {canEdit && (
            <ManualMatchDialog
              teams={teams}
              clubPlayers={clubPlayers}
              userId={user?.id ?? ""}
              onSaved={loadAll}
            />
          )}
        </div>
      </div>

      <UpcomingCountdownWidget
        matches={matches}
        resolveMatchTitle={(m) => `${nameOf(m, 1)} vs ${nameOf(m, 2)}`}
        sportFilter={sportFilter}
        compact
      />

      {/* Table filters & A-Z sorting */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52 max-w-xs">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Komanda ýa-da meýdança gözle..."
            className="pl-9 h-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44 h-9 text-xs">
            <SelectValue placeholder="Ýagdaý" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli ýagdaýlar</SelectItem>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
          <SelectTrigger className="w-48 h-9 text-xs">
            <SelectValue placeholder="Tertiple" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="date_desc">Täze seneler öňde</SelectItem>
            <SelectItem value="date_asc">Köne seneler öňde</SelectItem>
            <SelectItem value="name_asc">A–Z (Komandalar)</SelectItem>
            <SelectItem value="name_desc">Z–A (Komandalar)</SelectItem>
            <SelectItem value="venue_asc">A–Z (Meýdança)</SelectItem>
          </SelectContent>
        </Select>
        {(search || statusFilter !== "all" || sortBy !== "date_desc") && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 text-xs"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setSortBy("date_desc");
            }}
          >
            Filtrleri arassala
          </Button>
        )}
      </div>

      {canEdit && selectedIds.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5 text-sm">
          <span>
            Saýlanan: <strong>{selectedIds.length}</strong> oýun
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="destructive"
              className="gap-1.5"
              onClick={() => setConfirmDelete(selectedIds)}
            >
              <Trash2 className="size-3.5" /> Saýlananlary poz
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Arassala
            </Button>
          </div>
        </div>
      )}

      <div className="rounded-xl border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {canEdit && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(chk) =>
                      setSelectedIds(chk ? filtered.map((m) => m.id) : [])
                    }
                    aria-label="Ählisini saýla"
                  />
                </TableHead>
              )}
              <TableHead>Möwsüm</TableHead>
              <TableHead>Sport</TableHead>
              <TableHead>Tapgyr</TableHead>
              <TableHead>Sene / Wagt</TableHead>
              <TableHead>Komandalar</TableHead>
              <TableHead>Meýdança</TableHead>
              <TableHead>Ýagdaý</TableHead>
              {canEdit && <TableHead className="w-24">Amallar</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={canEdit ? 9 : 7} className="text-center py-8 text-muted-foreground">
                  Ýüklenýär...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canEdit ? 9 : 7} className="text-center py-8 text-muted-foreground">
                  Oýun tapylmady
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((m) => (
                <TableRow key={m.id}>
                  {canEdit && (
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(m.id)}
                        onCheckedChange={(chk) =>
                          setSelectedIds((prev) =>
                            chk ? [...prev, m.id] : prev.filter((x) => x !== m.id),
                          )
                        }
                        aria-label="Oýny saýla"
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {m.season ?? DEFAULT_SEASONS[0]}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap">{SPORT_LABELS[m.sport]}</TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {m.details?.stage === "bracket"
                      ? `Shema (${m.details?.bracket_round?.toUpperCase() ?? "Playoff"})`
                      : `Tur ${m.round_number}`}
                  </TableCell>
                  <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                    {m.match_date} · {m.match_time?.slice(0, 5)}
                  </TableCell>
                  <TableCell className="font-medium">
                    <div>
                      {nameOf(m, 1)} <span className="text-muted-foreground mx-1">vs</span> {nameOf(m, 2)}
                    </div>
                    {(m.details?.mvp_player_name || m.details?.lineups?.team1?.length || m.details?.lineups?.team2?.length) && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {m.details?.mvp_player_name && <span>MVP: {m.details.mvp_player_name}</span>}
                        {m.details?.mvp_player_name &&
                          (m.details?.lineups?.team1?.length || m.details?.lineups?.team2?.length) && (
                            <span> · </span>
                          )}
                        {(m.details?.lineups?.team1?.length || m.details?.lineups?.team2?.length) ? (
                          <span>
                            Düzüm: {(m.details?.lineups?.team1?.length ?? 0) + (m.details?.lineups?.team2?.length ?? 0)} oýunçy
                          </span>
                        ) : null}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>{m.venue}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    {STATUS_LABELS[m.status] ?? m.status}
                    {m.status === "completed" && m.score1 != null && m.score2 != null
                      ? ` (${m.score1}:${m.score2})`
                      : ""}
                  </TableCell>
                  {canEdit && (
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setEditing(m);
                            setEditOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => setConfirmDelete([m.id])}>
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <EditMatchDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        match={editing}
        teams={teams}
        clubPlayers={clubPlayers}
        onSaved={() => {
          setEditOpen(false);
          loadAll();
        }}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Oýunlary pozmalymy?"
        description="Saýlanan oýunlar raspisanýeden pozular."
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function ManualMatchDialog({
  teams,
  clubPlayers,
  userId,
  onSaved,
}: {
  teams: TeamRow[];
  clubPlayers: ClubPlayerRow[];
  userId: string;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="size-4" /> Oýun goş
        </Button>
      </DialogTrigger>
      <MatchForm
        teams={teams}
        clubPlayers={clubPlayers}
        userId={userId}
        onSaved={() => {
          setOpen(false);
          onSaved();
        }}
      />
    </Dialog>
  );
}

function EditMatchDialog({
  open,
  onOpenChange,
  match,
  teams,
  clubPlayers,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  match: MatchRow | null;
  teams: TeamRow[];
  clubPlayers: ClubPlayerRow[];
  onSaved: () => void;
}) {
  if (!match) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <MatchForm teams={teams} clubPlayers={clubPlayers} userId="" existing={match} onSaved={onSaved} />
    </Dialog>
  );
}

function MatchForm({
  teams,
  clubPlayers,
  userId,
  existing,
  onSaved,
}: {
  teams: TeamRow[];
  clubPlayers: ClubPlayerRow[];
  userId: string;
  existing?: MatchRow;
  onSaved: () => void;
}) {
  const [sport, setSport] = useState<SportKind>(existing?.sport ?? "voleybol");
  const [season, setSeason] = useState<string>(existing?.season ?? DEFAULT_SEASONS[0]);
  const [team1, setTeam1] = useState<string>(existing?.team1_id ?? "");
  const [team2, setTeam2] = useState<string>(existing?.team2_id ?? "");
  const [p1Id, setP1Id] = useState<string>(existing?.details?.team_player1_id ?? "");
  const [p2Id, setP2Id] = useState<string>(existing?.details?.team_player2_id ?? "");
  const [date, setDate] = useState(existing?.match_date ?? new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(existing?.match_time?.slice(0, 5) ?? "10:00");
  const [venue, setVenue] = useState(existing?.venue ?? "Esasy sport zaly");
  const [referee, setReferee] = useState(existing?.referee ?? "");
  const [status, setStatus] = useState(existing?.status ?? "planned");
  const [score1, setScore1] = useState<string>(existing?.score1?.toString() ?? "");
  const [score2, setScore2] = useState<string>(existing?.score2?.toString() ?? "");
  const [duration, setDuration] = useState(existing?.duration_minutes ?? 60);
  const [round, setRound] = useState(existing?.round_number ?? 1);
  const [lineups, setLineups] = useState<MatchLineups>({
    team1: Array.isArray(existing?.details?.lineups?.team1) ? existing.details.lineups.team1 : [],
    team2: Array.isArray(existing?.details?.lineups?.team2) ? existing.details.lineups.team2 : [],
  });
  const [busy, setBusy] = useState(false);

  const sportTeams = useMemo(
    () => teams.filter((t) => teamParticipatesIn(t, sport)),
    [teams, sport],
  );

  const isBoardSport = (INDIVIDUAL_SPORTS as readonly string[]).includes(sport);
  const team1Players = useMemo(
    () => clubPlayers.filter((p) => p.team_id === team1 && (!p.sport || p.sport === sport)),
    [clubPlayers, team1, sport],
  );
  const team2Players = useMemo(
    () => clubPlayers.filter((p) => p.team_id === team2 && (!p.sport || p.sport === sport)),
    [clubPlayers, team2, sport],
  );

  const handleSave = async () => {
    if (!team1 || !team2 || team1 === team2) {
      return toast.error("Iki dürli komanda saýlaň");
    }
    setBusy(true);
    const p1Obj = clubPlayers.find((p) => p.id === p1Id);
    const p2Obj = clubPlayers.find((p) => p.id === p2Id);
    const cleanLineups: MatchLineups = {
      team1: lineups.team1.filter((s) => s.player_name.trim()),
      team2: lineups.team2.filter((s) => s.player_name.trim()),
    };
    const nextDetails = {
      ...(existing?.details ?? {}),
      ...(p1Obj ? { team_player1_id: p1Obj.id, player1_name: p1Obj.full_name } : { team_player1_id: null, player1_name: null }),
      ...(p2Obj ? { team_player2_id: p2Obj.id, player2_name: p2Obj.full_name } : { team_player2_id: null, player2_name: null }),
      lineups: cleanLineups,
    };

    const payload: any = {
      sport,
      season: season.trim() || DEFAULT_SEASONS[0],
      round_number: round,
      match_date: date,
      match_time: time,
      venue,
      referee: referee || null,
      status,
      duration_minutes: duration,
      score1: score1 !== "" ? +score1 : null,
      score2: score2 !== "" ? +score2 : null,
      team1_id: team1,
      team2_id: team2,
      player1_id: null,
      player2_id: null,
      details: nextDetails,
    };
    let error;
    if (existing) {
      ({ error } = await db.from("matches").update(payload).eq("id", existing.id));
    } else {
      payload.created_by = userId;
      ({ error } = await db.from("matches").insert(payload));
    }
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(existing ? "Oýun täzelendi" : "Oýun goşuldy");
    onSaved();
  };

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{existing ? "Maçy üýtgetmek" : "Täze maç goşmak"}</DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Sport *</Label>
          <Select
            value={sport}
            onValueChange={(v) => {
              setSport(v as SportKind);
              setP1Id("");
              setP2Id("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label>Möwsüm *</Label>
            <Select value={season} onValueChange={setSeason}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEFAULT_SEASONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Tur</Label>
            <Input type="number" min={1} value={round} onChange={(e) => setRound(+e.target.value)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>1-nji komanda *</Label>
          <Select
            value={team1}
            onValueChange={(v) => {
              setTeam1(v);
              setP1Id("");
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Komanda saýlaň" />
            </SelectTrigger>
            <SelectContent>
              {sportTeams.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>2-nji komanda *</Label>
          <Select
            value={team2}
            onValueChange={(v) => {
              setTeam2(v);
              setP2Id("");
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Komanda saýlaň" />
            </SelectTrigger>
            <SelectContent>
              {sportTeams.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isBoardSport && (
          <>
            <div className="space-y-1.5">
              <Label>1-nji komandadan oýunçy (islege görä)</Label>
              <Select value={p1Id || "_none"} onValueChange={(v) => setP1Id(v === "_none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Oýunçy saýlaň" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">Komanda adyndan</SelectItem>
                  {team1Players.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>2-nji komandadan oýunçy (islege görä)</Label>
              <Select value={p2Id || "_none"} onValueChange={(v) => setP2Id(v === "_none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Oýunçy saýlaň" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">Komanda adyndan</SelectItem>
                  {team2Players.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <Label>Sene</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Wagt</Label>
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Dowamlylygy (min)</Label>
          <Input type="number" value={duration} onChange={(e) => setDuration(+e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Meýdança</Label>
          <Input value={venue} onChange={(e) => setVenue(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Eminçi</Label>
          <Input value={referee} onChange={(e) => setReferee(e.target.value)} placeholder="Adyny ýazyň" />
        </div>
        <div className="space-y-1.5">
          <Label>Ýagdaý</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Hasap 1</Label>
          <Input type="number" value={score1} onChange={(e) => setScore1(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Hasap 2</Label>
          <Input type="number" value={score2} onChange={(e) => setScore2(e.target.value)} />
        </div>
      </div>

      {(team1 || team2) && (
        <MatchLineupEditor
          sport={sport}
          team1Id={team1 || null}
          team2Id={team2 || null}
          team1Name={teams.find((t) => t.id === team1)?.name ?? "1-nji komanda"}
          team2Name={teams.find((t) => t.id === team2)?.name ?? "2-nji komanda"}
          clubPlayers={clubPlayers}
          value={lineups}
          onChange={setLineups}
        />
      )}

      <DialogFooter>
        <Button onClick={handleSave} disabled={busy}>
          {busy ? "Ýatda saklanýar..." : "Ýatda sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export default SchedulePage;
