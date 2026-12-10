import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { DEFAULT_SEASONS, SPORT_LABELS } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  MatchLineupEditor,
  MatchMvpPicker,
  type ClubPlayerLite,
  type MatchLineups,
  type MatchMvpValue,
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
import { Trophy, Pencil, Trash2 } from "lucide-react";

type Match = {
  id: string;
  sport: SportKind;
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

function ResultsPage() {
  const { role } = useAuth();
  const canEdit = role === "admin" || role === "coach";

  const [matches, setMatches] = useState<Match[]>([]);
  const [teams, setTeams] = useState<Record<string, string>>({});
  const [players, setPlayers] = useState<Record<string, string>>({});
  const [clubPlayers, setClubPlayers] = useState<ClubPlayerLite[]>([]);
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [seasonFilter, setSeasonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "name_asc" | "name_desc" | "round_asc">("date_desc");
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
    const set = new Set<string>(DEFAULT_SEASONS);
    matches.forEach((m) => m.season && set.add(m.season));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [matches]);

  const nameFor = (m: Match, side: 1 | 2) => {
    const tid = side === 1 ? m.team1_id : m.team2_id;
    const pid = side === 1 ? m.player1_id : m.player2_id;
    const board = side === 1 ? m.details?.player1_name : m.details?.player2_name;
    if (tid) {
      const base = teams[tid] ?? "—";
      return board ? `${base} (${board})` : base;
    }
    if (pid) return players[pid] ?? "—";
    return "—";
  };

  const filtered = useMemo(() => {
    const list = matches.filter((m) => {
      if (sportFilter !== "all" && m.sport !== sportFilter) return false;
      if (seasonFilter !== "all" && (m.season ?? DEFAULT_SEASONS[0]) !== seasonFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const n1 = nameFor(m, 1).toLowerCase();
        const n2 = nameFor(m, 2).toLowerCase();
        if (!n1.includes(q) && !n2.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === "date_desc") return list;
    return [...list].sort((a, b) => {
      if (sortBy === "date_asc") return a.match_date.localeCompare(b.match_date);
      if (sortBy === "round_asc") return a.round_number - b.round_number;
      if (sortBy === "name_asc") {
        return nameFor(a, 1).localeCompare(nameFor(b, 1), "tk", { sensitivity: "base" });
      }
      if (sortBy === "name_desc") {
        return nameFor(b, 1).localeCompare(nameFor(a, 1), "tk", { sensitivity: "base" });
      }
      return 0;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, sportFilter, seasonFilter, statusFilter, search, teams, players, sortBy]);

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
            <SelectTrigger className="w-[165px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Hemmesi</SelectItem>
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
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
            placeholder="Komanda ýa-da oýunçy boýunça..."
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Tertiple</Label>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="date_desc">Täze seneler öňde</SelectItem>
              <SelectItem value="date_asc">Köne seneler öňde</SelectItem>
              <SelectItem value="name_asc">A–Z (Komandalar)</SelectItem>
              <SelectItem value="name_desc">Z–A (Komandalar)</SelectItem>
              <SelectItem value="round_asc">Tur boýunça</SelectItem>
            </SelectContent>
          </Select>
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
              <TableHead>Möwsüm</TableHead>
              <TableHead>Sene</TableHead>
              <TableHead>Sport</TableHead>
              <TableHead>Tur</TableHead>
              <TableHead>Oýun</TableHead>
              <TableHead className="text-center">Hasap</TableHead>
              <TableHead>Status</TableHead>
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
                <TableCell><Badge variant="secondary">{SPORT_LABELS[m.sport]}</Badge></TableCell>
                <TableCell className="text-center">{m.round_number}</TableCell>
                <TableCell className="font-medium">
                  <div>
                    {nameFor(m, 1)} <span className="text-muted-foreground">vs</span> {nameFor(m, 2)}
                  </div>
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
                  {m.status === "completed"
                    ? `${m.score1 ?? 0} : ${m.score2 ?? 0}`
                    : "—"}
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
  name1,
  name2,
  team1Name,
  team2Name,
  clubPlayers,
  onClose,
  onSaved,
}: {
  match: Match;
  name1: string;
  name2: string;
  team1Name: string;
  team2Name: string;
  clubPlayers: ClubPlayerLite[];
  onClose: () => void;
  onSaved: () => void;
}) {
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

  const extraDetails = {
    mvp_player_id: mvp.mvp_player_id || null,
    mvp_player_name: mvp.mvp_player_name.trim() || null,
    mvp_team_id: mvp.mvp_team_id || null,
    mvp_team_name:
      mvp.mvp_team_id === match.team1_id
        ? team1Name
        : mvp.mvp_team_id === match.team2_id
          ? team2Name
          : null,
    mvp_note: mvp.mvp_note?.trim() || null,
    lineups: {
      team1: lineups.team1.filter((s) => s.player_name.trim()),
      team2: lineups.team2.filter((s) => s.player_name.trim()),
    },
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Netije, Iň gowy oýunçy we Pozisiýalar — {SPORT_LABELS[match.sport]}</DialogTitle>
          <DialogDescription>
            <span className="font-semibold">{name1}</span> vs <span className="font-semibold">{name2}</span>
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
            value={mvp}
            onChange={setMvp}
          />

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
