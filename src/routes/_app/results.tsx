import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { SPORT_LABELS, TEAM_SPORTS } from "@/lib/sports";
import type { SportKind } from "@/lib/schedule-generator";
import { Button } from "@/components/ui/button";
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
import { Trophy, Pencil, Plus, Trash2 } from "lucide-react";



type Match = {
  id: string;
  sport: SportKind;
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
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Match | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [m, t, p] = await Promise.all([
      db.from("matches").select("*").order("match_date").order("match_time"),
      db.from("teams").select("id,name"),
      db.from("individual_registrations").select("id,full_name"),
    ]);
    if (m.data) setMatches(m.data as any);
    if (t.data) setTeams(Object.fromEntries(t.data.map((x: any) => [x.id, x.name])));
    if (p.data) setPlayers(Object.fromEntries(p.data.map((x: any) => [x.id, x.full_name])));
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const nameFor = (m: Match, side: 1 | 2) => {
    const isTeam = (TEAM_SPORTS as readonly string[]).includes(m.sport);
    const id = side === 1 ? (isTeam ? m.team1_id : m.player1_id) : (isTeam ? m.team2_id : m.player2_id);
    if (!id) return "—";
    return (isTeam ? teams[id] : players[id]) ?? "—";
  };

  const filtered = useMemo(() => matches.filter(m => {
    if (sportFilter !== "all" && m.sport !== sportFilter) return false;
    if (statusFilter !== "all" && m.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const n1 = nameFor(m, 1).toLowerCase();
      const n2 = nameFor(m, 2).toLowerCase();
      if (!n1.includes(q) && !n2.includes(q)) return false;
    }
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [matches, sportFilter, statusFilter, search, teams, players]);

  const handleDelete = async (id: string) => {
    if (!confirm("Bu oýny pozmaly?")) return;
    const { error } = await db.from("matches").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Pozuldy"); load(); }
  };

  return (
    <div className="p-10 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight flex items-center gap-3">
            <Trophy className="size-8 text-primary" />
            Netijeler
          </h1>
          <p className="text-muted-foreground mt-2">
            Oýun netijelerini halkara düzgünlerine laýyklykda giriz.
          </p>
        </div>
      </div>

      <div className="flex gap-3 items-end flex-wrap">
        <div className="space-y-1">
          <Label className="text-xs">Sport</Label>
          <Select value={sportFilter} onValueChange={setSportFilter}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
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
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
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
        <div className="ml-auto text-sm text-muted-foreground">
          Jemi: <span className="font-semibold">{filtered.length}</span> oýun
        </div>
      </div>


      <div className="rounded-2xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sene</TableHead>
              <TableHead>Sport</TableHead>
              <TableHead>Tur</TableHead>
              <TableHead>Oýun</TableHead>
              <TableHead className="text-center">Hasap</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Hereketler</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Ýüklenýär…</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Oýun ýok</TableCell></TableRow>
            ) : filtered.map(m => (
              <TableRow key={m.id}>
                <TableCell className="font-mono text-xs">
                  {m.match_date}<br /><span className="text-muted-foreground">{m.match_time?.slice(0,5)}</span>
                </TableCell>
                <TableCell><Badge variant="secondary">{SPORT_LABELS[m.sport]}</Badge></TableCell>
                <TableCell className="text-center">{m.round_number}</TableCell>
                <TableCell className="font-medium">
                  {nameFor(m, 1)} <span className="text-muted-foreground">vs</span> {nameFor(m, 2)}
                </TableCell>
                <TableCell className="text-center font-bold">
                  {m.status === "completed"
                    ? `${m.score1 ?? 0} : ${m.score2 ?? 0}`
                    : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={m.status === "completed" ? "default" : "outline"}>
                    {STATUS_LABEL[m.status] ?? m.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {canEdit && (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                        <Pencil className="size-3.5" /> Netije
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(m.id)}>
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </div>
                  )}
                </TableCell>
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
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

// =============== Result Dialogs ===============

function ResultDialog({
  match, name1, name2, onClose, onSaved,
}: { match: Match; name1: string; name2: string; onClose: () => void; onSaved: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Netije giriz — {SPORT_LABELS[match.sport]}</DialogTitle>
          <DialogDescription>
            <span className="font-semibold">{name1}</span> vs <span className="font-semibold">{name2}</span>
            {" · "}Tur {match.round_number} · {match.match_date}
          </DialogDescription>
        </DialogHeader>
        {match.sport === "voleybol" && <VolleyballForm match={match} name1={name1} name2={name2} onSaved={onSaved} />}
        {match.sport === "mini_futbol" && <FutsalForm match={match} name1={name1} name2={name2} onSaved={onSaved} />}
        {match.sport === "stol_tennis" && <TableTennisForm match={match} name1={name1} name2={name2} onSaved={onSaved} />}
        {(match.sport === "kusht" || match.sport === "shashka") && <ChessLikeForm match={match} name1={name1} name2={name2} onSaved={onSaved} />}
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

function VolleyballForm({ match, name1, name2, onSaved }: any) {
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
      details: { bestOf, sets: computed.cleanSets },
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

function FutsalForm({ match, name1, name2, onSaved }: any) {
  const isTeam = true;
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

function TableTennisForm({ match, name1, name2, onSaved }: any) {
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
      details: { bestOf, games: computed.clean },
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
          <div className="text-xs font-medium text-muted-foreground">Oýunçy</div>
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

function ChessLikeForm({ match, name1, name2, onSaved }: any) {
  const [result, setResult] = useState<"p1" | "draw" | "p2" | "">(match.details?.result ?? "");

  const submit = async () => {
    if (!result) { toast.error("Netijäni saýla"); return; }
    const score1 = result === "p1" ? 1 : result === "draw" ? 0 : 0;
    const score2 = result === "p2" ? 1 : result === "draw" ? 0 : 0;
    const ok = await saveMatch(match.id, {
      score1, score2,
      status: "completed",
      details: { result },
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
      <div className="text-2xl font-bold mb-1">{label}</div>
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
