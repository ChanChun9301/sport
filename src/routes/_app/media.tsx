import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ImagePlus, Upload, Trash2, Film } from "lucide-react";
import { uploadMedia } from "@/lib/media-upload";

type Asset = { id: string; original_name: string; media_type: "image" | "video"; mime_type: string; size_bytes: number; url: string; created_at: string };
export default function MediaPage() {
  const [items, setItems] = useState<Asset[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    const r = await fetch("/api/media", { credentials: "same-origin" });
    const b = await r.json();
    if (!r.ok) throw new Error(b?.error?.message || "Media ýükläp bolmady");
    setItems(b.data || []);
  }, []);
  useEffect(() => { load().catch(e => toast.error(e.message)); }, [load]);
  async function add(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    setBusy(true);
    try {
      for (const file of list) {
        if (!/^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm|quicktime))$/.test(file.type)) throw new Error(`${file.name}: goldanylmaýan format`);
        await uploadMedia(file);
      }
      toast.success(`${list.length} faýl ýüklendi`);
      await load();
    } catch (e: any) { toast.error(e.message || "Ýükleme şowsuz"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function remove(item: Asset) {
    if (!confirm(`"${item.original_name}" faýly pozulsynmy?`)) return;
    const r = await fetch(`/api/media/${item.id}`, { method: "DELETE", credentials: "same-origin" });
    if (!r.ok) return toast.error("Faýly pozup bolmady");
    setItems(v => v.filter(x => x.id !== item.id)); toast.success("Faýl pozuldy");
  }
  const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;
  return <div className="p-6 md:p-10 space-y-8">
    <div><h1 className="text-3xl md:text-4xl font-bold">Media kitaphanasy</h1><p className="mt-2 text-muted-foreground">Suratlary we wideolary ýükläň, gözden geçiriň we dolandyryň.</p></div>
    <Card>
      <CardContent className="p-6">
        <div onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files); }}
          className={`rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${drag ? "border-primary bg-primary/5" : "border-border"}`}>
          <ImagePlus className="mx-auto size-10 text-muted-foreground" />
          <h2 className="mt-3 font-semibold">Faýllary şu ýere süýräp taşlaň</h2>
          <p className="text-sm text-muted-foreground mt-1">PNG, JPG, WEBP, GIF, MP4, WEBM (iň köp 250 MB)</p>
          <Button className="mt-4 gap-2" disabled={busy} onClick={() => input.current?.click()}><Upload className="size-4" />{busy ? "Ýüklenýär..." : "Faýl saýla"}</Button>
          <input ref={input} hidden type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime" onChange={e => e.target.files && void add(e.target.files)} />
        </div>
      </CardContent>
    </Card>
    <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Ýüklenen faýllar</h2><span className="text-sm text-muted-foreground">{items.length} faýl</span></div>
    {!items.length ? <Card><CardContent className="p-12 text-center text-muted-foreground">Entäk media faýly ýok.</CardContent></Card> :
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">{items.map(item => <Card key={item.id} className="overflow-hidden">
        <div className="aspect-video bg-muted grid place-items-center overflow-hidden">{item.media_type === "image" ? <img src={item.url} alt={item.original_name} className="w-full h-full object-contain" /> : <video src={item.url} controls className="w-full h-full object-contain" />}</div>
        <CardHeader className="py-3"><CardTitle className="text-sm flex items-center gap-2 min-w-0"><span className="truncate flex-1">{item.original_name}</span>{item.media_type === "video" && <Film className="size-4 shrink-0" />}</CardTitle></CardHeader>
        <CardContent className="pt-0 flex justify-between items-center"><span className="text-xs text-muted-foreground">{mb(item.size_bytes)}</span><Button variant="ghost" size="icon" onClick={() => void remove(item)}><Trash2 className="size-4 text-destructive" /></Button></CardContent>
      </Card>)}</div>}
  </div>;
}
