import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { useSeasons, type SeasonRecord } from "@/lib/use-seasons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  CalendarRange,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Trophy,
  Unlock,
} from "lucide-react";

type SeasonSortKey = "name" | "start_date" | "end_date" | "status" | "is_current" | "matches" | "awards";

export default function SeasonsPage() {
  const { role } = useAuth();
  const canEdit = role === "admin" || role === "coach";
  const { seasons, loading, reload } = useSeasons();

  const [matchCounts, setMatchCounts] = useState<Record<string, number>>({});
  const [awardCounts, setAwardCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed">("all");
  const [sort, setSort] = useState<SortState<SeasonSortKey>>({ key: "name", dir: "desc" });

  const [editing, setEditing] = useState<SeasonRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadCounts() {
    const [mRes, aRes] = await Promise.all([
      (db as any).from("matches").select("season"),
      (db as any).from("season_awards").select("season"),
    ]);
    const mc: Record<string, number> = {};
    for (const r of (mRes?.data ?? []) as Array<{ season?: string }>) {
      if (r.season) mc[r.season] = (mc[r.season] ?? 0) + 1;
    }
    const ac: Record<string, number> = {};
    for (const r of (aRes?.data ?? []) as Array<{ season?: string }>) {
      if (r.season) ac[r.season] = (ac[r.season] ?? 0) + 1;
    }
    setMatchCounts(mc);
    setAwardCounts(ac);
  }

  useEffect(() => {
    void loadCounts();
    return db.subscribe(["matches", "season_awards", "seasons"], () => {
      void loadCounts();
    });
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = seasons.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (q && !s.name.toLowerCase().includes(q) && !(s.notes ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
    return sortRows(list, sort, (s, key) => {
      switch (key) {
        case "name":
          return s.name;
        case "start_date":
          return s.start_date ?? "";
        case "end_date":
          return s.end_date ?? "";
        case "status":
          return s.status;
        case "is_current":
          return s.is_current ? 1 : 0;
        case "matches":
          return matchCounts[s.name] ?? 0;
        case "awards":
          return awardCounts[s.name] ?? 0;
      }
    });
  }, [seasons, search, statusFilter, sort, matchCounts, awardCounts]);

  const currentSeasonName = seasons.find((s) => s.is_current)?.name ?? seasons[0]?.name ?? "—";
  const activeCount = seasons.filter((s) => s.status === "active").length;
  const completedCount = seasons.filter((s) => s.status === "completed").length;

  async function setAsCurrent(s: SeasonRecord) {
    setBusyId(s.id);
    try {
      const res = await apiFetch("/api/db/seasons/set-current", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: s.id }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Üýtgedip bolmady");
      toast.success(`"${s.name}" häzirki işjeň möwsüm hökmünde bellendi`);
      await reload();
    } catch (e: any) {
      toast.error(e.message || "Ýalňyşlyk ýüze çykdy");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(s: SeasonRecord) {
    const nextStatus = s.status === "completed" ? "active" : "completed";
    setBusyId(s.id);
    try {
      const res = await apiFetch("/api/db/season-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season: s.name, status: nextStatus }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Ýagdaý üýtgedilmedi");
      toast.success(
        nextStatus === "completed" ? `"${s.name}" tamamlanan hökmünde bellendi` : `"${s.name}" täzeden işjeň edildi`,
      );
      await reload();
    } catch (e: any) {
      toast.error(e.message || "Ýalňyşlyk");
    } finally {
      setBusyId(null);
    }
  }

  async function removeSeason(s: SeasonRecord) {
    if (s.is_current) {
      toast.error("Häzirki saýlanan möwsümi pozmak bolmaýar. Ilki başga möwsümi häzirki ediň.");
      return;
    }
    const { error } = await (db as any).from("seasons").delete().eq("id", s.id);
    if (error) return toast.error(error.message);
    toast.success(`"${s.name}" möwsümi pozuldy`);
    await reload();
  }

  if (loading) {
    return (
      <div className="p-6 lg:p-10 space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
            <CalendarRange className="size-3.5" /> Möwsümler sanawy
          </div>
          <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">Sport möwsümleri</h1>
          <p className="text-muted-foreground mt-1.5">
            Okuw ýyllary boýunça sport möwsümleriniň aýratyn sanawy, seneleri we işjeňlik ýagdaýy.
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Täze möwsüm goş
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground">Häzirki möwsüm</div>
              <div className="text-xl font-bold mt-1 flex items-center gap-1.5">
                <Star className="size-4 text-gold fill-gold" />
                {currentSeasonName}
              </div>
            </div>
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
              Esasy
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground">Işjeň möwsümler</div>
              <div className="text-xl font-bold mt-1 tabular-nums">{activeCount}</div>
            </div>
            <CheckCircle2 className="size-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground">Tamamlanan möwsümler</div>
              <div className="text-xl font-bold mt-1 tabular-nums">{completedCount}</div>
            </div>
            <Trophy className="size-5 text-amber-500" />
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Möwsüm ýa-da bellik boýunça gözle..."
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as "all" | "active" | "completed")}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli ýagdaýlar</SelectItem>
            <SelectItem value="active">Diňe işjeň</SelectItem>
            <SelectItem value="completed">Diňe tamamlanan</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead
                label="Möwsüm"
                sortKey="name"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k, "desc"))}
              />
              <SortableHead
                label="Başlanýan sene"
                sortKey="start_date"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k))}
              />
              <SortableHead
                label="Tamamlanýan sene"
                sortKey="end_date"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k))}
              />
              <SortableHead
                label="Ýagdaý"
                sortKey="status"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k))}
              />
              <SortableHead
                label="Häzirki"
                sortKey="is_current"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k, "desc"))}
              />
              <SortableHead
                label="Oýunlar"
                sortKey="matches"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k, "desc"))}
                align="right"
              />
              <SortableHead
                label="Baýraklar"
                sortKey="awards"
                sort={sort}
                onSort={(k) => setSort((prev) => toggleSort(prev, k, "desc"))}
                align="right"
              />
              <TableCell className="text-xs font-medium text-muted-foreground">Bellik</TableCell>
              {canEdit && <TableCell className="text-right text-xs font-medium text-muted-foreground">Amallar</TableCell>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canEdit ? 9 : 8} className="text-center py-10 text-muted-foreground">
                  Möwsüm tapylmady.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((s) => (
                <TableRow key={s.id} className={s.is_current ? "bg-emerald-500/5" : undefined}>
                  <TableCell className="font-semibold">{s.name}</TableCell>
                  <TableCell className="text-sm tabular-nums text-muted-foreground">{s.start_date || "—"}</TableCell>
                  <TableCell className="text-sm tabular-nums text-muted-foreground">{s.end_date || "—"}</TableCell>
                  <TableCell>
                    {s.status === "completed" ? (
                      <Badge variant="secondary" className="gap-1">
                        <Lock className="size-3" /> Tamamlanan
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                        Işjeň
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {s.is_current ? (
                      <Badge className="bg-gold text-gold-foreground gap-1">
                        <Star className="size-3 fill-current" /> Häzirki
                      </Badge>
                    ) : canEdit ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        disabled={busyId === s.id}
                        onClick={() => void setAsCurrent(s)}
                      >
                        Häzirki et
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{matchCounts[s.name] ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{awardCounts[s.name] ?? 0}</TableCell>
                  <TableCell className="text-sm text-muted-foreground max-w-[240px] truncate">
                    {s.notes || "—"}
                  </TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title={s.status === "completed" ? "Işjeň et" : "Tamamla"}
                          disabled={busyId === s.id}
                          onClick={() => void toggleStatus(s)}
                        >
                          {s.status === "completed" ? <Unlock className="size-4" /> : <Lock className="size-4" />}
                        </Button>
                        <Button size="icon" variant="ghost" title="Üýtget" onClick={() => setEditing(s)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Poz"
                          disabled={s.is_current}
                          onClick={() => void removeSeason(s)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {(creating || editing) && (
        <SeasonFormDialog
          season={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

function SeasonFormDialog({
  season,
  onClose,
  onSaved,
}: {
  season: SeasonRecord | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(season?.name ?? "");
  const [startDate, setStartDate] = useState(season?.start_date ?? "");
  const [endDate, setEndDate] = useState(season?.end_date ?? "");
  const [status, setStatus] = useState<"active" | "completed">(season?.status ?? "active");
  const [isCurrent, setIsCurrent] = useState(Boolean(season?.is_current));
  const [notes, setNotes] = useState(season?.notes ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) return toast.error("Möwsümiň adyny ýazyň (mysal üçin: 2026/2027)");
    setSaving(true);
    const payload = {
      name: trimmed,
      start_date: startDate.trim() || null,
      end_date: endDate.trim() || null,
      status,
      is_current: isCurrent,
      notes: notes.trim() || null,
    };
    const { error } = season
      ? await (db as any).from("seasons").update(payload).eq("id", season.id)
      : await (db as any).from("seasons").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(season ? "Möwsüm täzelendi" : "Täze möwsüm goşuldy");
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{season ? "Möwsümi üýtget" : "Täze möwsüm goş"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Möwsümiň ady</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="2026/2027" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Başlanýan sene</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Tamamlanýan sene</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Ýagdaýy</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as "active" | "completed")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Işjeň (Dowam edýär)</SelectItem>
                <SelectItem value="completed">Tamamlanan (Arhiw)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5 cursor-pointer select-none">
            <Checkbox checked={isCurrent} onCheckedChange={(v) => setIsCurrent(Boolean(v))} />
            <div>
              <div className="text-sm font-medium">Häzirki esasy möwsüm hökmünde belle</div>
              <div className="text-xs text-muted-foreground">Ulgamdaky ähli täze oýunlar we sahypalar şu möwsümi saýlar.</div>
            </div>
          </label>
          <div className="space-y-1.5">
            <Label>Bellik</Label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Okuw ýyly ýa-da ýörite tapgyr barada gysgaça bellik..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Ýatyr
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saklanýar..." : "Sakla"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
