import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { useSeasons } from "@/lib/use-seasons";
import {
  DEFAULT_SEASONS,
  SCORE_UNIT_LABELS,
  SPORT_LABELS,
  formatMatchParticipantsFullList,
  formatMatchParticipantsTitle,
  formatMatchScoreSummary,
  getMatchParticipants,
  getMatchSportLabel,
  type HolidayParticipant,
} from "@/lib/sports";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import {
  buildScorersFromPlayerStats,
  initPlayerStatsFromDetails,
  MatchLineupEditor,
  MatchMvpPicker,
  MatchPlayerStatsEditor,
  type ClubPlayerLite,
  type MatchLineups,
  type MatchMvpValue,
  type PlayerMatchStatEntry,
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trophy, Pencil, Trash2, PartyPopper } from "lucide-react";

type Match = {
  id: string;
  sport: string;
  season?: string;
  round_number: number;
  match_date: string;
  match_time: string;
  venue: string;
  status: string;
  team1_id: string | null;
  team2_id: string | null;
  player1_id: string | null;
  player2_id: string | null;
  score1: number | null;
  score2: number | null;
  details: any;
};

const STATUS_LABEL: Record<string, string> = {
  planned: "Meýilleşdirilen",
  ongoing: "Dowam edýär",
  completed: "Tamamlanan",
  cancelled: "Ýatyrylan",
};

type ResultSortKey = "season" | "date" | "sport" | "round" | "teams" | "score" | "status";

function ResultsPage() {
  const { role } = useAuth();
  const canEdit = role === "admin" || role === "coach";
  const { seasonNames, currentSeason } = useSeasons();

  const [matches, setMatches] = useState<Match[]>([]);
  const [teams, setTeams] = useState<Record<string, string>>({});
  const [players, setPlayers] = useState<Record<string, string>>({});
  const [clubPlayers, setClubPlayers] = useState<ClubPlayerLite[]>([]);
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sort, setSort] = useState<SortState<ResultSortKey>>({ key: "date", dir: "desc" });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Match | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const load = async () => {
    setLoading(true);
    const [m, t, p, cp] = await Promise.all([
      db.from("matches").select("*").order("match_date", { ascending: false }).order("match_time"),
      db.from("teams").select("id,name"),
      db.from("individual_registrations").select("id,full_name"),
      db.from("team_players").select("id,team_id,full_name,sport,position,jersey_number").order("full_name"),
    ]);
    if (m.data) setMatches(m.data as any);
    if (t.data) setTeams(Object.fromEntries(t.data.map((x: any) => [x.id, x.name])));
    if (p.data) setPlayers(Object.fromEntries(p.data.map((x: any) => [x.id, x.full_name])));
    if (cp.data) setClubPlayers(cp.data as ClubPlayerLite[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const off = db.subscribe(["matches", "teams", "team_players"], () => load());
    return off;
  }, []);

  const seasons = useMemo(() => {
    const set = new Set<string>(seasonNames);
    matches.forEach((m) => m.season && set.add(m.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [seasonNames, matches]);

  const nameFor = (m: Match, side: 1 | 2) => {
    const tid = side === 1 ? m.team1_id : m.team2_id;
    const pid = side === 1 ? m.player1_id : m.player2_id;
    const board = side === 1 ? m.details?.player1_name : m.details?.player2_name;
    const custom = side === 1 ? m.details?.custom_team1_name : m.details?.custom_team2_name;
    if (tid) {
      const base = teams[tid] ?? "—";
      return board ? `${base} (${board})` : base;
    }
    if (pid) return players[pid] ?? "—";
    if (custom) return String(custom);
    return "—";
  };

  const filtered = useMemo(() => {
    const list = matches.filter((m) => {
      if (sportFilter !== "all" && m.sport !== sportFilter) return false;
      if (seasonFilter !== "all" && (m.season ?? currentSeason ?? DEFAULT_SEASONS[0]) !== seasonFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const partList = formatMatchParticipantsFullList(m, teams, players).toLowerCase();
        const hol = String(m.details?.holiday_name ?? "").toLowerCase();
        const sp = getMatchSportLabel(m).toLowerCase();
        if (!partList.includes(q) && !hol.includes(q) && !sp.includes(q)) return false;
      }
      return true;
    });
    return sortRows(list, sort, (m, key) => {
      switch (key) {
        case "season":
          return m.season ?? currentSeason ?? DEFAULT_SEASONS[0];
        case "date":
          return `${m.match_date} ${m.match_time ?? ""}`;
        case "sport":
          return getMatchSportLabel(m);
        case "round":
          return m.round_number;
        case "teams":
          return formatMatchParticipantsTitle(m, teams, players);
        case "score":
          return m.status === "completed" ? (m.score1 ?? 0) + (m.score2 ?? 0) : -1;
        case "status":
          return STATUS_LABEL[m.status] ?? m.status;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, sportFilter, seasonFilter, statusFilter, search, teams, players, sort, currentSeason]);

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
    load();
  };

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight flex items-center gap-3">
            <Trophy className="size-8 text-primary" />
            Netijeler we Möwsüm taryhy
          </h1>
          <p className="text-muted-foreground mt-1.5">
            Öňki we häzirki möwsümdäki oýunlaryň netijelerini halkara düzgünlerine laýyklykda gör we täzele.
          </p>
        </div>
      </div>

      <div className="flex gap-3 items-end flex-wrap">
        <div className="space-y-1">
          <Label className="text-xs">Möwsüm</Label>
          <Select value={seasonFilter} onValueChange={setSeasonFilter}>
            <SelectTrigger className="w-[155px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ähli möwsümler</SelectItem>
              {seasons.map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Sport</Label>
          <Select value={sportFilter} onValueChange={setSportFilter}>
            <SelectTrigger className="w-[185px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Hemmesi</SelectItem>
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
              <SelectItem value="custom">Ýörite sportlar (Baýramçylyk)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Status</Label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[165px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Hemmesi</SelectItem>
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 flex-1 min-w-[200px] max-w-sm">
          <Label className="text-xs">Gözleg</Label>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Komanda, oýunçy ýa baýramçylyk..."
          />
        </div>
        <div className="ml-auto text-sm text-muted-foreground">
          Jemi: <span className="font-semibold tabular-nums">{filtered.length}</span> oýun
        </div>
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

      <div className="rounded-2xl border bg-card overflow-x-auto">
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
              <SortableHead label="Sene" sortKey="date" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} />
              <SortableHead label="Sport" sortKey="sport" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              <SortableHead label="Tur" sortKey="round" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} align="center" />
              <SortableHead label="Oýun" sortKey="teams" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              <SortableHead label="Hasap" sortKey="score" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
              <SortableHead label="Status" sortKey="status" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
              {canEdit && <TableHead className="text-right">Hereketler</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={canEdit ? 9 : 7} className="text-center py-8 text-muted-foreground">Ýüklenýär…</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={canEdit ? 9 : 7} className="text-center py-8 text-muted-foreground">Oýun ýok</TableCell></TableRow>
            ) : filtered.map((m) => (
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
                <TableCell className="font-mono text-xs whitespace-nowrap">
                  {m.match_date}<br /><span className="text-muted-foreground">{m.match_time?.slice(0, 5)}</span>
                </TableCell>
                <TableCell><Badge variant="secondary">{getMatchSportLabel(m)}</Badge></TableCell>
                <TableCell className="text-center">{m.round_number}</TableCell>
                <TableCell className="font-medium">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{formatMatchParticipantsTitle(m, teams, players)}</span>
                    {m.details?.stage === "holiday" && (
                      <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 gap-1 text-[10px]">
                        <PartyPopper className="size-3" />
                        {m.details?.holiday_name || "Baýramçylyk"}
                      </Badge>
                    )}
                  </div>
                  {getMatchParticipants(m).length > 2 && (
                    <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2 max-w-[360px]">
                      {formatMatchParticipantsFullList(m, teams, players)}
                    </div>
                  )}
                  {(m.details?.mvp_player_name ||
                    m.details?.lineups?.team1?.length > 0 ||
                    m.details?.lineups?.team2?.length > 0) && (
                    <div className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-[340px]">
                      {m.details?.mvp_player_name && (
                        <span className="text-primary font-semibold">
                          MVP: {m.details.mvp_player_name}
                        </span>
                      )}
                      {m.details?.mvp_player_name &&
                        (m.details?.lineups?.team1?.length > 0 || m.details?.lineups?.team2?.length > 0) && (
                          <span> · </span>
                        )}
                      {(m.details?.lineups?.team1?.length > 0 || m.details?.lineups?.team2?.length > 0) && (
                        <span>
                          Pozisiýalar:{" "}
                          {(m.details?.lineups?.team1?.length ?? 0) +
                            (m.details?.lineups?.team2?.length ?? 0)}{" "}
                          oýunçy
                        </span>
                      )}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-center font-bold tabular-nums">
                  {formatMatchScoreSummary(m)}
                </TableCell>
                <TableCell>
                  <Badge variant={m.status === "completed" ? "default" : "outline"}>
                    {STATUS_LABEL[m.status] ?? m.status}
                  </Badge>
                </TableCell>
                {canEdit && (
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                        <Pencil className="size-3.5" /> Netije
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDelete([m.id])}>
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {editing && (
        <ResultDialog
          match={editing}
          matchTitle={formatMatchParticipantsTitle(editing, teams, players)}
          name1={nameFor(editing, 1)}
          name2={nameFor(editing, 2)}
          team1Name={editing.team1_id ? (teams[editing.team1_id] ?? nameFor(editing, 1)) : nameFor(editing, 1)}
          team2Name={editing.team2_id ? (teams[editing.team2_id] ?? nameFor(editing, 2)) : nameFor(editing, 2)}
          clubPlayers={clubPlayers}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Oýunlary pozmalymy?"
        description="Saýlanan oýun netijeleri pozular."
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

// =============== Result Dialogs ===============

function ResultDialog({
  match,
  matchTitle,
  name1,
  name2,
  team1Name,
  team2Name,
  clubPlayers,
  onClose,
  onSaved,
}: {
  match: Match;
  matchTitle: string;
  name1: string;
  name2: string;
  team1Name: string;
  team2Name: string;
  clubPlayers: ClubPlayerLite[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const participants = useMemo(() => getMatchParticipants(match), [match]);
  const mvpExtraCandidates = useMemo(
    () =>
      participants.map((p) => ({
        id: p.ref_id ?? p.id,
        name: p.name,
        subtitle: p.team_name ?? (p.kind === "team" ? "Komanda" : "Erkin oýunçy"),
        team_id: p.team_id ?? (p.kind === "team" ? p.ref_id ?? null : null),
      })),
    [participants],
  );

  const [mvp, setMvp] = useState<MatchMvpValue>({
    mvp_player_id: match.details?.mvp_player_id ?? null,
    mvp_player_name: match.details?.mvp_player_name ?? "",
    mvp_team_id: match.details?.mvp_team_id ?? null,
    mvp_note: match.details?.mvp_note ?? "",
  });

  const [lineups, setLineups] = useState<MatchLineups>({
    team1: Array.isArray(match.details?.lineups?.team1) ? match.details.lineups.team1 : [],
    team2: Array.isArray(match.details?.lineups?.team2) ? match.details.lineups.team2 : [],
  });

  const [playerStats, setPlayerStats] = useState<PlayerMatchStatEntry[]>(() =>
    initPlayerStatsFromDetails(match.details),
  );

  const cleanPlayerStats = playerStats
    .filter((s) => s.name.trim())
    .map((s) => ({
      ...s,
      name: s.name.trim(),
      goals: Math.max(0, Number(s.goals) || 0),
      assists: Math.max(0, Number(s.assists) || 0),
      yellow_cards: Math.max(0, Number(s.yellow_cards) || 0),
      red_cards: Math.max(0, Number(s.red_cards) || 0),
    }));

  const extraDetails = {
    mvp_player_id: mvp.mvp_player_id || null,
    mvp_player_name: mvp.mvp_player_name.trim() || null,
    mvp_team_id: mvp.mvp_team_id || null,
    mvp_team_name:
      mvp.mvp_team_id === match.team1_id
        ? team1Name
        : mvp.mvp_team_id === match.team2_id
          ? team2Name
          : participants.find((p) => p.team_id === mvp.mvp_team_id || p.ref_id === mvp.mvp_team_id)?.team_name ?? null,
    mvp_note: mvp.mvp_note?.trim() || null,
    lineups: {
      team1: lineups.team1.filter((s) => s.player_name.trim()),
      team2: lineups.team2.filter((s) => s.player_name.trim()),
    },
    player_stats: cleanPlayerStats,
    scorers: buildScorersFromPlayerStats(cleanPlayerStats),
  };

  const hasTeamSides = Boolean(match.team1_id || match.team2_id);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Netije, Iň gowy oýunçy we Pozisiýalar — {getMatchSportLabel(match)}</DialogTitle>
          <DialogDescription>
            <span className="font-semibold">{matchTitle}</span>
            {" · "}Tur {match.round_number} · {match.match_date}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <MatchMvpPicker
            sport={match.sport}
            team1Id={match.team1_id}
            team2Id={match.team2_id}
            team1Name={team1Name}
            team2Name={team2Name}
            clubPlayers={clubPlayers}
            extraCandidates={mvpExtraCandidates}
            value={mvp}
            onChange={setMvp}
          />

          {hasTeamSides && (
            <MatchLineupEditor
              sport={match.sport}
              team1Id={match.team1_id}
              team2Id={match.team2_id}
              team1Name={team1Name}
              team2Name={team2Name}
              clubPlayers={clubPlayers}
              value={lineups}
              onChange={setLineups}
            />
          )}

          {hasTeamSides && (
            <MatchPlayerStatsEditor
              sport={match.sport}
              team1Id={match.team1_id}
              team2Id={match.team2_id}
              team1Name={team1Name}
              team2Name={team2Name}
              clubPlayers={clubPlayers}
              value={playerStats}
              onChange={setPlayerStats}
            />
          )}

          {match.sport === "voleybol" && (
            <VolleyballForm match={match} name1={name1} name2={name2} extraDetails={extraDetails} onSaved={onSaved} />
          )}
          {match.sport === "mini_futbol" && (
            <FutsalForm match={match} name1={name1} name2={name2} extraDetails={extraDetails} onSaved={onSaved} />
          )}
          {match.sport === "stol_tennis" && (
            <TableTennisForm match={match} name1={name1} name2={name2} extraDetails={extraDetails} onSaved={onSaved} />
          )}
          {(match.sport === "kusht" || match.sport === "shashka") && (
            <ChessLikeForm match={match} name1={name1} name2={name2} extraDetails={extraDetails} onSaved={onSaved} />
          )}
          {!["voleybol", "mini_futbol", "stol_tennis", "kusht", "shashka"].includes(match.sport) && (
            <CustomSportResultForm match={match} name1={name1} name2={name2} extraDetails={extraDetails} onSaved={onSaved} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

async function saveMatch(id: string, payload: any) {
  const { error } = await db.from("matches").update(payload).eq("id", id);
  if (error) { toast.error(error.message); return false; }
  toast.success("Netije saklandy");
  return true;
}

function VolleyballForm({ match, name1, name2, extraDetails, onSaved }: any) {
  const [bestOf, setBestOf] = useState<3 | 5>((match.details?.bestOf ?? 5) as any);
  const initialSets = (match.details?.sets ?? []) as Array<{ a: number; b: number }>;
  const [sets, setSets] = useState<Array<{ a: string; b: string }>>(
    initialSets.length ? initialSets.map(s => ({ a: String(s.a), b: String(s.b) })) : Array.from({ length: bestOf }, () => ({ a: "", b: "" }))
  );

  const update = (i: number, k: "a" | "b", v: string) => {
    const next = [...sets]; next[i] = { ...next[i], [k]: v }; setSets(next);
  };

  const computed = useMemo(() => {
    let s1 = 0, s2 = 0;
    const cleanSets: Array<{ a: number; b: number }> = [];
    for (const s of sets) {
      const a = parseInt(s.a); const b = parseInt(s.b);
      if (isNaN(a) || isNaN(b)) continue;
      cleanSets.push({ a, b });
      if (a > b) s1++; else if (b > a) s2++;
    }
    return { s1, s2, cleanSets };
  }, [sets]);

  const needed = bestOf === 3 ? 2 : 3;
  const finished = computed.s1 === needed || computed.s2 === needed;

  const onBestOfChange = (v: string) => {
    const n = parseInt(v) as 3 | 5;
    setBestOf(n);
    setSets(Array.from({ length: n }, (_, i) => sets[i] ?? { a: "", b: "" }));
  };

  const submit = async () => {
    if (!finished) { toast.error(`Ýeňiş üçin ${needed} set gerek`); return; }
    const ok = await saveMatch(match.id, {
      score1: computed.s1,
      score2: computed.s2,
      status: "completed",
      details: { ...(match.details ?? {}), ...extraDetails, bestOf, sets: computed.cleanSets },
    });
    if (ok) onSaved();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Label className="text-xs">Format:</Label>
        <Select value={String(bestOf)} onValueChange={onBestOfChange}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="3">Best of 3</SelectItem>
            <SelectItem value="5">Best of 5</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">Setler 25 oçko çenli, tie-break 15</span>
      </div>

      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="grid grid-cols-[1fr_repeat(5,minmax(0,80px))] gap-2 items-center">
          <div className="text-xs font-medium text-muted-foreground">Komanda</div>
          {Array.from({ length: bestOf }).map((_, i) => (
            <div key={i} className="text-xs font-medium text-muted-foreground text-center">Set {i + 1}</div>
          ))}
          <div className="font-semibold truncate">{name1}</div>
          {Array.from({ length: bestOf }).map((_, i) => (
            <Input key={i} type="number" min={0} value={sets[i]?.a ?? ""} onChange={(e) => update(i, "a", e.target.value)} className="text-center" />
          ))}
          <div className="font-semibold truncate">{name2}</div>
          {Array.from({ length: bestOf }).map((_, i) => (
            <Input key={i} type="number" min={0} value={sets[i]?.b ?? ""} onChange={(e) => update(i, "b", e.target.value)} className="text-center" />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-primary/5 px-4 py-3">
        <div className="text-sm">Match hasaby:</div>
        <div className="text-2xl font-bold">{computed.s1} : {computed.s2}</div>
      </div>

      <DialogFooter>
        <Button onClick={submit} disabled={!finished}>Sakla</Button>
      </DialogFooter>
    </div>
  );
}

function FutsalForm({ match, name1, name2, extraDetails, onSaved }: any) {
  const [g1, setG1] = useState(String(match.score1 ?? ""));
  const [g2, setG2] = useState(String(match.score2 ?? ""));
  const d = match.details ?? {};
  const [yellow1, setY1] = useState(String(d.yellow1 ?? 0));
  const [yellow2, setY2] = useState(String(d.yellow2 ?? 0));
  const [red1, setR1] = useState(String(d.red1 ?? 0));
  const [red2, setR2] = useState(String(d.red2 ?? 0));
  const [own1, setOwn1] = useState(String(d.own1 ?? 0));
  const [own2, setOwn2] = useState(String(d.own2 ?? 0));

  const submit = async () => {
    const s1 = parseInt(g1); const s2 = parseInt(g2);
    if (isNaN(s1) || isNaN(s2)) { toast.error("Goluň sanyny giriz"); return; }
    const ok = await saveMatch(match.id, {
      score1: s1, score2: s2,
      status: "completed",
      details: {
        ...(match.details ?? {}),
        ...extraDetails,
        yellow1: +yellow1, yellow2: +yellow2,
        red1: +red1, red2: +red2,
        own1: +own1, own2: +own2,
      },
    });
    if (ok) onSaved();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <SideBox title={name1}>
          <Field label="Gollar"><Input type="number" min={0} value={g1} onChange={e => setG1(e.target.value)} /></Field>
          <Field label="Öz derwezesine"><Input type="number" min={0} value={own1} onChange={e => setOwn1(e.target.value)} /></Field>
          <Field label="Sary kart"><Input type="number" min={0} value={yellow1} onChange={e => setY1(e.target.value)} /></Field>
          <Field label="Gyzyl kart"><Input type="number" min={0} value={red1} onChange={e => setR1(e.target.value)} /></Field>
        </SideBox>
        <SideBox title={name2}>
          <Field label="Gollar"><Input type="number" min={0} value={g2} onChange={e => setG2(e.target.value)} /></Field>
          <Field label="Öz derwezesine"><Input type="number" min={0} value={own2} onChange={e => setOwn2(e.target.value)} /></Field>
          <Field label="Sary kart"><Input type="number" min={0} value={yellow2} onChange={e => setY2(e.target.value)} /></Field>
          <Field label="Gyzyl kart"><Input type="number" min={0} value={red2} onChange={e => setR2(e.target.value)} /></Field>
        </SideBox>
      </div>
      <div className="text-xs text-muted-foreground">
        Utuk: ýeňiş 3, deň oýun 1, ýeňliş 0
      </div>
      <DialogFooter><Button onClick={submit}>Sakla</Button></DialogFooter>
    </div>
  );
}

function TableTennisForm({ match, name1, name2, extraDetails, onSaved }: any) {
  const [bestOf, setBestOf] = useState<5 | 7>((match.details?.bestOf ?? 5) as any);
  const initial = (match.details?.games ?? []) as Array<{ a: number; b: number }>;
  const [games, setGames] = useState<Array<{ a: string; b: string }>>(
    initial.length ? initial.map(s => ({ a: String(s.a), b: String(s.b) })) : Array.from({ length: bestOf }, () => ({ a: "", b: "" }))
  );

  const update = (i: number, k: "a" | "b", v: string) => {
    const next = [...games]; next[i] = { ...next[i], [k]: v }; setGames(next);
  };

  const computed = useMemo(() => {
    let s1 = 0, s2 = 0;
    const clean: Array<{ a: number; b: number }> = [];
    for (const g of games) {
      const a = parseInt(g.a); const b = parseInt(g.b);
      if (isNaN(a) || isNaN(b)) continue;
      clean.push({ a, b });
      if (a > b) s1++; else if (b > a) s2++;
    }
    return { s1, s2, clean };
  }, [games]);

  const needed = bestOf === 5 ? 3 : 4;
  const finished = computed.s1 === needed || computed.s2 === needed;

  const onBestOfChange = (v: string) => {
    const n = parseInt(v) as 5 | 7;
    setBestOf(n);
    setGames(Array.from({ length: n }, (_, i) => games[i] ?? { a: "", b: "" }));
  };

  const submit = async () => {
    if (!finished) { toast.error(`${needed} geým ýeňmek gerek`); return; }
    const ok = await saveMatch(match.id, {
      score1: computed.s1, score2: computed.s2,
      status: "completed",
      details: { ...(match.details ?? {}), ...extraDetails, bestOf, games: computed.clean },
    });
    if (ok) onSaved();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Label className="text-xs">Format:</Label>
        <Select value={String(bestOf)} onValueChange={onBestOfChange}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="5">Best of 5</SelectItem>
            <SelectItem value="7">Best of 7</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">Her geým 11 oçko çenli</span>
      </div>

      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="grid grid-cols-[1fr_repeat(7,minmax(0,70px))] gap-2 items-center">
          <div className="text-xs font-medium text-muted-foreground">Gatnaşyjy</div>
          {Array.from({ length: bestOf }).map((_, i) => (
            <div key={i} className="text-xs font-medium text-muted-foreground text-center">G{i + 1}</div>
          ))}
          <div className="font-semibold truncate">{name1}</div>
          {Array.from({ length: bestOf }).map((_, i) => (
            <Input key={i} type="number" min={0} value={games[i]?.a ?? ""} onChange={(e) => update(i, "a", e.target.value)} className="text-center" />
          ))}
          <div className="font-semibold truncate">{name2}</div>
          {Array.from({ length: bestOf }).map((_, i) => (
            <Input key={i} type="number" min={0} value={games[i]?.b ?? ""} onChange={(e) => update(i, "b", e.target.value)} className="text-center" />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-primary/5 px-4 py-3">
        <div className="text-sm">Match hasaby:</div>
        <div className="text-2xl font-bold">{computed.s1} : {computed.s2}</div>
      </div>

      <DialogFooter><Button onClick={submit} disabled={!finished}>Sakla</Button></DialogFooter>
    </div>
  );
}

function ChessLikeForm({ match, name1, name2, extraDetails, onSaved }: any) {
  const [result, setResult] = useState<"p1" | "draw" | "p2" | "">(match.details?.result ?? "");

  const submit = async () => {
    if (!result) { toast.error("Netijäni saýla"); return; }
    const score1 = result === "p1" ? 1 : 0;
    const score2 = result === "p2" ? 1 : 0;
    const ok = await saveMatch(match.id, {
      score1, score2,
      status: "completed",
      details: { ...(match.details ?? {}), ...extraDetails, result },
    });
    if (ok) onSaved();
  };

  const Btn = ({ v, label }: { v: "p1" | "draw" | "p2"; label: string }) => (
    <button
      type="button"
      onClick={() => setResult(v)}
      className={`flex-1 rounded-xl border-2 p-6 text-center transition ${
        result === v ? "border-primary bg-primary/10 ring-2 ring-primary/30" : "border-border hover:border-primary/50"
      }`}
    >
      <div className="text-lg font-bold mb-1">{label}</div>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="text-xs text-muted-foreground">
        Utuk: ýeňiş 1, deňlik 0.5, ýeňliş 0
      </div>
      <div className="flex gap-3">
        <Btn v="p1" label={`${name1} ýeňdi`} />
        <Btn v="draw" label="Deňlik ½ — ½" />
        <Btn v="p2" label={`${name2} ýeňdi`} />
      </div>
      <DialogFooter><Button onClick={submit} disabled={!result}>Sakla</Button></DialogFooter>
    </div>
  );
}

function CustomSportResultForm({ match, name1, name2, extraDetails, onSaved }: any) {
  const initialParticipants = useMemo(() => getMatchParticipants(match), [match]);
  const isMulti = initialParticipants.length > 0;

  const [scoreUnit, setScoreUnit] = useState<string>(String(match.details?.score_unit ?? "utuk"));
  const [rows, setRows] = useState<HolidayParticipant[]>(() =>
    initialParticipants.map((p, idx) => ({
      ...p,
      rank: p.rank ?? idx + 1,
    })),
  );

  // Legacy 2-side state
  const [s1, setS1] = useState(String(match.score1 ?? ""));
  const [s2, setS2] = useState(String(match.score2 ?? ""));
  const [winnerChoice, setWinnerChoice] = useState<"auto" | "t1" | "draw" | "t2">(
    match.details?.winner_side === "t1" || match.details?.winner_side === "t2" || match.details?.winner_side === "draw"
      ? match.details.winner_side
      : "auto",
  );

  const autoRankRows = (direction: "desc" | "asc") => {
    const scored = [...rows].sort((a, b) => {
      const sa = a.score ?? (direction === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
      const sb = b.score ?? (direction === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
      return direction === "asc" ? sa - sb : sb - sa;
    });
    setRows(scored.map((r, idx) => ({ ...r, rank: idx + 1 })));
  };

  const submitMulti = async () => {
    const hasAnyValue = rows.some((r) => r.score != null || r.rank != null);
    if (!hasAnyValue) {
      toast.error("Gatnaşyjylaryň netijesini ýa-da orunlaryny giriziň");
      return;
    }

    const ordered = [...rows]
      .map((r, idx) => ({
        ...r,
        rank: r.rank ?? idx + 1,
      }))
      .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));

    const winnerRow = ordered.find((r) => r.rank === 1) ?? ordered[0];
    const secondRow = ordered[1];
    let winnerSide: "t1" | "t2" | "draw" | undefined = undefined;
    if (ordered.length === 2 && ordered[0]?.score != null && ordered[1]?.score != null) {
      const p0OrigIdx = initialParticipants.findIndex((p) => p.id === ordered[0].id);
      if (ordered[0].score === ordered[1].score) winnerSide = "draw";
      else if (p0OrigIdx === 0) winnerSide = "t1";
      else if (p0OrigIdx === 1) winnerSide = "t2";
    }

    const ok = await saveMatch(match.id, {
      score1: winnerRow?.score ?? null,
      score2: secondRow?.score ?? null,
      status: "completed",
      details: {
        ...(match.details ?? {}),
        ...extraDetails,
        score_unit: scoreUnit.trim() || "utuk",
        participants: ordered,
        winner_name: winnerRow?.name ?? null,
        ...(winnerSide ? { winner_side: winnerSide } : {}),
      },
    });
    if (ok) onSaved();
  };

  const submitLegacy = async () => {
    const n1 = Number(s1);
    const n2 = Number(s2);
    if (s1.trim() === "" || s2.trim() === "" || Number.isNaN(n1) || Number.isNaN(n2)) {
      toast.error("Iki tarap üçin hem netije / bal giriziň");
      return;
    }
    const resolvedWinnerSide: "t1" | "t2" | "draw" =
      winnerChoice !== "auto" ? winnerChoice : n1 > n2 ? "t1" : n2 > n1 ? "t2" : "draw";

    const ok = await saveMatch(match.id, {
      score1: n1,
      score2: n2,
      status: "completed",
      details: {
        ...(match.details ?? {}),
        ...extraDetails,
        score_unit: scoreUnit.trim() || "utuk",
        winner_side: resolvedWinnerSide,
      },
    });
    if (ok) onSaved();
  };

  if (isMulti) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <div>
            Ýörite baýramçylyk sport görnüşi: <strong className="text-foreground">{getMatchSportLabel(match)}</strong> ·{" "}
            <strong className="text-foreground">{rows.length}</strong> gatnaşyjy
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => autoRankRows("desc")}>
              Uly san ýeňýär
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => autoRankRows("asc")}>
              Az wagt ýeňýär
            </Button>
          </div>
        </div>

        <div className="w-full sm:w-56">
          <Field label="Ölçeg birligi">
            <Select value={scoreUnit} onValueChange={setScoreUnit}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(SCORE_UNIT_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="rounded-xl border bg-muted/20 p-3 space-y-2">
          <div className="hidden sm:grid grid-cols-[64px_1fr_110px_1fr] gap-2 text-[11px] font-medium text-muted-foreground px-1">
            <span>Orun</span>
            <span>Gatnaşyjy</span>
            <span className="text-center">Netije ({scoreUnit})</span>
            <span>Bellik</span>
          </div>
          {rows.map((row, idx) => (
            <div
              key={row.id}
              className="grid grid-cols-1 sm:grid-cols-[64px_1fr_110px_1fr] gap-2 items-center rounded-lg border bg-background p-2"
            >
              <Input
                type="number"
                min={1}
                aria-label="Orun"
                className="h-8 text-xs text-center font-mono font-bold"
                value={row.rank ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, rank: val === "" ? null : Number(val) } : r)),
                  );
                }}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{row.name}</div>
                {row.team_name && row.team_name !== row.name && (
                  <div className="text-[11px] text-muted-foreground truncate">{row.team_name}</div>
                )}
              </div>
              <Input
                type="number"
                step="any"
                min={0}
                aria-label="Netije"
                className="h-8 text-xs text-center tabular-nums"
                placeholder={scoreUnit}
                value={row.score ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, score: val === "" ? null : Number(val) } : r)),
                  );
                }}
              />
              <Input
                className="h-8 text-xs"
                placeholder="Bellik (islege görä)"
                value={row.note ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, note: val } : r)));
                }}
              />
            </div>
          ))}
        </div>

        <DialogFooter><Button onClick={submitMulti}>Sakla</Button></DialogFooter>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2 text-xs text-muted-foreground">
        Ýörite baýramçylyk sport görnüşi: <strong className="text-foreground">{getMatchSportLabel(match)}</strong>.
        Eger wagt boýunça ýaryş bolsa (meselem: Estafeta / Ylgaw — az sekunt ýeňýär), ýeňijini aşakdan el bilen saýlap bilersiňiz.
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <SideBox title={name1}>
          <Field label={`Netije (${scoreUnit || "utuk"})`}>
            <Input type="number" step="any" min={0} value={s1} onChange={(e) => setS1(e.target.value)} />
          </Field>
        </SideBox>
        <SideBox title={name2}>
          <Field label={`Netije (${scoreUnit || "utuk"})`}>
            <Input type="number" step="any" min={0} value={s2} onChange={(e) => setS2(e.target.value)} />
          </Field>
        </SideBox>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Ölçeg birligi">
          <Select value={scoreUnit} onValueChange={setScoreUnit}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(SCORE_UNIT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Ýeňiji tarap">
          <Select value={winnerChoice} onValueChange={(v) => setWinnerChoice(v as any)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Awtomatiki (uly san ýeňýär)</SelectItem>
              <SelectItem value="t1">{name1} ýeňdi</SelectItem>
              <SelectItem value="draw">Deňlik</SelectItem>
              <SelectItem value="t2">{name2} ýeňdi</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <DialogFooter><Button onClick={submitLegacy}>Sakla</Button></DialogFooter>
    </div>
  );
}

function SideBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
      <div className="font-semibold text-sm border-b pb-2">{title}</div>
      {children}
    </div>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

export default ResultsPage;
