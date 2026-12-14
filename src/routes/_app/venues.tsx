import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, Pencil, Search, Trash2, MapPin } from "lucide-react";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";

const KIND_LABELS: Record<string, string> = {
  zal: "Sport zaly",
  meydança: "Meýdança",
  stol: "Stol",
  kort: "Kort",
};

type Venue = {
  id: string;
  name: string;
  kind: string;
  location: string | null;
  capacity: number | null;
  active: boolean;
};

type VenueSortKey = "name" | "kind" | "location" | "capacity" | "active";

function VenuesPage() {
  const { role } = useAuth();
  const [rows, setRows] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [tableSort, setTableSort] = useState<SortState<VenueSortKey> | null>({
    key: "name",
    dir: "asc",
  });
  const [editing, setEditing] = useState<Venue | null>(null);
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const canManage = role === "admin";

  async function load() {
    setLoading(true);
    const { data, error } = await (db as any).from("venues").select("*").order("name");
    if (error) toast.error(error.message);
    setRows((data ?? []) as Venue[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function executeDelete() {
    const ids = confirmDelete;
    setConfirmDelete(null);
    if (!ids || ids.length === 0) return;
    const res = await apiFetch("/api/db/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ table: "venues", ids }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast.error(body?.error?.message ?? "Pozup bolmady");
    toast.success(`${body?.deleted ?? ids.length} meýdança pozuldy`);
    setSelectedIds([]);
    load();
  }

  const quickSortVal =
    tableSort?.key === "name" && tableSort.dir === "asc"
      ? "name_asc"
      : tableSort?.key === "name" && tableSort.dir === "desc"
        ? "name_desc"
        : tableSort?.key === "capacity" && tableSort.dir === "desc"
          ? "capacity_desc"
          : "custom";

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (kindFilter !== "all" && r.kind !== kindFilter) return false;
      if (q) {
        const hit =
          r.name.toLowerCase().includes(q) || (r.location ?? "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
    return sortRows(list, tableSort, (r, key) => {
      switch (key) {
        case "name":
          return r.name;
        case "kind":
          return KIND_LABELS[r.kind] ?? r.kind;
        case "location":
          return r.location ?? "";
        case "capacity":
          return r.capacity;
        case "active":
          return r.active;
      }
    });
  }, [rows, search, kindFilter, tableSort]);

  const allSelected = visibleRows.length > 0 && visibleRows.every((r) => selectedIds.includes(r.id));

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight">Meýdançalar</h1>
          <p className="text-muted-foreground mt-1.5">Sport zallary, meýdançalar we stollar.</p>
        </div>
        {canManage && (
          <Dialog
            open={open}
            onOpenChange={(o) => {
              setOpen(o);
              if (!o) setEditing(null);
            }}
          >
            <DialogTrigger asChild>
              <Button size="lg" className="gap-2">
                <Plus className="size-4" /> Täze meýdança
              </Button>
            </DialogTrigger>
            <VenueDialog
              initial={editing}
              onSaved={() => {
                setOpen(false);
                setEditing(null);
                load();
              }}
            />
          </Dialog>
        )}
      </div>

      {/* Filters & A-Z sorting */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52 max-w-xs">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Meýdança ýa-da ýeri gözle..."
            className="pl-9 h-9"
          />
        </div>
        <Select value={kindFilter} onValueChange={setKindFilter}>
          <SelectTrigger className="w-44 h-9 text-xs">
            <SelectValue placeholder="Görnüşi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli görnüşler</SelectItem>
            {Object.entries(KIND_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={quickSortVal}
          onValueChange={(v) => {
            if (v === "name_asc") setTableSort({ key: "name", dir: "asc" });
            else if (v === "name_desc") setTableSort({ key: "name", dir: "desc" });
            else if (v === "capacity_desc") setTableSort({ key: "capacity", dir: "desc" });
          }}
        >
          <SelectTrigger className="w-44 h-9 text-xs">
            <SelectValue placeholder="Tertiple" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name_asc">A–Z (Ady)</SelectItem>
            <SelectItem value="name_desc">Z–A (Ady)</SelectItem>
            <SelectItem value="capacity_desc">Sygym (köp → az)</SelectItem>
            {quickSortVal === "custom" && <SelectItem value="custom">Sütün tertibi</SelectItem>}
          </SelectContent>
        </Select>
      </div>

      {canManage && selectedIds.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5 text-sm">
          <span>
            Saýlanan: <strong>{selectedIds.length}</strong> meýdança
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

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-10 text-muted-foreground">Ýüklenýär...</div>
        ) : visibleRows.length === 0 ? (
          <div className="p-16 text-center">
            <MapPin className="size-10 mx-auto text-muted-foreground/60" />
            <p className="mt-4 font-semibold">Meýdança ýok</p>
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
                        setSelectedIds(chk ? visibleRows.map((r) => r.id) : [])
                      }
                      aria-label="Ählisini saýla"
                    />
                  </TableHead>
                )}
                <SortableHead
                  label="Ady"
                  sortKey="name"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Görnüşi"
                  sortKey="kind"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Ýerleşýän ýeri"
                  sortKey="location"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Sygym"
                  sortKey="capacity"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                />
                <SortableHead
                  label="Ýagdaý"
                  sortKey="active"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                />
                {canManage && <TableHead className="w-28" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((v) => (
                <TableRow key={v.id}>
                  {canManage && (
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(v.id)}
                        onCheckedChange={(chk) =>
                          setSelectedIds((prev) =>
                            chk ? [...prev, v.id] : prev.filter((x) => x !== v.id),
                          )
                        }
                        aria-label={`${v.name} saýla`}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">{v.name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{KIND_LABELS[v.kind] ?? v.kind}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{v.location ?? "-"}</TableCell>
                  <TableCell>{v.capacity ?? "-"}</TableCell>
                  <TableCell>
                    {v.active ? <Badge>Işjeň</Badge> : <Badge variant="outline">Ýapyk</Badge>}
                  </TableCell>
                  {canManage && (
                    <TableCell className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          setEditing(v);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setConfirmDelete([v.id])}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Meýdançalary pozmalymy?"
        description="Saýlanan meýdançalar bazadan pozular."
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function VenueDialog({
  initial,
  onSaved,
}: {
  initial: Venue | null;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState(initial?.kind ?? "zal");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [capacity, setCapacity] = useState(initial?.capacity?.toString() ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!name.trim()) return toast.error("Ady gerek");
    setSaving(true);
    const payload = {
      name: name.trim(),
      kind,
      location: location.trim() || null,
      capacity: capacity ? Number(capacity) : null,
      active,
    };
    const q = initial
      ? (db as any).from("venues").update(payload).eq("id", initial.id)
      : (db as any).from("venues").insert(payload);
    const { error } = await q;
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Saklandy");
    onSaved();
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{initial ? "Meýdançany üýtget" : "Täze meýdança"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Ady *</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label>Görnüşi</Label>
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(KIND_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Ýerleşýän ýeri</Label>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={150} />
        </div>
        <div className="space-y-2">
          <Label>Sygymy (oturgyç)</Label>
          <Input
            type="number"
            min={0}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Işjeň
        </label>
      </div>
      <DialogFooter>
        <Button onClick={submit} disabled={saving}>
          {saving ? "Saklanýar..." : "Sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export default VenuesPage;
