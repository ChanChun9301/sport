import { Link, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { useSeasons } from "@/lib/use-seasons";
import { uploadMedia } from "@/lib/media-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Settings as SettingsIcon, Building2, Trophy, CalendarRange } from "lucide-react";

type Settings = {
  id?: string;
  institute_name: string;
  season: string;
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  logo_url: string | null;
  match_duration_minutes: number;
  volleyball_best_of: number;
  table_tennis_best_of: number;
  league_rules: string | null;
};

const DEFAULTS: Settings = {
  institute_name: "",
  season: "",
  contact_email: "",
  contact_phone: "",
  address: "",
  logo_url: "",
  match_duration_minutes: 60,
  volleyball_best_of: 5,
  table_tennis_best_of: 5,
  league_rules: "",
};

function SettingsPage() {
  const { role, loading: authLoading } = useAuth();
  const { seasonNames } = useSeasons();
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);

  const canEdit = role === "admin";

  async function load() {
    const { data } = await (db as any).from("app_settings").select("*").limit(1).maybeSingle();
    if (data) setS({ ...DEFAULTS, ...(data as Settings) });
    setLoading(false);
  }

  useEffect(() => {
    if (role === "admin") {
      load();
    }
  }, [role]);

  if (!authLoading && role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleLogoUpload(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Diňe surat faýly saýlaň");
    setLogoBusy(true);
    try {
      const res = await uploadMedia(file, { purpose: "logo" });
      setS((prev) => ({ ...prev, logo_url: res.url }));
      toast.success("Institut logotipi ýüklendi");
    } catch (e: any) {
      toast.error(e.message || "Logotip ýüklenmedi");
    } finally {
      setLogoBusy(false);
    }
  }

  async function save() {
    if (!s.id) return;
    setSaving(true);
    const { error } = await (db as any)
      .from("app_settings")
      .update({
        institute_name: s.institute_name,
        season: s.season,
        contact_email: s.contact_email,
        contact_phone: s.contact_phone,
        address: s.address,
        logo_url: s.logo_url,
        match_duration_minutes: s.match_duration_minutes,
        volleyball_best_of: s.volleyball_best_of,
        table_tennis_best_of: s.table_tennis_best_of,
        league_rules: s.league_rules,
      })
      .eq("id", s.id);
    if (!error && s.season) {
      await apiFetch("/api/db/seasons/set-current", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: s.season }),
      }).catch(() => {});
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Sazlamalar saklandy");
  }

  if (loading) {
    return (
      <div className="p-6 lg:p-10 max-w-3xl space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-10 max-w-3xl space-y-8">
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
          <SettingsIcon className="size-3.5" /> Sazlamalar
        </div>
        <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">Ulgam sazlamalary</h1>
        <p className="text-muted-foreground mt-1.5">
          Institutyň esasy maglumatlary we ligalaryň umumy düzgünleri.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="size-5 text-primary" /> Institut maglumatlary
          </CardTitle>
          <CardDescription>Atlandyrma, möwsüm, logotip we kontaktlar</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Institutyň doly ady</Label>
              <Input
                value={s.institute_name}
                onChange={(e) => setS({ ...s, institute_name: e.target.value })}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Möwsüm</Label>
                <Link
                  to="/seasons"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <CalendarRange className="size-3" /> Möwsümleri dolandyr
                </Link>
              </div>
              <Select
                value={s.season}
                onValueChange={(v) => setS({ ...s, season: v })}
                disabled={!canEdit}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Möwsümi saýlaň" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(new Set([s.season, ...seasonNames].filter(Boolean))).map((sn) => (
                    <SelectItem key={sn} value={sn}>
                      {sn}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Kontakt e-poçta</Label>
              <Input
                value={s.contact_email ?? ""}
                onChange={(e) => setS({ ...s, contact_email: e.target.value })}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Telefon</Label>
              <Input
                value={s.contact_phone ?? ""}
                onChange={(e) => setS({ ...s, contact_phone: e.target.value })}
                disabled={!canEdit}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Salgy</Label>
            <Input
              value={s.address ?? ""}
              onChange={(e) => setS({ ...s, address: e.target.value })}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-2">
            <Label>Institutyň logotipi (faýl)</Label>
            <div className="flex items-center gap-4">
              {s.logo_url && (
                <img
                  src={s.logo_url}
                  alt="Institut logotipi"
                  className="size-14 rounded-xl object-contain border p-1 shrink-0"
                />
              )}
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                disabled={!canEdit || logoBusy}
                onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-primary" /> Liganyň düzgünleri
          </CardTitle>
          <CardDescription>Oýun wagty, set sany we umumy düzgünler</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Oýun dowamlylygy (min)</Label>
              <Input
                type="number"
                min={10}
                value={s.match_duration_minutes}
                onChange={(e) => setS({ ...s, match_duration_minutes: Number(e.target.value) || 60 })}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Woleýbol — Best of</Label>
              <Input
                type="number"
                min={1}
                max={7}
                value={s.volleyball_best_of}
                onChange={(e) => setS({ ...s, volleyball_best_of: Number(e.target.value) || 5 })}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Stol tennisi — Best of</Label>
              <Input
                type="number"
                min={1}
                max={9}
                value={s.table_tennis_best_of}
                onChange={(e) => setS({ ...s, table_tennis_best_of: Number(e.target.value) || 5 })}
                disabled={!canEdit}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Liganyň düzgünleri</Label>
            <Textarea
              rows={5}
              value={s.league_rules ?? ""}
              onChange={(e) => setS({ ...s, league_rules: e.target.value })}
              disabled={!canEdit}
              placeholder="Ýeňiş — 3 utuk, deňlik — 1 utuk, ýeňliş — 0 utuk..."
            />
          </div>
        </CardContent>
      </Card>

      {canEdit && (
        <div className="flex justify-end">
          <Button onClick={save} disabled={saving} size="lg">
            {saving ? "Saklanýar..." : "Sakla"}
          </Button>
        </div>
      )}
    </div>
  );
}

export default SettingsPage;
