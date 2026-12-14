import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { useSeasons } from "@/lib/use-seasons";
import {
  DEFAULT_SEASONS,
  HOLIDAY_CUSTOM_SPORTS,
  HOLIDAY_PRESETS,
  INDIVIDUAL_SPORTS,
  SCORE_UNIT_LABELS,
  SPORT_LABELS,
  formatMatchParticipantsFullList,
  formatMatchParticipantsTitle,
  formatMatchScoreSummary,
  getMatchParticipants,
  getMatchSportLabel,
  teamParticipatesIn,
  type HolidayParticipant,
} from "@/lib/sports";
import type { HolidayRow } from "@/routes/_app/holidays";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UpcomingCountdownWidget } from "@/components/countdown-widget";
import { HolidayParticipantsEditor } from "@/components/holiday-participants-editor";
import {
  MatchLineupEditor,
  type ClubPlayerLite,
  type MatchLineups,
} from "@/components/match-extras-editor";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, GitBranch, Search, PartyPopper } from "lucide-react";

type MatchRow = {
  id: string;
  sport: string;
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
  sport: string;
  sports?: string[] | null;
  logo_url?: string | null;
};

type VenueRow = {
  id: string;
  name: string;
  kind: string;
  active: boolean;
};

type ClubPlayerRow = ClubPlayerLite;

const STATUS_LABELS: Record<string, string> = {
  planned: "Meýilleşdirilen",
  ongoing: "Dowam edýär",
  completed: "Tamamlanan",
  cancelled: "Ýatyrylan",
};

type ProfileLite = {
  id: string;
  full_name?: string | null;
  username?: string;
  faculty?: string | null;
  team_name?: string | null;
};

type ScheduleSortKey = "season" | "sport" | "stage" | "date" | "teams" | "venue" | "status";

function SchedulePage() {
  const { user, role } = useAuth();
  const canEdit = role === "admin" || role === "coach";
  const { seasonNames, currentSeason } = useSeasons();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedHoliday = searchParams.get("holiday");

  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [venues, setVenues] = useState<VenueRow[]>([]);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [clubPlayers, setClubPlayers] = useState<ClubPlayerRow[]>([]);
  const [individuals, setIndividuals] = useState<Array<{ id: string; full_name: string; sport?: string | null }>>([]);
  const [profiles, setProfiles] = useState<ProfileLite[]>([]);
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState<ScheduleSortKey>>({ key: "date", dir: "desc" });
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<MatchRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [holidayDialogOpen, setHolidayDialogOpen] = useState(false);
  const [prefillHolidayName, setPrefillHolidayName] = useState<string | undefined>(undefined);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const loadAll = async () => {
    setLoading(true);
    const [mRes, tRes, cpRes, iRes, vRes, hRes, profRes] = await Promise.all([
      db.from("matches").select("*").order("match_date", { ascending: false }).order("match_time"),
      db.from("teams").select("id,name,sport,sports,logo_url").order("name"),
      db.from("team_players").select("id,team_id,full_name,sport,position,jersey_number").order("full_name"),
      db.from("individual_registrations").select("id,full_name,sport").order("full_name"),
      db.from("venues").select("id,name,kind,active").order("name"),
      db.from("holidays").select("*").order("holiday_date", { ascending: false }),
      db.from("profiles").select("id,full_name,username,faculty,team_name").order("full_name"),
    ]);
    if (mRes.data) setMatches(mRes.data as any);
    if (tRes.data) setTeams(tRes.data as any);
    if (cpRes.data) setClubPlayers(cpRes.data as any);
    if (iRes.data) setIndividuals(iRes.data as any);
    if (vRes.data) setVenues(vRes.data as any);
    if (hRes.data) setHolidays(hRes.data as any);
    if (profRes.data) setProfiles(profRes.data as any);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    const off = db.subscribe(
      ["matches", "teams", "team_players", "individual_registrations", "venues", "holidays", "profiles"],
      () => loadAll(),
    );
    return off;
  }, []);

  useEffect(() => {
    if (requestedHoliday && canEdit && !loading) {
      setPrefillHolidayName(requestedHoliday);
      setHolidayDialogOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("holiday");
      setSearchParams(nextParams, { replace: true });
    }
  }, [requestedHoliday, canEdit, loading, searchParams, setSearchParams]);

  const seasons = useMemo(() => {
    const set = new Set<string>(seasonNames);
    matches.forEach((m) => m.season && set.add(m.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [seasonNames, matches]);

  const teamsMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);
  const indMap = useMemo(() => Object.fromEntries(individuals.map((i) => [i.id, i.full_name])), [individuals]);

  const nameOf = (m: MatchRow, side: 1 | 2) => {
    const tid = side === 1 ? m.team1_id : m.team2_id;
    const pid = side === 1 ? m.player1_id : m.player2_id;
    const boardPlayer = side === 1 ? m.details?.player1_name : m.details?.player2_name;
    const customName = side === 1 ? m.details?.custom_team1_name : m.details?.custom_team2_name;
    if (tid) {
      const tName = teamsMap[tid] ?? "—";
      return boardPlayer ? `${tName} (${boardPlayer})` : tName;
    }
    if (pid) return indMap[pid] ?? "—";
    if (customName) return String(customName);
    return "Garaşylýar";
  };

  const stageLabelOf = (m: MatchRow) => {
    if (m.details?.stage === "holiday") {
      return m.details?.holiday_name ? `Baýramçylyk · ${m.details.holiday_name}` : "Baýramçylyk oýny";
    }
    if (m.details?.stage === "bracket") {
      return `Shema (${m.details?.bracket_round?.toUpperCase() ?? "Playoff"})`;
    }
    return `Tur ${m.round_number}`;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = matches.filter((m) => {
      if (sportFilter !== "all" && m.sport !== sportFilter) return false;
      if (seasonFilter !== "all" && (m.season ?? currentSeason ?? DEFAULT_SEASONS[0]) !== seasonFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      const stage = m.details?.stage === "holiday" ? "holiday" : m.details?.stage === "bracket" ? "bracket" : "league";
      if (stageFilter !== "all" && stage !== stageFilter) return false;
      if (q) {
        const partText = formatMatchParticipantsFullList(m, teamsMap, indMap).toLowerCase();
        const ven = (m.venue ?? "").toLowerCase();
        const hol = String(m.details?.holiday_name ?? "").toLowerCase();
        const spLabel = getMatchSportLabel(m).toLowerCase();
        if (!partText.includes(q) && !ven.includes(q) && !hol.includes(q) && !spLabel.includes(q)) return false;
      }
      return true;
    });

    return sortRows(list, sort, (m, key) => {
      switch (key) {
        case "season":
          return m.season ?? currentSeason ?? DEFAULT_SEASONS[0];
        case "sport":
          return getMatchSportLabel(m);
        case "stage":
          return stageLabelOf(m);
        case "date":
          return `${m.match_date} ${m.match_time ?? ""}`;
        case "teams":
          return formatMatchParticipantsTitle(m, teamsMap, indMap);
        case "venue":
          return m.venue ?? "";
        case "status":
          return STATUS_LABELS[m.status] ?? m.status;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, sportFilter, seasonFilter, statusFilter, stageFilter, search, sort, teamsMap, indMap, currentSeason]);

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
            Oýun tertibi, baýramçylyk bir gezeklik ýaryşlar, möwsüm arhiwi we meýdançalar.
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
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Sport boýunça" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ähli sportlar</SelectItem>
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
              <SelectItem value="custom">Ýörite sportlar (Baýramçylyk)</SelectItem>
            </SelectContent>
          </Select>

          <Button asChild variant="outline" className="gap-2">
            <Link to={sportFilter !== "all" && sportFilter !== "custom" ? `/bracket?sport=${sportFilter}` : "/bracket"}>
              <GitBranch className="size-4" /> Liga shemasy
            </Link>
          </Button>

          {canEdit && (
            <>
              <ManualMatchDialog
                teams={teams}
                venues={venues}
                holidays={holidays}
                seasons={seasons}
                currentSeason={currentSeason}
                clubPlayers={clubPlayers}
                individuals={individuals}
                profiles={profiles}
                teamsMap={teamsMap}
                userId={user?.id ?? ""}
                defaultStage="holiday"
                initialHolidayName={prefillHolidayName}
                controlledOpen={holidayDialogOpen}
                onControlledOpenChange={(o) => {
                  setHolidayDialogOpen(o);
                  if (!o) setPrefillHolidayName(undefined);
                }}
                buttonLabel="Baýramçylyk oýny goş"
                buttonVariant="outline"
                onSaved={loadAll}
              />
              <ManualMatchDialog
                teams={teams}
                venues={venues}
                holidays={holidays}
                seasons={seasons}
                currentSeason={currentSeason}
                clubPlayers={clubPlayers}
                individuals={individuals}
                profiles={profiles}
                teamsMap={teamsMap}
                userId={user?.id ?? ""}
                defaultStage="league"
                buttonLabel="Oýun goş"
                buttonVariant="default"
                onSaved={loadAll}
              />
            </>
          )}
        </div>
      </div>

      <UpcomingCountdownWidget
        matches={matches}
        resolveMatchTitle={(m) => formatMatchParticipantsTitle(m, teamsMap, indMap)}
        sportFilter={sportFilter}
        compact
      />

      {/* Table filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52 max-w-xs">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Komanda, baýramçylyk ýa meýdança..."
            className="pl-9 h-9"
          />
        </div>
        <Select value={stageFilter} onValueChange={setStageFilter}>
          <SelectTrigger className="w-48 h-9 text-xs">
            <SelectValue placeholder="Görnüş" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli oýun görnüşleri</SelectItem>
            <SelectItem value="league">Liga oýunlary</SelectItem>
            <SelectItem value="bracket">Pleý-off shemasy</SelectItem>
            <SelectItem value="holiday">Baýramçylyk (1 gezeklik)</SelectItem>
          </SelectContent>
        </Select>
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
        {(search || statusFilter !== "all" || stageFilter !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 text-xs"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setStageFilter("all");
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
              <SortableHead label="Möwsüm" sortKey="season" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} />
              <SortableHead label="Sport" sortKey="sport" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              <SortableHead label="Tapgyr / Görnüş" sortKey="stage" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              <SortableHead label="Sene / Wagt" sortKey="date" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} />
              <SortableHead label="Komandalar" sortKey="teams" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              <SortableHead label="Meýdança" sortKey="venue" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              <SortableHead label="Ýagdaý" sortKey="status" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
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
              filtered.map((m) => {
                const isHoliday = m.details?.stage === "holiday";
                return (
                  <TableRow key={m.id} className={isHoliday ? "bg-amber-500/[0.04]" : undefined}>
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
                      {m.season ?? currentSeason ?? DEFAULT_SEASONS[0]}
                    </TableCell>
                    <TableCell className="font-medium whitespace-nowrap">
                      <span>{getMatchSportLabel(m)}</span>
                      {m.sport === "custom" && (
                        <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          Ýörite
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {isHoliday ? (
                        <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 gap-1">
                          <PartyPopper className="size-3" />
                          {m.details?.holiday_name || "Baýramçylyk oýny"}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">{stageLabelOf(m)}</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                      {m.match_date} · {m.match_time?.slice(0, 5)}
                    </TableCell>
                    <TableCell className="font-medium">
                      {getMatchParticipants(m).length > 2 ? (
                        <div>
                          <div>{formatMatchParticipantsTitle(m, teamsMap, indMap)}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2 max-w-[360px]">
                            {formatMatchParticipantsFullList(m, teamsMap, indMap)}
                          </div>
                        </div>
                      ) : (
                        <div>
                          {nameOf(m, 1)} <span className="text-muted-foreground mx-1">vs</span> {nameOf(m, 2)}
                        </div>
                      )}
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
                      {m.status === "completed" ? ` (${formatMatchScoreSummary(m)})` : ""}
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
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <EditMatchDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        match={editing}
        teams={teams}
        venues={venues}
        holidays={holidays}
        seasons={seasons}
        currentSeason={currentSeason}
        clubPlayers={clubPlayers}
        individuals={individuals}
        profiles={profiles}
        teamsMap={teamsMap}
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
  venues,
  holidays,
  seasons,
  currentSeason,
  clubPlayers,
  individuals,
  profiles,
  teamsMap,
  userId,
  defaultStage = "league",
  initialHolidayName,
  controlledOpen,
  onControlledOpenChange,
  buttonLabel = "Oýun goş",
  buttonVariant = "default",
  onSaved,
}: {
  teams: TeamRow[];
  venues: VenueRow[];
  holidays: HolidayRow[];
  seasons: string[];
  currentSeason: string;
  clubPlayers: ClubPlayerRow[];
  individuals: Array<{ id: string; full_name: string; sport?: string | null }>;
  profiles: ProfileLite[];
  teamsMap: Record<string, string>;
  userId: string;
  defaultStage?: "league" | "holiday";
  initialHolidayName?: string;
  controlledOpen?: boolean;
  onControlledOpenChange?: (b: boolean) => void;
  buttonLabel?: string;
  buttonVariant?: "default" | "outline";
  onSaved: () => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (b: boolean) => {
    if (onControlledOpenChange) onControlledOpenChange(b);
    else setInternalOpen(b);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} className="gap-2">
          {defaultStage === "holiday" ? <PartyPopper className="size-4 text-amber-500" /> : <Plus className="size-4" />}
          {buttonLabel}
        </Button>
      </DialogTrigger>
      {open && (
        <MatchForm
          teams={teams}
          venues={venues}
          holidays={holidays}
          seasons={seasons}
          currentSeason={currentSeason}
          clubPlayers={clubPlayers}
          individuals={individuals}
          profiles={profiles}
          teamsMap={teamsMap}
          userId={userId}
          defaultStage={defaultStage}
          initialHolidayName={initialHolidayName}
          onSaved={() => {
            setOpen(false);
            onSaved();
          }}
        />
      )}
    </Dialog>
  );
}

function EditMatchDialog({
  open,
  onOpenChange,
  match,
  teams,
  venues,
  holidays,
  seasons,
  currentSeason,
  clubPlayers,
  individuals,
  profiles,
  teamsMap,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  match: MatchRow | null;
  teams: TeamRow[];
  venues: VenueRow[];
  holidays: HolidayRow[];
  seasons: string[];
  currentSeason: string;
  clubPlayers: ClubPlayerRow[];
  individuals: Array<{ id: string; full_name: string; sport?: string | null }>;
  profiles: ProfileLite[];
  teamsMap: Record<string, string>;
  onSaved: () => void;
}) {
  if (!match || !open) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <MatchForm
        teams={teams}
        venues={venues}
        holidays={holidays}
        seasons={seasons}
        currentSeason={currentSeason}
        clubPlayers={clubPlayers}
        individuals={individuals}
        profiles={profiles}
        teamsMap={teamsMap}
        userId=""
        existing={match}
        onSaved={onSaved}
      />
    </Dialog>
  );
}

function MatchForm({
  teams,
  venues,
  holidays,
  seasons,
  currentSeason,
  clubPlayers,
  individuals,
  profiles,
  teamsMap,
  userId,
  existing,
  defaultStage = "league",
  initialHolidayName: propInitialHolidayName,
  onSaved,
}: {
  teams: TeamRow[];
  venues: VenueRow[];
  holidays: HolidayRow[];
  seasons: string[];
  currentSeason: string;
  clubPlayers: ClubPlayerRow[];
  individuals: Array<{ id: string; full_name: string; sport?: string | null }>;
  profiles: ProfileLite[];
  teamsMap: Record<string, string>;
  userId: string;
  existing?: MatchRow;
  defaultStage?: "league" | "holiday";
  initialHolidayName?: string;
  onSaved: () => void;
}) {
  const initialStage: "league" | "holiday" =
    existing?.details?.stage === "holiday"
      ? "holiday"
      : existing
        ? "league"
        : defaultStage;

  const activeVenues = useMemo(
    () => venues.filter((v) => v.active !== false),
    [venues],
  );
  const activeHolidays = useMemo(
    () => holidays.filter((h) => h.active !== false),
    [holidays],
  );
  const holidayOptions = useMemo(() => {
    if (activeHolidays.length > 0) return activeHolidays;
    return HOLIDAY_PRESETS.map((name, i) => ({
      id: `fallback-${i}`,
      name,
      holiday_date: null,
      default_sport: "voleybol",
      custom_sport_name: null,
      description: null,
      active: true,
    })) as HolidayRow[];
  }, [activeHolidays]);

  const initialVenue = existing?.venue ?? activeVenues[0]?.name ?? "Esasy sport zaly";
  const initialVenueInList = activeVenues.some((v) => v.name === initialVenue);

  const resolvedStartHoliday =
    existing?.details?.holiday_name ??
    propInitialHolidayName ??
    holidayOptions[0]?.name ??
    HOLIDAY_PRESETS[0];
  const matchedInitialHoliday = holidayOptions.find((h) => h.name === resolvedStartHoliday);
  const initialHolidayPreset = matchedInitialHoliday ? matchedInitialHoliday.name : "_custom";

  const initialSport =
    existing?.sport ??
    (initialStage === "holiday" && matchedInitialHoliday?.default_sport
      ? matchedInitialHoliday.default_sport
      : "voleybol");

  const initialCustomSport =
    existing?.details?.custom_sport_name ??
    (initialStage === "holiday" && matchedInitialHoliday?.default_sport === "custom"
      ? matchedInitialHoliday.custom_sport_name
      : "") ??
    "";

  const [matchMode, setMatchMode] = useState<"league" | "holiday">(initialStage);
  const [holidayPreset, setHolidayPreset] = useState<string>(initialHolidayPreset);
  const [holidayCustom, setHolidayCustom] = useState<string>(
    initialHolidayPreset === "_custom" ? String(resolvedStartHoliday) : "",
  );
  const [eventKind, setEventKind] = useState<"single_match" | "holiday_cup">(
    existing?.details?.event_kind === "holiday_cup" ? "holiday_cup" : "single_match",
  );
  const [excludeFromLeague, setExcludeFromLeague] = useState<boolean>(
    existing?.details?.exclude_from_league !== false,
  );

  const [sport, setSport] = useState<string>(initialSport);
  const [customSportPreset, setCustomSportPreset] = useState<string>(() => {
    const val = initialCustomSport || HOLIDAY_CUSTOM_SPORTS[0];
    return (HOLIDAY_CUSTOM_SPORTS as readonly string[]).includes(val) ? val : "_manual";
  });
  const [customSportText, setCustomSportText] = useState<string>(initialCustomSport);
  const [season, setSeason] = useState<string>(existing?.season ?? currentSeason ?? DEFAULT_SEASONS[0]);

  const [team1, setTeam1] = useState<string>(
    existing?.team1_id ?? (existing?.details?.custom_team1_name ? "_custom" : ""),
  );
  const [team2, setTeam2] = useState<string>(
    existing?.team2_id ?? (existing?.details?.custom_team2_name ? "_custom" : ""),
  );
  const [customTeam1, setCustomTeam1] = useState<string>(existing?.details?.custom_team1_name ?? "");
  const [customTeam2, setCustomTeam2] = useState<string>(existing?.details?.custom_team2_name ?? "");

  const [p1Id, setP1Id] = useState<string>(existing?.details?.team_player1_id ?? "");
  const [p2Id, setP2Id] = useState<string>(existing?.details?.team_player2_id ?? "");
  const [date, setDate] = useState(
    existing?.match_date ??
      (initialStage === "holiday" && matchedInitialHoliday?.holiday_date
        ? matchedInitialHoliday.holiday_date
        : new Date().toISOString().slice(0, 10)),
  );
  const [time, setTime] = useState(existing?.match_time?.slice(0, 5) ?? "10:00");

  const [venueSelect, setVenueSelect] = useState<string>(
    initialVenueInList || activeVenues.length === 0 ? initialVenue : "_custom",
  );
  const [customVenue, setCustomVenue] = useState<string>(
    !initialVenueInList && activeVenues.length > 0 ? initialVenue : "",
  );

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
  const [participants, setParticipants] = useState<HolidayParticipant[]>(() => {
    const existingList = existing ? getMatchParticipants(existing) : [];
    if (existingList.length > 0) return existingList;
    if (existing?.sport === "custom") {
      const legacy: HolidayParticipant[] = [];
      if (existing.team1_id) {
        legacy.push({
          id: "legacy-1",
          kind: "team",
          ref_id: existing.team1_id,
          name: teamsMap[existing.team1_id] ?? "Komanda 1",
          team_id: existing.team1_id,
          team_name: teamsMap[existing.team1_id] ?? null,
          score: existing.score1 ?? null,
          rank: null,
        });
      } else if (existing.details?.custom_team1_name) {
        legacy.push({
          id: "legacy-1",
          kind: "free",
          ref_id: null,
          name: String(existing.details.custom_team1_name),
          team_id: null,
          team_name: "Erkin gatnaşyjy",
          score: existing.score1 ?? null,
          rank: null,
        });
      }
      if (existing.team2_id) {
        legacy.push({
          id: "legacy-2",
          kind: "team",
          ref_id: existing.team2_id,
          name: teamsMap[existing.team2_id] ?? "Komanda 2",
          team_id: existing.team2_id,
          team_name: teamsMap[existing.team2_id] ?? null,
          score: existing.score2 ?? null,
          rank: null,
        });
      } else if (existing.details?.custom_team2_name) {
        legacy.push({
          id: "legacy-2",
          kind: "free",
          ref_id: null,
          name: String(existing.details.custom_team2_name),
          team_id: null,
          team_name: "Erkin gatnaşyjy",
          score: existing.score2 ?? null,
          rank: null,
        });
      }
      return legacy;
    }
    return [];
  });
  const [scoreUnit, setScoreUnit] = useState<string>(String(existing?.details?.score_unit ?? "utuk"));
  const [busy, setBusy] = useState(false);

  const handleHolidayPresetChange = (val: string) => {
    setHolidayPreset(val);
    if (val === "_custom") return;
    const found = holidayOptions.find((h) => h.name === val);
    if (!found) return;
    if (found.default_sport) {
      setSport(found.default_sport);
      if (found.default_sport === "custom") {
        const cs = found.custom_sport_name?.trim() || HOLIDAY_CUSTOM_SPORTS[0];
        if ((HOLIDAY_CUSTOM_SPORTS as readonly string[]).includes(cs)) {
          setCustomSportPreset(cs);
          setCustomSportText(cs);
        } else {
          setCustomSportPreset("_manual");
          setCustomSportText(cs);
        }
      }
    }
    if (!existing && found.holiday_date) {
      setDate(found.holiday_date);
    }
  };

  const sportTeams = useMemo(
    () => teams.filter((t) => teamParticipatesIn(t, sport)),
    [teams, sport],
  );

  const isBoardSport = (INDIVIDUAL_SPORTS as readonly string[]).includes(sport);
  const team1Players = useMemo(
    () => (team1 && team1 !== "_custom" ? clubPlayers.filter((p) => p.team_id === team1 && (!p.sport || p.sport === sport || sport === "custom")) : []),
    [clubPlayers, team1, sport],
  );
  const team2Players = useMemo(
    () => (team2 && team2 !== "_custom" ? clubPlayers.filter((p) => p.team_id === team2 && (!p.sport || p.sport === sport || sport === "custom")) : []),
    [clubPlayers, team2, sport],
  );

  const isMultiParticipantSport = sport === "custom";

  const handleSave = async () => {
    const finalVenue = (venueSelect === "_custom" ? customVenue : venueSelect).trim();
    if (!finalVenue) return toast.error("Meýdança saýlaň ýa-da adyny ýazyň");

    const finalHolidayName = (holidayPreset === "_custom" ? holidayCustom : holidayPreset).trim();
    if (matchMode === "holiday" && !finalHolidayName) {
      return toast.error("Baýramçylygyň ýa-da ýaryşyň adyny giriziň");
    }

    const finalCustomSport =
      sport === "custom"
        ? (customSportPreset === "_manual" ? customSportText : customSportPreset).trim()
        : "";
    if (sport === "custom" && !finalCustomSport) {
      return toast.error("Ýörite sport görnüşiniň adyny giriziň (meselem: Estafeta)");
    }

    let resolvedT1Id: string | null = null;
    let resolvedT2Id: string | null = null;
    let resolvedCustomT1 = "";
    let resolvedCustomT2 = "";
    let savedScore1: number | null = score1 !== "" ? +score1 : null;
    let savedScore2: number | null = score2 !== "" ? +score2 : null;
    let cleanParticipants: HolidayParticipant[] | null = null;
    let winnerName: string | null = existing?.details?.winner_name ?? null;

    if (isMultiParticipantSport) {
      cleanParticipants = participants
        .filter((p) => p.name.trim())
        .map((p) => ({ ...p, name: p.name.trim() }));
      if (cleanParticipants.length < 2) {
        return toast.error("Başga sport üçin azyndan 2 komanda ýa-da oýunçy goşuň");
      }

      if (status === "completed") {
        const hasScores = cleanParticipants.some((p) => p.score != null);
        if (hasScores) {
          const asc = scoreUnit === "sekunt";
          const ranked = [...cleanParticipants].sort((a, b) => {
            const sa = a.score ?? (asc ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
            const sb = b.score ?? (asc ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
            return asc ? sa - sb : sb - sa;
          });
          ranked.forEach((r, idx) => {
            if (r.rank == null) r.rank = idx + 1;
          });
          cleanParticipants = ranked;
          savedScore1 = ranked[0]?.score ?? null;
          savedScore2 = ranked[1]?.score ?? null;
          winnerName = ranked[0]?.name ?? null;
        } else {
          cleanParticipants = cleanParticipants.map((p, idx) => ({
            ...p,
            rank: p.rank ?? idx + 1,
          }));
          savedScore1 = null;
          savedScore2 = null;
        }
      }

      const bothAreTwoTeams =
        cleanParticipants.length === 2 &&
        cleanParticipants[0].kind === "team" &&
        cleanParticipants[0].ref_id &&
        cleanParticipants[1].kind === "team" &&
        cleanParticipants[1].ref_id;

      if (bothAreTwoTeams) {
        resolvedT1Id = cleanParticipants[0].ref_id ?? null;
        resolvedT2Id = cleanParticipants[1].ref_id ?? null;
      }
    } else {
      resolvedT1Id = team1 && team1 !== "_custom" ? team1 : null;
      resolvedT2Id = team2 && team2 !== "_custom" ? team2 : null;
      resolvedCustomT1 = team1 === "_custom" ? customTeam1.trim() : "";
      resolvedCustomT2 = team2 === "_custom" ? customTeam2.trim() : "";

      if ((!resolvedT1Id && !resolvedCustomT1) || (!resolvedT2Id && !resolvedCustomT2)) {
        return toast.error("Iki gatnaşyjy tarapy saýlaň ýa-da adyny ýazyň");
      }
      if (resolvedT1Id && resolvedT2Id && resolvedT1Id === resolvedT2Id) {
        return toast.error("Iki dürli komanda saýlaň");
      }
    }

    setBusy(true);
    const p1Obj = !isMultiParticipantSport ? clubPlayers.find((p) => p.id === p1Id) : undefined;
    const p2Obj = !isMultiParticipantSport ? clubPlayers.find((p) => p.id === p2Id) : undefined;
    const cleanLineups: MatchLineups = isMultiParticipantSport
      ? { team1: [], team2: [] }
      : {
          team1: lineups.team1.filter((s) => s.player_name.trim()),
          team2: lineups.team2.filter((s) => s.player_name.trim()),
        };

    const existingStage = existing?.details?.stage;
    const nextStage =
      matchMode === "holiday"
        ? "holiday"
        : existingStage === "bracket"
          ? "bracket"
          : "league";

    const nextDetails: Record<string, any> = {
      ...(existing?.details ?? {}),
      stage: nextStage,
      ...(p1Obj ? { team_player1_id: p1Obj.id, player1_name: p1Obj.full_name } : { team_player1_id: null, player1_name: null }),
      ...(p2Obj ? { team_player2_id: p2Obj.id, player2_name: p2Obj.full_name } : { team_player2_id: null, player2_name: null }),
      custom_team1_name: resolvedCustomT1 || null,
      custom_team2_name: resolvedCustomT2 || null,
      lineups: cleanLineups,
    };

    if (sport === "custom" && finalCustomSport) {
      nextDetails.custom_sport_name = finalCustomSport;
      nextDetails.participants = cleanParticipants ?? [];
      nextDetails.score_unit = scoreUnit;
      nextDetails.winner_name = winnerName;
    } else {
      delete nextDetails.custom_sport_name;
      delete nextDetails.participants;
      delete nextDetails.winner_name;
    }

    if (matchMode === "holiday") {
      nextDetails.holiday_name = finalHolidayName;
      nextDetails.event_kind = eventKind;
      nextDetails.exclude_from_league = excludeFromLeague;
    } else {
      delete nextDetails.holiday_name;
      delete nextDetails.event_kind;
      delete nextDetails.exclude_from_league;
    }

    const payload: any = {
      sport,
      season: season.trim() || currentSeason || DEFAULT_SEASONS[0],
      round_number: round,
      match_date: date,
      match_time: time,
      venue: finalVenue,
      referee: referee || null,
      status,
      duration_minutes: duration,
      score1: savedScore1,
      score2: savedScore2,
      team1_id: resolvedT1Id,
      team2_id: resolvedT2Id,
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
    toast.success(existing ? "Oýun täzelendi" : matchMode === "holiday" ? "Baýramçylyk oýny goşuldy" : "Oýun goşuldy");
    onSaved();
  };

  const seasonOptions = Array.from(new Set([season, ...seasons, ...DEFAULT_SEASONS].filter(Boolean))).sort((a, b) =>
    b.localeCompare(a),
  );

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>
          {existing
            ? "Maçy üýtgetmek"
            : matchMode === "holiday"
              ? "Baýramçylyk bir gezeklik oýny goşmak"
              : "Täze maç goşmak"}
        </DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 space-y-1.5">
          <Label>Oýnuň görnüşi</Label>
          <Select
            value={matchMode}
            onValueChange={(v) => {
              const next = v as "league" | "holiday";
              setMatchMode(next);
              if (next === "league" && sport === "custom") {
                setSport("voleybol");
              }
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="league">Adaty / Liga oýny</SelectItem>
              <SelectItem value="holiday">Baýramçylyk / Bir gezeklik oýun (ýaryş)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {matchMode === "holiday" && (
          <div className="sm:col-span-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Baýramçylygyň / Ýaryşyň ady *</Label>
                  <Link to="/holidays" className="text-[11px] font-medium text-primary hover:underline">
                    Baýramçylyk dolandyryşy →
                  </Link>
                </div>
                <Select value={holidayPreset} onValueChange={handleHolidayPresetChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {holidayOptions.map((hp) => (
                      <SelectItem key={hp.id} value={hp.name}>
                        {hp.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="_custom">Başga baýramçylyk ady ýaz...</SelectItem>
                  </SelectContent>
                </Select>
                {holidayPreset === "_custom" && (
                  <Input
                    value={holidayCustom}
                    onChange={(e) => setHolidayCustom(e.target.value)}
                    placeholder="Baýramçylygyň adyny ýazyň"
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Çäre görnüşi</Label>
                <Select value={eventKind} onValueChange={(v) => setEventKind(v as "single_match" | "holiday_cup")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single_match">Bir gezeklik duşuşyk</SelectItem>
                    <SelectItem value="holiday_cup">Baýramçylyk kubogy</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
              <Checkbox checked={excludeFromLeague} onCheckedChange={(v) => setExcludeFromLeague(Boolean(v))} />
              <span>Liga tablisasyna hasaplama (diňe baýramçylyk bir gezeklik oýny hökmünde sakla)</span>
            </label>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Sport *</Label>
          <Select
            value={sport}
            onValueChange={(v) => {
              setSport(v);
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
              {(matchMode === "holiday" || sport === "custom") && (
                <SelectItem value="custom">Başga sport (Estafeta, Ylgaw...)</SelectItem>
              )}
            </SelectContent>
          </Select>
          {sport === "custom" && (
            <div className="space-y-2 pt-1">
              <Select value={customSportPreset} onValueChange={setCustomSportPreset}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Ýörite sport görnüşini saýlaň" />
                </SelectTrigger>
                <SelectContent>
                  {HOLIDAY_CUSTOM_SPORTS.map((cs) => (
                    <SelectItem key={cs} value={cs}>
                      {cs}
                    </SelectItem>
                  ))}
                  <SelectItem value="_manual">El bilen sport ady ýaz...</SelectItem>
                </SelectContent>
              </Select>
              {customSportPreset === "_manual" && (
                <Input
                  value={customSportText}
                  onChange={(e) => setCustomSportText(e.target.value)}
                  placeholder="Meselem: 4x100 estafeta, Kross ylgawy..."
                />
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label>Möwsüm *</Label>
            <Select value={season} onValueChange={setSeason}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {seasonOptions.map((s) => (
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

        {isMultiParticipantSport ? (
          <>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Ölçeg birligi (Netije görnüşi)</Label>
                <Select value={scoreUnit} onValueChange={setScoreUnit}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SCORE_UNIT_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end text-xs text-muted-foreground pb-1">
                {scoreUnit === "sekunt"
                  ? "Wagt ýaryşlarynda az sekunt görkezen ýeňýär."
                  : "Uly bal / aralyk ýa-da orun boýunça netije girizilýär."}
              </div>
            </div>
            <HolidayParticipantsEditor
              sportTeams={sportTeams}
              clubPlayers={clubPlayers}
              individuals={individuals}
              profiles={profiles}
              teamsMap={teamsMap}
              value={participants}
              onChange={setParticipants}
              showInlineScores={status === "completed"}
              scoreUnit={scoreUnit}
            />
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label>1-nji komanda / Tarap *</Label>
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
                  {matchMode === "holiday" && (
                    <SelectItem value="_custom">Ýörite tarap (el bilen ýaz)...</SelectItem>
                  )}
                </SelectContent>
              </Select>
              {team1 === "_custom" && (
                <Input
                  value={customTeam1}
                  onChange={(e) => setCustomTeam1(e.target.value)}
                  placeholder="Meselem: Mugallymlar ýygyndysy"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <Label>2-nji komanda / Tarap *</Label>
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
                  {matchMode === "holiday" && (
                    <SelectItem value="_custom">Ýörite tarap (el bilen ýaz)...</SelectItem>
                  )}
                </SelectContent>
              </Select>
              {team2 === "_custom" && (
                <Input
                  value={customTeam2}
                  onChange={(e) => setCustomTeam2(e.target.value)}
                  placeholder="Meselem: Talyplar ýygyndysy"
                />
              )}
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
          <Label>Meýdança *</Label>
          <Select value={venueSelect} onValueChange={setVenueSelect}>
            <SelectTrigger>
              <SelectValue placeholder="Meýdança saýlaň" />
            </SelectTrigger>
            <SelectContent>
              {activeVenues.map((v) => (
                <SelectItem key={v.id} value={v.name}>
                  {v.name}
                </SelectItem>
              ))}
              <SelectItem value="_custom">Başga meýdança ýaz...</SelectItem>
            </SelectContent>
          </Select>
          {venueSelect === "_custom" && (
            <Input
              value={customVenue}
              onChange={(e) => setCustomVenue(e.target.value)}
              placeholder="Meýdançanyň adyny ýazyň"
            />
          )}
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
        {!isMultiParticipantSport && (
          <>
            <div className="space-y-1.5">
              <Label>Hasap 1</Label>
              <Input type="number" value={score1} onChange={(e) => setScore1(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Hasap 2</Label>
              <Input type="number" value={score2} onChange={(e) => setScore2(e.target.value)} />
            </div>
          </>
        )}
      </div>

      {!isMultiParticipantSport && ((team1 && team1 !== "_custom") || (team2 && team2 !== "_custom")) && (
        <MatchLineupEditor
          sport={sport}
          team1Id={team1 !== "_custom" ? team1 || null : null}
          team2Id={team2 !== "_custom" ? team2 || null : null}
          team1Name={
            team1 === "_custom"
              ? customTeam1 || "1-nji tarap"
              : teams.find((t) => t.id === team1)?.name ?? "1-nji komanda"
          }
          team2Name={
            team2 === "_custom"
              ? customTeam2 || "2-nji tarap"
              : teams.find((t) => t.id === team2)?.name ?? "2-nji komanda"
          }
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
