import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { uploadMedia, type TaggedPlayer } from "@/lib/media-upload";
import { SPORT_LABELS } from "@/lib/sports";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

type MediaItem = {
  id: string;
  original_name: string;
  title?: string | null;
  description?: string | null;
  sport?: string | null;
  match_id?: string | null;
  match_label?: string | null;
  match_date?: string | null;
  tagged_players?: TaggedPlayer[];
  mime_type: string;
  media_type: "image" | "video";
  size_bytes: number;
  url: string;
  uploaded_by: string;
  uploader_name?: string;
  created_at: string;
};

type MatchOption = {
  id: string;
  sport: string;
  match_date: string;
  team1_id: string | null;
  team2_id: string | null;
  label: string;
};

type PlayerOption = {
  id: string;
  full_name: string;
  team_id: string;
  team_name: string;
  sport?: string | null;
};

const formatSize = (b: number) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

export default function MediaPage() {
  const { user, role } = useAuth();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [matchOptions, setMatchOptions] = useState<MatchOption[]>([]);
  const [playerOptions, setPlayerOptions] = useState<PlayerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [mediaFilter, setMediaFilter] = useState<"all" | "image" | "video">("all");
  const [sportFilter, setSportFilter] = useState<string>("all");
  const [matchFilter, setMatchFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingTags, setEditingTags] = useState<MediaItem | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MediaItem | null>(null);

  const canUpload = role === "admin" || role === "coach" || role === "player";
  const isStaff = role === "admin" || role === "coach";

  const load = async () => {
    setLoading(true);
    try {
      const [mediaRes, mRes, tRes, pRes] = await Promise.all([
        apiFetch("/api/media").then((r) => r.json()),
        db.from("matches").select("id,sport,match_date,team1_id,team2_id,season").order("match_date", { ascending: false }),
        db.from("teams").select("id,name"),
        db.from("team_players").select("id,full_name,team_id,sport").order("full_name"),
      ]);

      setItems(mediaRes.data ?? []);
      const teamMap = Object.fromEntries((tRes.data ?? []).map((t: any) => [t.id, t.name]));

      setMatchOptions(
        (mRes.data ?? []).map((m: any) => ({
          id: m.id,
          sport: m.sport,
          match_date: m.match_date,
          team1_id: m.team1_id,
          team2_id: m.team2_id,
          label: `${teamMap[m.team1_id] ?? "—"} vs ${teamMap[m.team2_id] ?? "—"} (${SPORT_LABELS[m.sport] ?? m.sport} · ${m.match_date})`,
        })),
      );

      setPlayerOptions(
        (pRes.data ?? []).map((p: any) => ({
          id: p.id,
          full_name: p.full_name,
          team_id: p.team_id,
          team_name: teamMap[p.team_id] ?? "",
          sport: p.sport,
        })),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (mediaFilter !== "all" && item.media_type !== mediaFilter) return false;
      if (sportFilter !== "all" && item.sport !== sportFilter) return false;
      if (matchFilter !== "all" && item.match_id !== matchFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const title = (item.title || item.original_name).toLowerCase();
        const desc = (item.description || "").toLowerCase();
        const tags = (item.tagged_players ?? []).map((p) => p.name.toLowerCase()).join(" ");
        const matchLbl = (item.match_label || "").toLowerCase();
        if (!title.includes(q) && !desc.includes(q) && !tags.includes(q) && !matchLbl.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [items, mediaFilter, sportFilter, matchFilter, search]);

  const photoCount = items.filter((i) => i.media_type === "image").length;
  const videoCount = items.filter((i) => i.media_type === "video").length;

  async function executeDelete() {
    const item = confirmDelete;
    setConfirmDelete(null);
    if (!item) return;
    const res = await apiFetch(`/api/media/${item.id}`, {
      method: "DELETE",
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast.error(body?.error?.message ?? "Pozulmady");
    toast.success("Pozuldy");
    setActiveIndex(null);
    await load();
  }

  const activeItem = activeIndex !== null ? filtered[activeIndex] ?? null : null;

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-primary">Media arhiwi</p>
          <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">
            Surat we wideo galereýasy
          </h1>
          <p className="text-muted-foreground mt-1.5">
            Ýaryş duşuşyklaryndan pursatlar, oýun baglanyşygy we oýunçy bellemeleri (tegläp goşmak).
          </p>
        </div>

        {canUpload && (
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shrink-0">
                <Upload className="size-4" /> Surat / Wideo goş
              </Button>
            </DialogTrigger>
            <UploadGalleryDialog
              matches={matchOptions}
              players={playerOptions}
              onUploaded={() => {
                setUploadOpen(false);
                void load();
              }}
            />
          </Dialog>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <Tabs value={mediaFilter} onValueChange={(v) => setMediaFilter(v as any)}>
          <TabsList>
            <TabsTrigger value="all">Ählisi ({items.length})</TabsTrigger>
            <TabsTrigger value="image" className="gap-1.5">
              <ImageIcon className="size-3.5" /> Suratlar ({photoCount})
            </TabsTrigger>
            <TabsTrigger value="video" className="gap-1.5">
              <Film className="size-3.5" /> Wideolar ({videoCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-60">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Sözbaşy ýa-da oýunçy ady..."
              className="pl-9"
            />
          </div>
          <Select value={sportFilter} onValueChange={setSportFilter}>
            <SelectTrigger className="w-40">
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
          <Select value={matchFilter} onValueChange={setMatchFilter}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Oýun boýunça" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ähli oýunlar</SelectItem>
              {matchOptions.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Ýüklenýär...</div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-14 text-center space-y-3">
            <ImageIcon className="size-10 mx-auto text-muted-foreground/50" />
            <p className="font-semibold">Bu bölümde entäk surat ýa-da wideo ýok</p>
            <p className="text-sm text-muted-foreground">
              Ýaryşlardan surat ýa-da wideo paýlaşyp, oýna we oýunçylara belläp bilersiňiz.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item, idx) => {
            const title = item.title || item.original_name;
            const canEdit = isStaff || (canUpload && item.uploaded_by === user?.id);
            const tagged = item.tagged_players ?? [];
            return (
              <Card
                key={item.id}
                className="overflow-hidden group hover:border-primary/50 transition-colors flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="relative aspect-video bg-muted overflow-hidden text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.media_type === "image" ? (
                    <img
                      src={item.url}
                      alt={title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="relative w-full h-full bg-black">
                      <video
                        src={item.url}
                        className="w-full h-full object-cover opacity-90"
                        preload="metadata"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent grid place-items-center">
                        <div className="size-12 rounded-full bg-white/90 text-slate-900 grid place-items-center shadow-lg">
                          <Play className="size-5 ml-0.5" />
                        </div>
                      </div>
                    </div>
                  )}
                </button>

                <CardHeader className="pb-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1 flex-wrap">
                    <span>{item.media_type === "video" ? "Wideo" : "Surat"}</span>
                    {item.sport && SPORT_LABELS[item.sport] && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{SPORT_LABELS[item.sport]}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatSize(item.size_bytes)}</span>
                  </div>
                  <CardTitle className="text-base leading-snug line-clamp-2">
                    <button
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className="text-left hover:underline"
                    >
                      {title}
                    </button>
                  </CardTitle>
                  {item.match_label && (
                    <div className="text-xs text-primary font-medium flex items-center gap-1.5 pt-1 truncate">
                      <CalendarDays className="size-3.5 shrink-0" />
                      <span className="truncate">{item.match_label}</span>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="pt-0 mt-auto space-y-2.5">
                  {tagged.length > 0 && (
                    <div className="text-xs text-muted-foreground flex items-start gap-1.5">
                      <Users className="size-3.5 text-primary shrink-0 mt-0.5" />
                      <span className="line-clamp-2">
                        {tagged.map((p) => (p.team_name ? `${p.name} (${p.team_name})` : p.name)).join(", ")}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground pt-1 border-t border-border/50">
                    <div className="truncate">
                      {item.uploader_name || "Ulanyjy"} ·{" "}
                      {new Date(item.created_at).toLocaleDateString("tk")}
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setEditingTags(item)}
                          title="Oýun we oýunçy belle"
                          className="size-7"
                        >
                          <Tag className="size-3.5 text-primary" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setConfirmDelete(item)}
                          title="Poz"
                          className="size-7"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Lightbox / Video Player Modal */}
      <Dialog open={activeIndex !== null} onOpenChange={(o) => !o && setActiveIndex(null)}>
        {activeItem && (
          <DialogContent className="max-w-4xl">
            <DialogHeader>
              <DialogTitle className="pr-8">{activeItem.title || activeItem.original_name}</DialogTitle>
            </DialogHeader>
            <div className="relative rounded-xl overflow-hidden bg-black/95 aspect-video grid place-items-center">
              {activeItem.media_type === "image" ? (
                <img
                  src={activeItem.url}
                  alt={activeItem.title || activeItem.original_name}
                  className="max-h-[65vh] w-auto object-contain"
                />
              ) : (
                <video
                  key={activeItem.id}
                  src={activeItem.url}
                  controls
                  autoPlay
                  className="w-full max-h-[65vh]"
                />
              )}
            </div>
            {activeItem.description && (
              <p className="text-sm text-muted-foreground">{activeItem.description}</p>
            )}
            {(activeItem.match_label || (activeItem.tagged_players?.length ?? 0) > 0) && (
              <div className="rounded-xl bg-muted/40 p-3 space-y-1.5 text-xs">
                {activeItem.match_label && (
                  <div className="font-medium text-foreground flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 text-primary" />
                    Oýun: {activeItem.match_label}
                    {activeItem.match_date ? ` (${activeItem.match_date})` : ""}
                  </div>
                )}
                {(activeItem.tagged_players?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Tag className="size-3 text-primary" /> Bellenen oýunçylar:
                    </span>
                    {activeItem.tagged_players!.map((tp, i) =>
                      tp.id ? (
                        <Link
                          key={`${tp.id}-${i}`}
                          to={`/players/${tp.id}`}
                          onClick={() => setActiveIndex(null)}
                          className="font-medium text-primary hover:underline"
                        >
                          {tp.name}
                          {tp.team_name ? ` (${tp.team_name})` : ""}
                          {i < activeItem.tagged_players!.length - 1 ? "," : ""}
                        </Link>
                      ) : (
                        <span key={`${tp.name}-${i}`} className="font-medium text-foreground">
                          {tp.name}
                          {i < activeItem.tagged_players!.length - 1 ? "," : ""}
                        </span>
                      ),
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-4 pt-2 border-t text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                {activeItem.sport && <span>{SPORT_LABELS[activeItem.sport] ?? activeItem.sport}</span>}
                {activeItem.sport && <span aria-hidden="true">·</span>}
                <span>{activeItem.uploader_name || "Ulanyjy"}</span>
                <span aria-hidden="true">·</span>
                <span>{new Date(activeItem.created_at).toLocaleDateString("tk")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
                >
                  <ChevronLeft className="size-4" /> Öňki
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeIndex === filtered.length - 1}
                  onClick={() =>
                    setActiveIndex((i) => (i !== null && i < filtered.length - 1 ? i + 1 : i))
                  }
                >
                  Indiki <ChevronRight className="size-4" />
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={activeItem.url} download={activeItem.original_name}>
                    <Download className="size-4" /> Ýükle
                  </a>
                </Button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Edit Match & Player Tags Dialog */}
      <Dialog open={!!editingTags} onOpenChange={(o) => !o && setEditingTags(null)}>
        {editingTags && (
          <EditMediaTagsDialog
            item={editingTags}
            matches={matchOptions}
            players={playerOptions}
            onSaved={() => {
              setEditingTags(null);
              void load();
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Media faýlyny pozmalymy?"
        description={
          confirmDelete
            ? `"${confirmDelete.title || confirmDelete.original_name}" galereýadan pozular.`
            : undefined
        }
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function PlayerTagPicker({
  matches,
  players,
  selectedMatchId,
  selectedTags,
  onChangeTags,
}: {
  matches: MatchOption[];
  players: PlayerOption[];
  selectedMatchId: string;
  selectedTags: TaggedPlayer[];
  onChangeTags: (tags: TaggedPlayer[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [customName, setCustomName] = useState("");

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId),
    [matches, selectedMatchId],
  );

  const visiblePlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchTeams = activeMatch
      ? new Set([activeMatch.team1_id, activeMatch.team2_id].filter(Boolean))
      : null;

    return players
      .filter((p) => {
        if (q && !p.full_name.toLowerCase().includes(q) && !p.team_name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aIn = matchTeams?.has(a.team_id) ? 1 : 0;
        const bIn = matchTeams?.has(b.team_id) ? 1 : 0;
        return bIn - aIn;
      })
      .slice(0, 30);
  }, [players, query, activeMatch]);

  const isTagged = (p: PlayerOption) =>
    selectedTags.some((t) => (t.id && t.id === p.id) || t.name === p.full_name);

  function togglePlayer(p: PlayerOption) {
    if (isTagged(p)) {
      onChangeTags(selectedTags.filter((t) => !(t.id === p.id || t.name === p.full_name)));
    } else {
      onChangeTags([
        ...selectedTags,
        { id: p.id, name: p.full_name, team_name: p.team_name },
      ]);
    }
  }

  function addCustom() {
    const trimmed = customName.trim();
    if (!trimmed) return;
    if (!selectedTags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      onChangeTags([...selectedTags, { name: trimmed }]);
    }
    setCustomName("");
  }

  return (
    <div className="space-y-2">
      <Label>Oýunçylary belle (Tag)</Label>
      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-muted/40 border text-xs">
          {selectedTags.map((t, idx) => (
            <span
              key={`${t.id ?? t.name}-${idx}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
            >
              {t.name}
              {t.team_name ? ` (${t.team_name})` : ""}
              <button
                type="button"
                onClick={() => onChangeTags(selectedTags.filter((_, i) => i !== idx))}
                className="hover:text-destructive"
                aria-label="Aýyr"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Oýunçy ýa-da komanda gözle..."
          className="h-8 text-xs"
        />
        <div className="flex gap-1">
          <Input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Ýa-da täze at..."
            className="h-8 text-xs w-32"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
          />
          <Button type="button" size="sm" variant="outline" className="h-8 px-2" onClick={addCustom}>
            <Plus className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="max-h-36 overflow-y-auto rounded-lg border divide-y divide-border/50">
        {visiblePlayers.length === 0 ? (
          <div className="p-3 text-xs text-muted-foreground text-center">Oýunçy tapylmady</div>
        ) : (
          visiblePlayers.map((p) => {
            const checked = isTagged(p);
            return (
              <label
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-muted/40 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Checkbox checked={checked} onCheckedChange={() => togglePlayer(p)} />
                  <span className="font-medium truncate">{p.full_name}</span>
                </span>
                <span className="text-muted-foreground shrink-0">
                  {p.team_name}
                  {p.sport ? ` · ${SPORT_LABELS[p.sport] ?? p.sport}` : ""}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

function UploadGalleryDialog({
  matches,
  players,
  onUploaded,
}: {
  matches: MatchOption[];
  players: PlayerOption[];
  onUploaded: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [sport, setSport] = useState("none");
  const [matchId, setMatchId] = useState("none");
  const [taggedPlayers, setTaggedPlayers] = useState<TaggedPlayer[]>([]);
  const [description, setDescription] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (files.length === 0) return toast.error("Iň azyndan bir surat ýa-da wideo saýlaň");
    setBusy(true);
    let ok = 0;
    try {
      for (const file of files) {
        await uploadMedia(file, {
          purpose: "gallery",
          title: files.length === 1 && title.trim() ? title.trim() : undefined,
          description: description.trim() || undefined,
          sport: sport === "none" ? undefined : sport,
          match_id: matchId === "none" ? undefined : matchId,
          tagged_players: taggedPlayers,
        });
        ok++;
      }
      toast.success(`${ok} sany media faýly galereýa goşuldy`);
      onUploaded();
    } catch (err: any) {
      toast.error(err?.message ?? "Ýükleme başartmady");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Galereýa surat ýa-da wideo goş</DialogTitle>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (e.dataTransfer.files?.length) setFiles(Array.from(e.dataTransfer.files));
          }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
            drag ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
          }`}
        >
          <Upload className="size-7 mx-auto text-muted-foreground mb-2" />
          <p className="text-sm font-medium">
            {files.length > 0
              ? `${files.length} faýl saýlandy: ${files.map((f) => f.name).join(", ")}`
              : "Surat ýa-da wideony şu ýere süýräň ýa-da basyp saýlaň"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            PNG, JPG, WEBP, GIF, MP4, WEBM, MOV (iň köp 250 MB)
          </p>
          <input
            ref={inputRef}
            hidden
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            onChange={(e) => e.target.files && setFiles(Array.from(e.target.files))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Sözbaşy</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Woleýbol final duşuşygy"
              maxLength={160}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Sport görnüşi</Label>
            <Select value={sport} onValueChange={setSport}>
              <SelectTrigger>
                <SelectValue placeholder="Saýlaň" />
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
        </div>

        <div className="space-y-1.5">
          <Label>Ýaryş duşuşygyna birikdir (Oýun)</Label>
          <Select
            value={matchId}
            onValueChange={(v) => {
              setMatchId(v);
              const found = matches.find((m) => m.id === v);
              if (found && sport === "none") setSport(found.sport);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Oýun saýlaň (islege görä)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Oýun saýlanmadyk</SelectItem>
              {matches.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <PlayerTagPicker
          matches={matches}
          players={players}
          selectedMatchId={matchId}
          selectedTags={taggedPlayers}
          onChangeTags={setTaggedPlayers}
        />

        <div className="space-y-1.5">
          <Label>Düşündiriş (islege görä)</Label>
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ýaryşdan gysgaça bellik..."
            maxLength={500}
          />
        </div>

        <DialogFooter>
          <Button type="submit" disabled={busy || files.length === 0}>
            {busy ? "Ýüklenýär..." : "Galereýa goş"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function EditMediaTagsDialog({
  item,
  matches,
  players,
  onSaved,
}: {
  item: MediaItem;
  matches: MatchOption[];
  players: PlayerOption[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(item.title || item.original_name);
  const [sport, setSport] = useState(item.sport ?? "none");
  const [matchId, setMatchId] = useState(item.match_id ?? "none");
  const [taggedPlayers, setTaggedPlayers] = useState<TaggedPlayer[]>(item.tagged_players ?? []);
  const [description, setDescription] = useState(item.description ?? "");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await apiFetch(`/api/media/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim() || item.original_name,
        description: description.trim() || null,
        sport: sport === "none" ? null : sport,
        match_id: matchId === "none" ? null : matchId,
        tagged_players: taggedPlayers,
      }),
    });
    const body = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) return toast.error(body?.error?.message ?? "Saklanyp bilmedi");
    toast.success("Media bellikleri täzelendi");
    onSaved();
  }

  return (
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Oýun we oýunçylary belle</DialogTitle>
      </DialogHeader>
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Sözbaşy</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Sport</Label>
            <Select value={sport} onValueChange={setSport}>
              <SelectTrigger>
                <SelectValue />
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
          <div className="space-y-1.5">
            <Label>Duşuşyk</Label>
            <Select value={matchId} onValueChange={setMatchId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Oýun saýlanmadyk</SelectItem>
                {matches.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <PlayerTagPicker
          matches={matches}
          players={players}
          selectedMatchId={matchId}
          selectedTags={taggedPlayers}
          onChangeTags={setTaggedPlayers}
        />

        <div className="space-y-1.5">
          <Label>Düşündiriş</Label>
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
        </div>

        <DialogFooter>
          <Button type="submit" disabled={saving}>
            {saving ? "Saklanýar..." : "Sakla"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
