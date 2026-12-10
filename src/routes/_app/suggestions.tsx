import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/session-token";
import { db } from "@/lib/db";
import { SPORT_LABELS } from "@/lib/sports";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { MessageSquarePlus, Reply, Send, Trash2, CheckCircle2, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SuggestionItem {
  id: string;
  user_id: string;
  team_id: string | null;
  sport: string | null;
  subject: string;
  message: string;
  status: "pending" | "answered" | "closed";
  admin_reply: string | null;
  replied_by: string | null;
  replied_at: string | null;
  created_at: string;
  author_name: string;
  author_username: string;
  team_name: string | null;
  replier_name: string | null;
}

export default function SuggestionsPage() {
  const { user, role } = useAuth();
  const isAdmin = role === "admin";

  const [items, setItems] = useState<SuggestionItem[]>([]);
  const [teams, setTeams] = useState<Array<{ id: string; name: string; sport: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "answered">("all");
  const [confirmDelete, setConfirmDelete] = useState<SuggestionItem | null>(null);

  // New suggestion form state (for players/coaches/users)
  const [subject, setSubject] = useState("");
  const [teamId, setTeamId] = useState("none");
  const [sport, setSport] = useState("none");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  // Admin reply modal
  const [replyingTo, setReplyingTo] = useState<SuggestionItem | null>(null);

  async function load() {
    if (role === "guest") return;
    setLoading(true);
    try {
      const [sRes, tRes] = await Promise.all([
        apiFetch("/api/suggestions").then((r) => r.json()),
        db.from("teams").select("id,name,sport").order("name"),
      ]);
      setItems(sRes?.data ?? []);
      setTeams((tRes.data as any[]) ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (role !== "guest") {
      void load();
      const off = db.subscribe(["suggestions"], () => void load());
      return off;
    }
  }, [role]);

  const filtered = useMemo(() => {
    if (statusFilter === "all") return items;
    if (statusFilter === "pending") return items.filter((i) => i.status === "pending");
    return items.filter((i) => i.status !== "pending");
  }, [items, statusFilter]);

  if (role === "guest") {
    return <Navigate to="/dashboard" replace />;
  }

  const pendingCount = items.filter((i) => i.status === "pending").length;

  async function handleSubmitSuggestion(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return toast.error("Mowzuk we teklip mazmunyny ýazyň");
    setSending(true);
    const res = await apiFetch("/api/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_id: teamId === "none" ? null : teamId,
        sport: sport === "none" ? null : sport,
        subject: subject.trim(),
        message: message.trim(),
      }),
    });
    const body = await res.json().catch(() => null);
    setSending(false);
    if (!res.ok) return toast.error(body?.error?.message ?? "Ugradylmady");
    toast.success("Teklibiňiz admina üstünlikli ugradyldy");
    setSubject("");
    setMessage("");
    setTeamId("none");
    setSport("none");
    void load();
  }

  async function executeDelete() {
    const item = confirmDelete;
    setConfirmDelete(null);
    if (!item) return;
    const res = await apiFetch(`/api/suggestions/${item.id}`, { method: "DELETE" });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast.error(body?.error?.message ?? "Pozulmady");
    toast.success("Pozuldy");
    void load();
  }

  return (
    <div className="p-6 lg:p-10 space-y-8 max-w-5xl">
      <div>
        <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
          <MessageSquarePlus className="size-3.5" /> Oýunçy we Admin aragatnaşygy
        </p>
        <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">
          {isAdmin ? "Oýunçylaryň teklipleri we jogaplar" : "Admina teklip we ýüzlenme"}
        </h1>
        <p className="text-muted-foreground mt-1.5">
          {isAdmin
            ? "Toparlara gatnaşýan oýunçylardan we trenerlerden gelen teklipleri görüň hem-de jogap beriň."
            : "Topar ýa-da ýaryş tertibi bilen bagly teklipleriňizi göni admina ýazyň we jogabyny şu ýerde okaň."}
        </p>
      </div>

      {/* Write suggestion form (shown for players/coaches, and available if anyone wants to send) */}
      {!isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Admina täze teklip ýaz</CardTitle>
            <CardDescription>
              Teklibiňiz admin panelinde görünýär we admin jogap berende aşakdaky sanawda peýda bolar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitSuggestion} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1 space-y-1.5">
                  <Label>Komandaňyz (islege görä)</Label>
                  <Select value={teamId} onValueChange={setTeamId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Komanda saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Komanda görkezilmedik</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-1 space-y-1.5">
                  <Label>Sport görnüşi</Label>
                  <Select value={sport} onValueChange={setSport}>
                    <SelectTrigger>
                      <SelectValue placeholder="Sport saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Umumy</SelectItem>
                      {Object.entries(SPORT_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-1 space-y-1.5">
                  <Label>Mowzuk *</Label>
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Meselem: Oýun wagtyny üýtgetmek"
                    maxLength={160}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Teklibiňiz ýa-da soragyňyz *</Label>
                <Textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Teklibiňizi jikme-jik ýazyň..."
                  maxLength={2000}
                  required
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={sending} className="gap-2">
                  <Send className="size-4" />
                  {sending ? "Ugradylýar..." : "Admina ugrat"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
          <TabsList>
            <TabsTrigger value="all">Ählisi ({items.length})</TabsTrigger>
            <TabsTrigger value="pending">Jogap garaşýan ({pendingCount})</TabsTrigger>
            <TabsTrigger value="answered">Jogap berlen ({items.length - pendingCount})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Suggestions List */}
      {loading ? (
        <Card>
          <CardContent className="p-10 text-center text-muted-foreground">Ýüklenýär...</CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-14 text-center space-y-2">
            <MessageSquarePlus className="size-10 mx-auto text-muted-foreground/50" />
            <p className="font-semibold">Entäk teklip ýok</p>
            <p className="text-sm text-muted-foreground">
              {isAdmin
                ? "Oýunçylar tarapyndan täze teklip ýazylanda şu ýerde görkeziler."
                : "Ýokardaky formany dolduryp admina ilkinji teklibiňizi ýazyp bilersiňiz."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isAnswered = item.status !== "pending" && !!item.admin_reply;
            const canDelete = isAdmin || (item.user_id === user?.id && item.status === "pending");
            return (
              <Card key={item.id}>
                <CardHeader className="pb-2 flex flex-row items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-semibold",
                          isAnswered ? "text-primary" : "text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {isAnswered ? (
                          <>
                            <CheckCircle2 className="size-3.5" /> Jogap berildi
                          </>
                        ) : (
                          <>
                            <Clock className="size-3.5" /> Jogap garaşylýar
                          </>
                        )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-foreground">{item.author_name}</span>
                      <span className="font-mono">@{item.author_username}</span>
                      {item.team_name && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Komanda: {item.team_name}</span>
                        </>
                      )}
                      {item.sport && SPORT_LABELS[item.sport] && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{SPORT_LABELS[item.sport]}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{new Date(item.created_at).toLocaleDateString("tk")}</span>
                    </div>
                    <CardTitle className="text-lg">{item.subject}</CardTitle>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant={isAnswered ? "outline" : "default"}
                        onClick={() => setReplyingTo(item)}
                        className="gap-1.5"
                      >
                        <Reply className="size-3.5" />
                        {isAnswered ? "Jogaby üýtget" : "Jogap ber"}
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setConfirmDelete(item)}
                        title="Poz"
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
                    {item.message}
                  </p>

                  {item.admin_reply && (
                    <div className="rounded-xl bg-primary/5 border border-primary/20 p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-primary font-semibold">
                        <span>Adminiň jogaby ({item.replier_name || "Admin"})</span>
                        {item.replied_at && (
                          <span className="font-mono font-normal text-muted-foreground">
                            {new Date(item.replied_at).toLocaleDateString("tk")}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                        {item.admin_reply}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!replyingTo} onOpenChange={(o) => !o && setReplyingTo(null)}>
        {replyingTo && (
          <AdminReplyDialog
            item={replyingTo}
            onSaved={() => {
              setReplyingTo(null);
              void load();
            }}
            onClose={() => setReplyingTo(null)}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Teklibi pozmak"
        description={
          confirmDelete
            ? `"${confirmDelete.subject}" teklibini pozmak isleýärsiňizmi?`
            : ""
        }
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function AdminReplyDialog({
  item,
  onSaved,
  onClose,
}: {
  item: SuggestionItem;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [reply, setReply] = useState(item.admin_reply ?? "");
  const [status, setStatus] = useState<"answered" | "closed">(
    item.status === "closed" ? "closed" : "answered",
  );
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim()) return toast.error("Jogap mazmunyny ýazyň");
    setSaving(true);
    const res = await apiFetch(`/api/suggestions/${item.id}/reply`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        admin_reply: reply.trim(),
        status,
      }),
    });
    const body = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) return toast.error(body?.error?.message ?? "Jogap saklanmady");
    toast.success("Jogap oýunça iberildi");
    onSaved();
  }

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Teklibe jogap bermek</DialogTitle>
        <DialogDescription>
          {item.author_name} (@{item.author_username}) — {item.subject}
        </DialogDescription>
      </DialogHeader>
      <div className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
        {item.message}
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Admin jogaby *</Label>
          <Textarea
            rows={4}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Oýunçynyň teklibine jogabyňyzy ýazyň..."
            maxLength={2000}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label>Ýagdaý</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as any)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="answered">Jogap berildi</SelectItem>
              <SelectItem value="closed">Ýapyldy</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Goý bolsun
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saklanýar..." : "Jogaby iber"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
