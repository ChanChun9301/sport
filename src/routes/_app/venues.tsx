import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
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
import { Plus, Pencil, Trash2, MapPin } from "lucide-react";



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

function VenuesPage() {
  const { role } = useAuth();
  const [rows, setRows] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Venue | null>(null);
  const [open, setOpen] = useState(false);

  const canManage = role === "admin";

  async function load() {
    setLoading(true);
    const { data, error } = await (db as any)
      .from("venues")
      .select("*")
      .order("name");
    if (error) toast.error(error.message);
    setRows((data ?? []) as Venue[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    if (!confirm("Pozulsynmy?")) return;
    const { error } = await (db as any).from("venues").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Pozuldy");
    load();
  }

  return (
    <div className="p-10 space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Meýdançalar</h1>
          <p className="text-muted-foreground mt-2">
            Sport zallary, meýdançalar we stollar.
          </p>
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

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-10 text-muted-foreground">Ýüklenýär...</div>
        ) : rows.length === 0 ? (
          <div className="p-16 text-center">
            <MapPin className="size-10 mx-auto text-muted-foreground/60" />
            <p className="mt-4 font-semibold">Meýdança ýok</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ady</TableHead>
                <TableHead>Görnüşi</TableHead>
                <TableHead>Ýerleşýän ýeri</TableHead>
                <TableHead>Sygym</TableHead>
                <TableHead>Ýagdaý</TableHead>
                {canManage && <TableHead className="w-28"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{KIND_LABELS[v.kind] ?? v.kind}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {v.location ?? "-"}
                  </TableCell>
                  <TableCell>{v.capacity ?? "-"}</TableCell>
                  <TableCell>
                    {v.active ? (
                      <Badge>Işjeň</Badge>
                    ) : (
                      <Badge variant="outline">Ýapyk</Badge>
                    )}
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
                        onClick={() => remove(v.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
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
