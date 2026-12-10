import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import {
  SPORT_LABELS,
  INDIVIDUAL_SPORTS,
  type IndividualSport,
} from "@/lib/sports";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, User, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";



type Registration = {
  id: string;
  sport: IndividualSport;
  full_name: string;
  notes: string | null;
  created_at: string;
  registered_by: string;
};

function PlayersPage() {
  const { user, role } = useAuth();
  const [rows, setRows] = useState<Registration[]>([]);
  const [filter, setFilter] = useState<IndividualSport | "all">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const canManage = role === "admin" || role === "coach";

  async function load() {
    setLoading(true);
    const { data, error } = await db
      .from("individual_registrations")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []) as Registration[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    if (!confirm("Bu hasaba alşy pozmaly?")) return;
    const { error } = await db
      .from("individual_registrations")
      .delete()
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Pozuldy");
    load();
  }

  const filtered = (filter === "all" ? rows : rows.filter((r) => r.sport === filter))
    .filter((r) =>
      !search ||
      r.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (r.notes ?? "").toLowerCase().includes(search.toLowerCase()),
    );

  return (
    <div className="p-10 space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Oýunçylar</h1>
          <p className="text-muted-foreground mt-2">
            Şahsy sport ýaryşlary üçin oýunçylary hasaba al (Şaşka, Küşt, Stol tennis).
          </p>
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="lg" className="gap-2">
                <Plus className="size-4" /> Oýunçy hasaba al
              </Button>
            </DialogTrigger>
            <RegistrationDialog
              userId={user?.id ?? ""}
              onSaved={() => {
                setOpen(false);
                load();
              }}
            />
          </Dialog>
        )}
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
        <TabsList>
          <TabsTrigger value="all">Ählisi</TabsTrigger>
          {INDIVIDUAL_SPORTS.map((s) => (
            <TabsTrigger key={s} value={s}>
              {SPORT_LABELS[s]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="relative max-w-md">
        <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Oýunçy ady boýunça gözleg..."
          className="pl-9"
        />
      </div>

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center">
            <User className="size-10 mx-auto text-muted-foreground/60" />
            <p className="mt-4 font-semibold">Oýunçy tapylmady</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ady</TableHead>
                <TableHead>Sport</TableHead>
                <TableHead>Topary</TableHead>
                <TableHead>Sene</TableHead>
                {canManage && <TableHead className="w-16"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    <Link to={`/players/${r.id}`} className="hover:underline">
                      {r.full_name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{SPORT_LABELS[r.sport]}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.notes ?? "-"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString("tk")}
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => remove(r.id)}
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

function RegistrationDialog({
  userId,
  onSaved,
}: {
  userId: string;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState("");
  const [sport, setSport] = useState<IndividualSport>("shashka");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!fullName.trim()) return toast.error("Ady gerek");
    setSaving(true);
    const { error } = await db.from("individual_registrations").insert({
      full_name: fullName.trim(),
      sport,
      notes: notes.trim() || null,
      registered_by: userId,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Hasaba alyndy");
    setFullName("");
    setNotes("");
    onSaved();
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Oýunçyny hasaba al</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Doly ady</Label>
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={120}
          />
        </div>
        <div className="space-y-2">
          <Label>Sport</Label>
          <Select value={sport} onValueChange={(v) => setSport(v as IndividualSport)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INDIVIDUAL_SPORTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {SPORT_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Topary</Label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            rows={3}
          />
        </div>
      </div>
      <DialogFooter>
        <Button onClick={submit} disabled={saving}>
          {saving ? "Saklanýar..." : "Sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}


export default PlayersPage;
