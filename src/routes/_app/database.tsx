import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/session-token";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Database, RefreshCw, Trash2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

type TableInfo = { name: string; count: number };
const labels: Record<string, string> = {
  teams: "Komandalar",
  team_players: "Komanda oýunçylary",
  individual_registrations: "Şahsy hasaba alyşlar",
  matches: "Oýunlar we netijeler",
  venues: "Meýdançalar",
  media_assets: "Media faýllary",
  announcements: "Bildirişler",
  suggestions: "Teklipler",
};

export default function DatabasePage() {
  const { role } = useAuth();
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const r = await apiFetch("/api/admin/database/tables");
      const b = await r.json();
      if (!r.ok) throw new Error(b?.error?.message || "Maglumat alyp bolmady");
      setTables(b.data || []);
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

  const total = tables.reduce((n, t) => n + t.count, 0);

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div>
        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
          <Database className="size-4" /> Admin paneli
        </div>
        <h1 className="mt-2 text-3xl md:text-4xl font-bold">Baza dolandyryşy</h1>
        <p className="mt-2 text-muted-foreground">
          Tablisalaryň maglumat sanyny görüň we zerur bolsa saýlanan tablisalary arassalaň.
        </p>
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
            Jemi: <b className="text-foreground">{total}</b> ýazgy · {tables.length} tablisa
          </span>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="size-4 mr-2" /> Täzele
          </Button>
          <Button
            variant="destructive"
            onClick={() => setConfirmOpen(true)}
            disabled={!selected.length || deleting}
          >
            <Trash2 className="size-4 mr-2" />
            {deleting ? "Pozulýar..." : `Saýlananlary poz (${selected.length})`}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0 divide-y">
          {loading ? (
            <div className="p-8 text-muted-foreground">Ýüklenýär...</div>
          ) : (
            tables.map((t) => (
              <label
                key={t.name}
                className="flex items-center gap-4 p-5 cursor-pointer hover:bg-muted/40"
              >
                <Checkbox
                  checked={selected.includes(t.name)}
                  onCheckedChange={(v) => toggle(t.name, v === true)}
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{labels[t.name] || t.name}</div>
                  <div className="text-xs text-muted-foreground font-mono">{t.name}</div>
                </div>
                <span className="text-sm tabular-nums">{t.count} ýazgy</span>
              </label>
            ))
          )}
        </CardContent>
      </Card>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex gap-3 text-sm">
        <ShieldAlert className="size-5 shrink-0 text-amber-600" />
        <p>
          <b>Gorag:</b> Ulanyjy hasaplary, parollar, rollar we ulgam sazlamalary bu köpçülikleýin pozmak
          sanawyna goşulmady. Pozmak amaly yzyna gaýtarylmaýar.
        </p>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Saýlanan tablisalary arassalamalymy?"
        description={`${selected.map((n) => labels[n] || n).join(", ")} tablisalaryndaky ÄHLI ýazgylar pozular.`}
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeClear()}
      />
    </div>
  );
}
