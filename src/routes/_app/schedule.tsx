import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { SPORT_LABELS, TEAM_SPORTS, INDIVIDUAL_SPORTS } from "@/lib/sports";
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  CalendarDays,
  Plus,
  Pencil,
  Trash2,
  ArrowUpDown,
  Filter,
} from "lucide-react";



type MatchRow = {
  id: string;
  sport: SportKind;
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
};

type Participant = { id: string; name: string };

const STATUS_LABELS: Record<string, string> = {
  planned: "Meýilleşdirildi",
  ongoing: "Dowam edýär",
  completed: "Tamamlandy",
  cancelled: "Ýatyryldy",
};

const STATUS_VARIANTS: Record<string, string> = {
  planned: "bg-blue-100 text-blue-700",
  ongoing: "bg-amber-100 text-amber-700",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-rose-100 text-rose-700",
};

function SchedulePage() {
  const { user, role } = useAuth();
  const canEdit = role === "admin" || role === "coach";
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [teams, setTeams] = useState<Participant[]>([]);
  const [individuals, setIndividuals] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSport, setFilterSport] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"date" | "sport" | "venue">("date");
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<MatchRow | null>(null);

  const loadAll = async () => {
    setLoading(true);
    const [m, t, i] = await Promise.all([
      db.from("matches").select("*").order("match_date").order("match_time"),
      db.from("teams").select("id, name, sport"),
      db.from("individual_registrations").select("id, full_name, sport"),
    ]);
    if (m.data) setMatches(m.data as MatchRow[]);
    if (t.data) setTeams(t.data.map((x: any) => ({ id: x.id, name: `${x.name} (${SPORT_LABELS[x.sport]})` })));
    if (i.data) setIndividuals(i.data.map((x: any) => ({ id: x.id, name: `${x.full_name} (${SPORT_LABELS[x.sport]})` })));
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const nameFor = (m: MatchRow, side: 1 | 2) => {
    if (TEAM_SPORTS.includes(m.sport as any)) {
      const id = side === 1 ? m.team1_id : m.team2_id;
      return teams.find((x) => x.id === id)?.name.split(" (")[0] ?? "—";
    }
    const id = side === 1 ? m.player1_id : m.player2_id;
    return individuals.find((x) => x.id === id)?.name.split(" (")[0] ?? "—";
  };

  const filtered = useMemo(() => {
    let rows = matches;
    if (filterSport !== "all") rows = rows.filter((m) => m.sport === filterSport);
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((m) => {
        const n1 = nameFor(m, 1).toLowerCase();
        const n2 = nameFor(m, 2).toLowerCase();
        return n1.includes(q) || n2.includes(q) || m.venue.toLowerCase().includes(q);
      });
    }
    rows = [...rows].sort((a, b) => {
      if (sortBy === "sport") return a.sport.localeCompare(b.sport);
      if (sortBy === "venue") return a.venue.localeCompare(b.venue);
      const da = `${a.match_date} ${a.match_time}`;
      const db = `${b.match_date} ${b.match_time}`;
      return da.localeCompare(db);
    });
    return rows;
  }, [matches, filterSport, sortBy, search, teams, individuals]);

  const handleDelete = async (id: string) => {
    if (!confirm("Bu maçy pozmaly?")) return;
    const { error } = await db.from("matches").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Maç pozuldy");
    loadAll();
  };

  return (
    <div className="p-10 space-y-8">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground font-semibold">
            <CalendarDays className="size-3.5" /> Raspisanýe
          </div>
          <h1 className="mt-2 text-4xl font-bold tracking-tight">Oýun tertibi</h1>
          <p className="text-muted-foreground mt-1.5">
            Tutuş Institut boýunça ähli sport ýaryşlarynyň raspisanýesi.
          </p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <ManualMatchDialog
              teams={teams}
              individuals={individuals}
              userId={user?.id ?? ""}
              onSaved={loadAll}
            />
          </div>
        )}
      </div>

      <div className="rounded-3xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-3 px-6 py-4 border-b">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Filter className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Gatnaşyjy ýa meýdança boýunça..."
              className="pl-9"
            />
          </div>
          <Select value={filterSport} onValueChange={setFilterSport}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Sport" />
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
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
            <SelectTrigger className="w-56">
              <ArrowUpDown className="size-3.5 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Sene boýunça</SelectItem>
              <SelectItem value="sport">Sport boýunça</SelectItem>
              <SelectItem value="venue">Meýdança boýunça</SelectItem>
            </SelectContent>
          </Select>
          <div className="ml-auto text-sm text-muted-foreground">
            Jemi: <span className="font-semibold text-foreground">{filtered.length}</span> maç
          </div>
        </div>


        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tur</TableHead>
              <TableHead>Sene</TableHead>
              <TableHead>Wagt</TableHead>
              <TableHead>Sport</TableHead>
              <TableHead>Maç</TableHead>
              <TableHead>Meýdança</TableHead>
              <TableHead>Eminçi</TableHead>
              <TableHead>Ýagdaý</TableHead>
              <TableHead>Hasap</TableHead>
              {canEdit && <TableHead className="text-right">Hereket</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={canEdit ? 10 : 9} className="text-center py-12 text-muted-foreground">
                  Ýüklenýär...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canEdit ? 10 : 9} className="text-center py-16 text-muted-foreground">
                  Häzirlikçe maç ýok. "El bilen goş" düwmesi arkaly täze maç goşuň.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-mono text-xs">#{m.round_number}</TableCell>
                  <TableCell className="font-medium">{m.match_date}</TableCell>
                  <TableCell className="font-mono">{m.match_time.slice(0, 5)}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{SPORT_LABELS[m.sport]}</Badge>
                  </TableCell>
                  <TableCell className="font-medium">
                    {nameFor(m, 1)} <span className="text-muted-foreground mx-1">vs</span> {nameFor(m, 2)}
                  </TableCell>
                  <TableCell className="text-sm">{m.venue}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{m.referee ?? "—"}</TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold ${STATUS_VARIANTS[m.status] ?? ""}`}
                    >
                      {STATUS_LABELS[m.status] ?? m.status}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono">
                    {m.score1 != null && m.score2 != null ? `${m.score1} : ${m.score2}` : "—"}
                  </TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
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
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(m.id)}>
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
        individuals={individuals}
        onSaved={() => {
          setEditOpen(false);
          loadAll();
        }}
      />
    </div>
  );
}


// ============ Manual Add Dialog ============

function ManualMatchDialog({
  teams,
  individuals,
  userId,
  onSaved,
}: {
  teams: Participant[];
  individuals: Participant[];
  userId: string;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Plus className="size-4" /> El bilen goş
        </Button>
      </DialogTrigger>
      <MatchForm
        teams={teams}
        individuals={individuals}
        userId={userId}
        onSaved={() => {
          setOpen(false);
          onSaved();
        }}
      />
    </Dialog>
  );
}

// ============ Edit Dialog ============

function EditMatchDialog({
  open,
  onOpenChange,
  match,
  teams,
  individuals,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  match: MatchRow | null;
  teams: Participant[];
  individuals: Participant[];
  onSaved: () => void;
}) {
  if (!match) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <MatchForm
        teams={teams}
        individuals={individuals}
        userId=""
        existing={match}
        onSaved={onSaved}
      />
    </Dialog>
  );
}

// ============ Shared Match Form ============

function MatchForm({
  teams,
  individuals,
  userId,
  existing,
  onSaved,
}: {
  teams: Participant[];
  individuals: Participant[];
  userId: string;
  existing?: MatchRow;
  onSaved: () => void;
}) {
  const [sport, setSport] = useState<SportKind>(existing?.sport ?? "voleybol");
  const [a, setA] = useState<string>(
    existing ? (TEAM_SPORTS.includes(existing.sport as any) ? existing.team1_id ?? "" : existing.player1_id ?? "") : "",
  );
  const [b, setB] = useState<string>(
    existing ? (TEAM_SPORTS.includes(existing.sport as any) ? existing.team2_id ?? "" : existing.player2_id ?? "") : "",
  );
  const [date, setDate] = useState(existing?.match_date ?? new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(existing?.match_time?.slice(0, 5) ?? "10:00");
  const [venue, setVenue] = useState(existing?.venue ?? "");
  const [referee, setReferee] = useState(existing?.referee ?? "");
  const [status, setStatus] = useState(existing?.status ?? "planned");
  const [score1, setScore1] = useState<string>(existing?.score1?.toString() ?? "");
  const [score2, setScore2] = useState<string>(existing?.score2?.toString() ?? "");
  const [duration, setDuration] = useState(existing?.duration_minutes ?? 60);
  const [round, setRound] = useState(existing?.round_number ?? 1);
  const [busy, setBusy] = useState(false);

  const isTeam = TEAM_SPORTS.includes(sport as any);
  const opts = isTeam ? teams : individuals;

  const handleSave = async () => {
    if (!a || !b || a === b) return toast.error("Iki dürli gatnaşyjy saýlaň");
    setBusy(true);
    const payload: any = {
      sport,
      round_number: round,
      match_date: date,
      match_time: time,
      venue,
      referee: referee || null,
      status,
      duration_minutes: duration,
      score1: score1 ? +score1 : null,
      score2: score2 ? +score2 : null,
      team1_id: isTeam ? a : null,
      team2_id: isTeam ? b : null,
      player1_id: isTeam ? null : a,
      player2_id: isTeam ? null : b,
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
    toast.success(existing ? "Üýtgedildi" : "Goşuldy");
    onSaved();
  };

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{existing ? "Maçy üýtgetmek" : "Täze maç goşmak"}</DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Sport</Label>
          <Select value={sport} onValueChange={(v) => { setSport(v as SportKind); setA(""); setB(""); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(SPORT_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Tur</Label>
          <Input type="number" min={1} value={round} onChange={(e) => setRound(+e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>{isTeam ? "1-nji komanda" : "1-nji oýunçy"}</Label>
          <Select value={a} onValueChange={setA}>
            <SelectTrigger><SelectValue placeholder="Saýlaň" /></SelectTrigger>
            <SelectContent>
              {opts.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{isTeam ? "2-nji komanda" : "2-nji oýunçy"}</Label>
          <Select value={b} onValueChange={setB}>
            <SelectTrigger><SelectValue placeholder="Saýlaň" /></SelectTrigger>
            <SelectContent>
              {opts.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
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
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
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
      <DialogFooter>
        <Button onClick={handleSave} disabled={busy}>
          {busy ? "Ýatda saklanýar..." : "Ýatda sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}


export default SchedulePage;
