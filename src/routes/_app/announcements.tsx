import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/session-token";
import { db } from "@/lib/db";
import { SPORT_LABELS } from "@/lib/sports";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { CalendarDays, MapPin, Megaphone, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  sport: string | null;
  match_date: string | null;
  venue: string | null;
  priority: "normal" | "important" | "urgent";
  pinned: boolean;
  author_name: string;
  created_at: string;
}

const PRIORITY_LABELS: Record<string, string> = {
  normal: "Adaty bildiriş",
  important: "Möhüm",
  urgent: "Gyssagly",
};

export default function AnnouncementsPage() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AnnouncementItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AnnouncementItem | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/announcements");
      const body = await res.json();
      setItems(body.data ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const off = db.subscribe(["announcements"], () => void load());
    return off;
  }, []);

  const filtered = useMemo(() => {
    if (sportFilter === "all") return items;
    return items.filter((a) => a.sport === sportFilter);
  }, [items, sportFilter]);

  async function executeDelete() {
    const item = confirmDelete;
    setConfirmDelete(null);
    if (!item) return;
    const res = await apiFetch(`/api/announcements/${item.id}`, { method: "DELETE" });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast.error(body?.error?.message ?? "Pozulmady");
    toast.success("Bildiriş pozuldy");
    void load();
  }

  return (
    <div className="p-6 lg:p-10 space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
            <Megaphone className="size-3.5" /> Resmi habarlar we düzgünler
          </p>
          <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">
            Oýunlaryň bildirişleri
          </h1>
          <p className="text-muted-foreground mt-1.5">
            Oýun seneleri, meýdança üýtgeşmeleri we ýaryş düzgünleri barada admin bildirişleri.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select value={sportFilter} onValueChange={setSportFilter}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Sport görnüşi" />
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

          {isAdmin && (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
              className="gap-2"
            >
              <Plus className="size-4" /> Täze bildiriş goý
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card>
          <CardContent className="p-10 text-center text-muted-foreground">Ýüklenýär...</CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-14 text-center space-y-2">
            <Megaphone className="size-10 mx-auto text-muted-foreground/50" />
            <p className="font-semibold">Häzirlikçe bildiriş ýok</p>
            <p className="text-sm text-muted-foreground">
              {isAdmin
                ? "Täze bildiriş goşmak üçin ýokardaky düwmä basyň."
                : "Admin tarapyndan täze bildiriş goýlanda şu ýerde peýda bolar."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <Card
              key={item.id}
              className={cn(
                "transition-colors",
                item.pinned && "border-primary/50 bg-primary/[0.02]",
              )}
            >
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {item.pinned && (
                      <span className="inline-flex items-center gap-1 font-semibold text-primary">
                        <Pin className="size-3" /> Berkidilen
                      </span>
                    )}
                    {item.pinned && <span aria-hidden="true">·</span>}
                    <span
                      className={cn(
                        "font-medium",
                        item.priority === "urgent"
                          ? "text-destructive"
                          : item.priority === "important"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-muted-foreground",
                      )}
                    >
                      {PRIORITY_LABELS[item.priority] ?? item.priority}
                    </span>
                    {item.sport && SPORT_LABELS[item.sport] && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{SPORT_LABELS[item.sport]}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{new Date(item.created_at).toLocaleDateString("tk")}</span>
                  </div>
                  <CardTitle className="text-xl leading-snug">{item.title}</CardTitle>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Redaktirle"
                      onClick={() => {
                        setEditing(item);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Poz"
                      onClick={() => setConfirmDelete(item)}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                )}
              </CardHeader>

              <CardContent className="space-y-3">
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
                  {item.content}
                </p>
                {(item.match_date || item.venue) && (
                  <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border/60 text-xs text-muted-foreground">
                    {item.match_date && (
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <CalendarDays className="size-3.5 text-primary" /> {item.match_date}
                      </span>
                    )}
                    {item.venue && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-primary" /> {item.venue}
                      </span>
                    )}
                    <span className="ml-auto">Admin: {item.author_name}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        {dialogOpen && (
          <AnnouncementFormDialog
            existing={editing}
            onSaved={() => {
              setDialogOpen(false);
              setEditing(null);
              void load();
            }}
            onClose={() => {
              setDialogOpen(false);
              setEditing(null);
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Bildirişi pozmak"
        description={
          confirmDelete
            ? `"${confirmDelete.title}" bildirişini hemişelik pozmak isleýärsiňizmi?`
            : ""
        }
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function AnnouncementFormDialog({
  existing,
  onSaved,
  onClose,
}: {
  existing: AnnouncementItem | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [content, setContent] = useState(existing?.content ?? "");
  const [sport, setSport] = useState(existing?.sport ?? "none");
  const [matchDate, setMatchDate] = useState(existing?.match_date ?? "");
  const [venues, setVenues] = useState<Array<{ id: string; name: string; active: boolean }>>([]);
  const [venueSelect, setVenueSelect] = useState<string>(existing?.venue || "_none");
  const [customVenue, setCustomVenue] = useState<string>("");
  const [priority, setPriority] = useState<"normal" | "important" | "urgent">(
    existing?.priority ?? "normal",
  );
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await db.from("venues").select("id,name,active").order("name");
      const activeList = ((data ?? []) as Array<{ id: string; name: string; active: boolean }>).filter(
        (v) => v.active !== false,
      );
      setVenues(activeList);
      if (existing?.venue) {
        const existsInList = activeList.some((v) => v.name === existing.venue);
        if (existsInList) {
          setVenueSelect(existing.venue);
          setCustomVenue("");
        } else {
          setVenueSelect("_custom");
          setCustomVenue(existing.venue);
        }
      }
    })();
  }, [existing?.venue]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return toast.error("Sözbaşy we mazmuny hökmany");
    const finalVenue =
      venueSelect === "_none"
        ? null
        : venueSelect === "_custom"
          ? customVenue.trim() || null
          : venueSelect.trim() || null;

    setSaving(true);
    const url = existing ? `/api/announcements/${existing.id}` : "/api/announcements";
    const method = existing ? "PUT" : "POST";
    const res = await apiFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        content: content.trim(),
        sport: sport === "none" ? null : sport,
        match_date: matchDate.trim() || null,
        venue: finalVenue,
        priority,
        pinned,
      }),
    });
    const body = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) return toast.error(body?.error?.message ?? "Saklanyp bilmedi");
    toast.success(existing ? "Bildiriş täzelendi" : "Täze bildiriş goýuldy");
    onSaved();
  }

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {existing ? "Bildirişi redaktirle" : "Täze oýun bildirişi goý"}
        </DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Sözbaşy *</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Meselem: Woleýbol final duşuşygynyň wagty üýtgedildi"
            maxLength={160}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Sport görnüşi</Label>
            <Select value={sport} onValueChange={setSport}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Ähli sportlar</SelectItem>
                {Object.entries(SPORT_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Wajyplyk derejesi</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as any)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="normal">Adaty</SelectItem>
                <SelectItem value="important">Möhüm</SelectItem>
                <SelectItem value="urgent">Gyssagly</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Oýun senesi (islege görä)</Label>
            <Input type="date" value={matchDate} onChange={(e) => setMatchDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Meýdança (islege görä)</Label>
            <Select value={venueSelect} onValueChange={setVenueSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Meýdança saýlaň" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">Meýdança saýlanmadyk</SelectItem>
                {venues.map((v) => (
                  <SelectItem key={v.id} value={v.name}>
                    {v.name}
                  </SelectItem>
                ))}
                <SelectItem value="_custom">Başga meýdança ýaz...</SelectItem>
              </SelectContent>
            </Select>
            {venueSelect === "_custom" && (
              <Input
                value={customVenue}
                onChange={(e) => setCustomVenue(e.target.value)}
                placeholder="Meýdançanyň adyny ýazyň"
                maxLength={120}
              />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Bildiriş mazmuny *</Label>
          <Textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Oýunçylar we toparlar üçin jikme-jik maglumat..."
            maxLength={2000}
            required
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <Checkbox checked={pinned} onCheckedChange={(v) => setPinned(v === true)} />
          <span>Bu bildirişi sanawyň iň ýokarsyna berkit</span>
        </label>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Goý bolsun
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saklanýar..." : existing ? "Üýtgeşmeleri sakla" : "Bildirişi goý"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
