import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { HOLIDAY_CUSTOM_SPORTS, SPORT_LABELS } from "@/lib/sports";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { CalendarDays, PartyPopper, Pencil, Plus, Power, Search, Trash2, Trophy } from "lucide-react";

export type HolidayRow = {
  id: string;
  name: string;
  holiday_date: string | null;
  default_sport: string;
  custom_sport_name: string | null;
  description: string | null;
  active: boolean;
};

type HolidaySortKey = "name" | "holiday_date" | "sport" | "matches" | "active";

function resolveHolidaySportLabel(h: Pick<HolidayRow, "default_sport" | "custom_sport_name">): string {
  if (h.default_sport === "custom") {
    return h.custom_sport_name?.trim() || "Ýörite sport";
  }
  return SPORT_LABELS[h.default_sport] ?? h.default_sport;
}

export default function HolidaysPage() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const canSchedule = role === "admin" || role === "coach";

  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [matches, setMatches] = useState<Array<{ id: string; details: any }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState<HolidaySortKey>>({ key: "holiday_date", dir: "desc" });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<HolidayRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<HolidayRow | null>(null);

  async function load() {
    setLoading(true);
    const [hRes, mRes] = await Promise.all([
      db.from("holidays").select("*").order("holiday_date", { ascending: false }),
      db.from("matches").select("id,details"),
    ]);
    if (hRes.data) setHolidays(hRes.data as HolidayRow[]);
    if (mRes.data) setMatches(mRes.data as any);
    setLoading(false);
  }

  useEffect(() => {
    void load();
    const off = db.subscribe(["holidays", "matches"], () => void load());
    return off;
  }, []);

  const matchCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of matches) {
      if (m.details?.stage !== "holiday") continue;
      const hName = String(m.details?.holiday_name ?? "").trim();
      if (!hName) continue;
      counts[hName] = (counts[hName] ?? 0) + 1;
    }
    return counts;
  }, [matches]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? holidays.filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            resolveHolidaySportLabel(h).toLowerCase().includes(q) ||
            (h.description ?? "").toLowerCase().includes(q),
        )
      : holidays;

    return sortRows(list, sort, (h, key) => {
      switch (key) {
        case "name":
          return h.name;
        case "holiday_date":
          return h.holiday_date ?? "";
        case "sport":
          return resolveHolidaySportLabel(h);
        case "matches":
          return matchCounts[h.name] ?? 0;
        case "active":
          return h.active ? 1 : 0;
      }
    });
  }, [holidays, search, sort, matchCounts]);

  async function toggleActive(h: HolidayRow) {
    const { error } = await db
      .from("holidays")
      .update({ active: !h.active })
      .eq("id", h.id);
    if (error) return toast.error(error.message);
    toast.success(h.active ? `"${h.name}" wagtlaýyn öçürildi` : `"${h.name}" işjeňleşdirildi`);
    void load();
  }

  async function executeDelete() {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    const { error } = await db.from("holidays").delete().eq("id", target.id);
    if (error) return toast.error(error.message);
    toast.success(`"${target.name}" pozuldy`);
    void load();
  }

  const activeCount = holidays.filter((h) => h.active).length;
  const customSportCount = holidays.filter((h) => h.default_sport === "custom").length;

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <PartyPopper className="size-4 text-amber-500" /> Bir gezeklik baýramçylyk çäreleri
          </div>
          <h1 className="mt-1.5 text-3xl lg:text-4xl font-bold tracking-tight">Baýramçylyklar</h1>
          <p className="text-muted-foreground mt-1.5">
            Admin tarapyndan girizilýän baýramçylyklar we olarda geçirilýän ýörite ýa-da standart sport görnüşleri.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link to="/schedule">
              <CalendarDays className="size-4" /> Oýun tertibi
            </Link>
          </Button>
          {isAdmin && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> Täze baýramçylyk goş
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center gap-3.5">
            <div className="rounded-xl bg-amber-500/10 p-3 text-amber-600 dark:text-amber-400">
              <PartyPopper className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Jemi baýramçylyklar</div>
              <div className="text-2xl font-bold tabular-nums">{holidays.length}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-3.5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <Trophy className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Işjeň baýramçylyklar</div>
              <div className="text-2xl font-bold tabular-nums">{activeCount}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-3.5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <CalendarDays className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Ýörite sport görnüşli</div>
              <div className="text-2xl font-bold tabular-nums">{customSportCount}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Baýramçylyk ýa sport gözle..."
            className="pl-9 h-9"
          />
        </div>
        <div className="text-xs text-muted-foreground">
          Görkezilýär: <b className="text-foreground tabular-nums">{rows.length}</b> baýramçylyk
        </div>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableHead label="Baýramçylyk / Ýaryş" sortKey="name" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
                <SortableHead label="Senesi" sortKey="holiday_date" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} />
                <SortableHead label="Sport görnüşi" sortKey="sport" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k))} />
                <SortableHead label="Oýunlar" sortKey="matches" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} align="center" />
                <SortableHead label="Ýagdaý" sortKey="active" sort={sort} onSort={(k) => setSort((p) => toggleSort(p, k, "desc"))} />
                {(isAdmin || canSchedule) && <TableHead className="text-right">Amallar</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    Ýüklenýär...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    Baýramçylyk tapylmady
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>
                      <div className="font-semibold">{h.name}</div>
                      {h.description && (
                        <div className="text-xs text-muted-foreground line-clamp-1 max-w-md mt-0.5">
                          {h.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                      {h.holiday_date || "—"}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      <span className="font-medium text-foreground">{resolveHolidaySportLabel(h)}</span>
                      {h.default_sport === "custom" && (
                        <span className="ml-1.5 text-[11px] text-amber-700 dark:text-amber-300">(Ýörite)</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono tabular-nums">
                      {matchCounts[h.name] ?? 0}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <span
                        className={
                          h.active
                            ? "font-semibold text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }
                      >
                        {h.active ? "Işjeň" : "Öçürilen"}
                      </span>
                    </TableCell>
                    {(isAdmin || canSchedule) && (
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {canSchedule && (
                            <Button asChild size="sm" variant="outline" className="h-7 text-xs gap-1">
                              <Link to={`/schedule?holiday=${encodeURIComponent(h.name)}`}>
                                <Plus className="size-3" /> Oýun goş
                              </Link>
                            </Button>
                          )}
                          {isAdmin && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                title={h.active ? "Öçür" : "Işjeňleşdir"}
                                onClick={() => void toggleActive(h)}
                              >
                                <Power className={`size-3.5 ${h.active ? "text-emerald-600" : "text-muted-foreground"}`} />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Üýtget"
                                onClick={() => {
                                  setEditing(h);
                                  setDialogOpen(true);
                                }}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Poz"
                                onClick={() => setConfirmDelete(h)}
                              >
                                <Trash2 className="size-3.5 text-destructive" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {isAdmin && (
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          {dialogOpen && (
            <HolidayFormDialog
              existing={editing}
              onSaved={() => {
                setDialogOpen(false);
                void load();
              }}
            />
          )}
        </Dialog>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Baýramçylygy pozmalymy?"
        description={
          confirmDelete
            ? `"${confirmDelete.name}" sanawdan pozular. Öňki geçirilen oýunlar raspisanýede saklanar.`
            : ""
        }
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function HolidayFormDialog({
  existing,
  onSaved,
}: {
  existing: HolidayRow | null;
  onSaved: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [holidayDate, setHolidayDate] = useState(existing?.holiday_date ?? new Date().toISOString().slice(0, 10));
  const [sportMode, setSportMode] = useState<string>(existing?.default_sport ?? "custom");
  const [customSportPreset, setCustomSportPreset] = useState<string>(() => {
    const cs = existing?.custom_sport_name ?? HOLIDAY_CUSTOM_SPORTS[0];
    return (HOLIDAY_CUSTOM_SPORTS as readonly string[]).includes(cs) ? cs : "_manual";
  });
  const [customSportText, setCustomSportText] = useState<string>(existing?.custom_sport_name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [active, setActive] = useState<boolean>(existing?.active ?? true);
  const [busy, setBusy] = useState(false);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) return toast.error("Baýramçylygyň adyny giriziň");

    const isCustom = sportMode === "custom";
    const resolvedCustomSport = isCustom
      ? (customSportPreset === "_manual" ? customSportText : customSportPreset).trim()
      : null;

    if (isCustom && !resolvedCustomSport) {
      return toast.error("Ýörite sport görnüşiniň adyny giriziň (meselem: Estafeta)");
    }

    setBusy(true);
    const payload = {
      name: cleanName,
      holiday_date: holidayDate || null,
      default_sport: sportMode,
      custom_sport_name: resolvedCustomSport,
      description: description.trim() || null,
      active,
    };

    const { error } = existing
      ? await db.from("holidays").update(payload).eq("id", existing.id)
      : await db.from("holidays").insert(payload);

    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(existing ? "Baýramçylyk täzelendi" : "Täze baýramçylyk goşuldy");
    onSaved();
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {existing ? "Baýramçylygy üýtgetmek" : "Täze baýramçylyk goşmak"}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Baýramçylygyň / Ýaryşyň ady *</Label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Meselem: Nowruz baýramy sport festiwaly"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Senesi</Label>
            <Input
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Esasy sport görnüşi</Label>
            <Select value={sportMode} onValueChange={setSportMode}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">Başga sport (Estafeta, Ylgaw...)</SelectItem>
                {Object.entries(SPORT_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {sportMode === "custom" && (
          <div className="rounded-xl border bg-muted/30 p-3.5 space-y-2.5">
            <Label className="text-xs">Ýörite sport görnüşini saýlaň ýa-da ýazyň *</Label>
            <Select value={customSportPreset} onValueChange={setCustomSportPreset}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HOLIDAY_CUSTOM_SPORTS.map((cs) => (
                  <SelectItem key={cs} value={cs}>
                    {cs}
                  </SelectItem>
                ))}
                <SelectItem value="_manual">El bilen başga sport ady ýaz...</SelectItem>
              </SelectContent>
            </Select>
            {customSportPreset === "_manual" && (
              <Input
                value={customSportText}
                onChange={(e) => setCustomSportText(e.target.value)}
                placeholder="Meselem: 4x100 estafeta, Bagtyýarlyk ylgawy..."
              />
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Düşündiriş / Geçiriliş tertibi</Label>
          <Textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ýaryşyň şertleri ýa-da gysgaça maglumat..."
          />
        </div>

        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <Checkbox checked={active} onCheckedChange={(v) => setActive(Boolean(v))} />
          <span>Işjeň (oýun goşulanda sanawda görkezilsin)</span>
        </label>
      </div>

      <DialogFooter>
        <Button onClick={() => void handleSave()} disabled={busy}>
          {busy ? "Ýatda saklanýar..." : "Ýatda sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
