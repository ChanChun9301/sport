import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/session-token";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  Database,
  Download,
  Eye,
  HardDrive,
  Layers,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

type TableInfo = { name: string; count: number };

const TABLE_LABELS: Record<string, { title: string; desc: string }> = {
  teams: { title: "Komandalar", desc: "Institut komandalary we olaryň reýtingi" },
  team_players: { title: "Komanda oýunçylary", desc: "Häzirki we öňki oýunçylaryň maglumatlary" },
  individual_registrations: { title: "Şahsy hasaba alyşlar", desc: "Şahsy gatnaşyjylar" },
  matches: { title: "Oýunlar we netijeler", desc: "Liga, pleý-off we baýramçylyk oýunlary" },
  venues: { title: "Meýdançalar", desc: "Sport zallary we açyk meýdançalar" },
  media_assets: { title: "Media faýllary", desc: "Galereýa suratlary we wideolary" },
  announcements: { title: "Bildirişler", desc: "Resmi sport bildirişleri" },
  suggestions: { title: "Teklipler", desc: "Oýunçylaryň we trenerleriň teklipleri" },
  season_awards: { title: "Möwsüm baýraklary", desc: "Möwsümiň iň gowy oýunçylary we baýraklar" },
  seasons: { title: "Möwsümler", desc: "Okuw ýyllarynyň sport möwsümleri" },
  holidays: { title: "Baýramçylyklar", desc: "Admin tarapyndan dolandyrylýan baýramçylyk ýaryşlary" },
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "object") return JSON.stringify(val);
  const str = String(val);
  return str.length > 72 ? `${str.slice(0, 69)}...` : str;
}

export default function DatabasePage() {
  const { role } = useAuth();
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [dbSizeBytes, setDbSizeBytes] = useState<number>(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [reseeding, setReseeding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [previewTable, setPreviewTable] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const r = await apiFetch("/api/admin/database/tables");
      const b = await r.json();
      if (!r.ok) throw new Error(b?.error?.message || "Maglumat alyp bolmady");
      setTables(b.data || []);
      setDbSizeBytes(Number(b?.meta?.dbSizeBytes ?? 0));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (role === "admin") void load();
  }, [role]);

  if (role && role !== "admin") return <Navigate to="/dashboard" replace />;

  function toggle(name: string, checked: boolean) {
    setSelected((v) => (checked ? [...v, name] : v.filter((x) => x !== name)));
  }

  const allSelected = tables.length > 0 && tables.every((t) => selected.includes(t.name));

  async function executeClear() {
    setConfirmOpen(false);
    if (!selected.length) return;
    setDeleting(true);
    try {
      for (const name of selected) {
        const r = await apiFetch(`/api/admin/database/${name}`, { method: "DELETE" });
        const b = await r.json();
        if (!r.ok) throw new Error(b?.error?.message || `${name}: pozup bolmady`);
      }
      toast.success("Saýlanan tablisalaryň maglumatlary pozuldy");
      setSelected([]);
      await load();
    } catch (e: any) {
      toast.error(e.message);
      await load();
    } finally {
      setDeleting(false);
    }
  }

  async function handleReseed() {
    setReseeding(true);
    try {
      const r = await apiFetch("/api/admin/database/reseed", { method: "POST" });
      const b = await r.json();
      if (!r.ok) throw new Error(b?.error?.message || "Dikeldip bolmady");
      if (Array.isArray(b?.data)) setTables(b.data);
      else await load();
      toast.success("Başlangyç maglumatlar we ýetmeýän nusgalar dikeldildi");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setReseeding(false);
    }
  }

  async function handleExportJson() {
    setExporting(true);
    try {
      const r = await apiFetch("/api/admin/database/export");
      if (!r.ok) {
        const b = await r.json().catch(() => null);
        throw new Error(b?.error?.message || "Eksport edip bolmady");
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sport-baza-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("SQLite bazasynyň JSON ätiýaçlyk göçürişi ýüklenildi");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setExporting(false);
    }
  }

  async function openPreview(tableName: string) {
    setPreviewTable(tableName);
    setPreviewRows([]);
    setPreviewLoading(true);
    try {
      const r = await apiFetch(`/api/admin/database/tables/${tableName}/rows`);
      const b = await r.json();
      if (!r.ok) throw new Error(b?.error?.message || "Setirleri alyp bolmady");
      setPreviewRows(Array.isArray(b.data) ? b.data : []);
    } catch (e: any) {
      toast.error(e.message);
      setPreviewTable(null);
    } finally {
      setPreviewLoading(false);
    }
  }

  const total = tables.reduce((n, t) => n + t.count, 0);
  const previewCols = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  return (
    <div className="p-6 md:p-10 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <Database className="size-4" /> Admin paneli
          </div>
          <h1 className="mt-1.5 text-3xl md:text-4xl font-bold tracking-tight">Baza dolandyryşy</h1>
          <p className="mt-1.5 text-muted-foreground">
            SQLite3 maglumatlar bazasynyň ähli tablisalaryna gözegçilik ediň, ätiýaçlyk nusgasyny alyň ýa-da arassalaň.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="size-4 mr-2" /> Täzele
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleReseed()} disabled={reseeding}>
            <RotateCcw className="size-4 mr-2" />
            {reseeding ? "Dikeldilýär..." : "Nusgalary dikelt"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleExportJson()} disabled={exporting}>
            <Download className="size-4 mr-2 text-primary" />
            {exporting ? "Taýýarlanýar..." : "JSON göçüriş"}
          </Button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center gap-3.5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <Layers className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Tablisalar</div>
              <div className="text-2xl font-bold tabular-nums">{tables.length}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-3.5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <Database className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Jemi ýazgy sany</div>
              <div className="text-2xl font-bold tabular-nums">{total}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-3.5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <HardDrive className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">SQLite faýl göwrümi</div>
              <div className="text-2xl font-bold tabular-nums">{formatBytes(dbSizeBytes)}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <label className="flex items-center gap-2 cursor-pointer text-foreground font-medium">
            <Checkbox
              checked={allSelected}
              onCheckedChange={(chk) =>
                setSelected(chk ? tables.map((t) => t.name) : [])
              }
            />
            Ählisini saýla
          </label>
          <span>·</span>
          <span>
            Saýlanan: <b className="text-foreground tabular-nums">{selected.length}</b> tablisa
          </span>
        </div>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setConfirmOpen(true)}
          disabled={!selected.length || deleting}
        >
          <Trash2 className="size-4 mr-2" />
          {deleting ? "Pozulýar..." : `Saýlananlary poz (${selected.length})`}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0 divide-y">
          {loading ? (
            <div className="p-8 text-muted-foreground text-sm">Ýüklenýär...</div>
          ) : (
            tables.map((t) => {
              const info = TABLE_LABELS[t.name];
              return (
                <div
                  key={t.name}
                  className="flex items-center gap-4 px-5 py-4 hover:bg-muted/30 transition-colors"
                >
                  <Checkbox
                    checked={selected.includes(t.name)}
                    onCheckedChange={(v) => toggle(t.name, v === true)}
                    aria-label={`${info?.title || t.name} saýla`}
                  />
                  <div
                    className="min-w-0 flex-1 cursor-pointer"
                    onClick={() => toggle(t.name, !selected.includes(t.name))}
                  >
                    <div className="font-semibold">{info?.title || t.name}</div>
                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                      <span className="font-mono">{t.name}</span>
                      {info?.desc && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{info.desc}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="text-sm font-medium tabular-nums shrink-0">{t.count} ýazgy</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="gap-1.5 shrink-0"
                    onClick={() => void openPreview(t.name)}
                    title="Setirleri gör"
                  >
                    <Eye className="size-4" />
                    <span className="hidden sm:inline">Gör</span>
                  </Button>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex gap-3 text-sm">
        <ShieldAlert className="size-5 shrink-0 text-amber-600" />
        <p>
          <b>Gorag:</b> Ulanyjy hasaplary, parollar, rollar we ulgam sazlamalary bu köpçülikleýin pozmak
          sanawyna goşulmady. Eger <b>Komandalar</b> ýa-da <b>Oýunlar</b> tablisalary arassalansa, olara bagly
          ýazgylar hem awtomatik täzelenýär. Arassalamazdan öň «JSON göçüriş» arkaly ätiýaçlyk nusgasyny alyp bilersiňiz.
        </p>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Saýlanan tablisalary arassalamalymy?"
        description={`${selected.map((n) => TABLE_LABELS[n]?.title || n).join(", ")} tablisalaryndaky ÄHLI ýazgylar pozular.`}
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeClear()}
      />

      <Dialog open={!!previewTable} onOpenChange={(o) => !o && setPreviewTable(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {previewTable ? `${TABLE_LABELS[previewTable]?.title || previewTable} (${previewTable})` : "Tablisa"}
            </DialogTitle>
            <DialogDescription>
              Ilkinji 50 setir görkezilýär.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-auto border rounded-xl">
            {previewLoading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Ýüklenýär...</div>
            ) : previewRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Bu tablisada ýazgy ýok.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {previewCols.map((col) => (
                      <TableHead key={col} className="font-mono text-xs whitespace-nowrap">
                        {col}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewRows.map((row, idx) => (
                    <TableRow key={String(row.id ?? idx)}>
                      {previewCols.map((col) => (
                        <TableCell key={col} className="text-xs font-mono whitespace-nowrap max-w-[260px] truncate">
                          {formatCellValue(row[col])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
