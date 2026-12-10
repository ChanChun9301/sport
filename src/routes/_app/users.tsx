import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { adminCreateUser, adminDeleteUser } from "@/lib/admin-users";
import { useAuth, type AppRole } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { isValidUsername, normalizeUsername } from "@/lib/username";



type ProfileRow = {
  id: string;
  full_name: string;
  username: string;
  created_at: string;
};

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  coach: "Mugallym (Trener)",
  player: "Oýunçy",
};

function UsersPage() {
  const { role, user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [roles, setRoles] = useState<Record<string, AppRole>>({});
  const [loading, setLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [fUsername, setFUsername] = useState("");
  const [fName, setFName] = useState("");
  const [fPassword, setFPassword] = useState("");
  const [fRole, setFRole] = useState<AppRole>("player");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (role && role !== "admin") navigate("/dashboard", { replace: true });
  }, [role, navigate]);

  async function load() {
    setLoading(true);
    const [{ data: profs }, { data: rs }] = await Promise.all([
      db.from("profiles").select("*").order("created_at", { ascending: false }),
      db.from("user_roles").select("user_id, role"),
    ]);
    setProfiles((profs ?? []) as ProfileRow[]);
    const map: Record<string, AppRole> = {};
    (rs ?? []).forEach((r: any) => {
      const cur = map[r.user_id];
      const rank = (x: AppRole) => (x === "admin" ? 3 : x === "coach" ? 2 : 1);
      if (!cur || rank(r.role) > rank(cur)) map[r.user_id] = r.role;
    });
    setRoles(map);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function changeRole(userId: string, newRole: AppRole) {
    const { error: delErr } = await db
      .from("user_roles")
      .delete()
      .eq("user_id", userId);
    if (delErr) return toast.error(delErr.message);
    const { error } = await db
      .from("user_roles")
      .insert({ user_id: userId, role: newRole });
    if (error) return toast.error(error.message);
    toast.success("Rol üýtgedildi");
    load();
  }

  async function handleDelete(p: ProfileRow) {
    if (currentUser?.id === p.id) {
      return toast.error("Öz hasabyňyzy pozup bilmersiňiz.");
    }
    if (!confirm(`"@${p.username}" ulanyjyny doly pozmaly?`)) return;
    try {
      await adminDeleteUser(p.id);
      toast.success("Ulanyjy pozuldy");
      load();
    } catch (err: any) {
      toast.error("Pozup bolmady", { description: err?.message ?? String(err) });
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const u = normalizeUsername(fUsername);
    if (!isValidUsername(u)) {
      return toast.error("Ulanyjy ady nädogry", {
        description: "3-32 simwol, latyn harplary, sanlar, _ . -",
      });
    }
    if (!fName.trim()) return toast.error("Ady we familiýasyny giriziň");
    if (fPassword.length < 6) return toast.error("Parol iň azyndan 6 simwol");

    setCreating(true);
    try {
      await adminCreateUser({
        username: u,
        full_name: fName.trim(),
        password: fPassword,
        role: fRole,
      });
      toast.success("Ulanyjy döredildi");
      setOpen(false);
      setFUsername("");
      setFName("");
      setFPassword("");
      setFRole("player");
      load();
    } catch (err: any) {
      toast.error("Ulanyjy döredilmedi", { description: err?.message ?? String(err) });
    } finally {
      setCreating(false);
    }
  }

  if (role !== "admin") return null;

  return (
    <div className="p-10 space-y-8">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Ulanyjylar</h1>
          <p className="text-muted-foreground mt-2">
            Hasaba alnan ulanyjylar, olaryň ulanyjy atlary we rollary.
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="size-4" /> Täze ulanyjy
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Täze ulanyjy döret</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="cu-username">Ulanyjy ady</Label>
                <Input
                  id="cu-username"
                  value={fUsername}
                  onChange={(e) => setFUsername(e.target.value)}
                  placeholder="amanow"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cu-name">Ady we familiýasy</Label>
                <Input
                  id="cu-name"
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="Aman Amanow"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cu-password">Parol</Label>
                <Input
                  id="cu-password"
                  type="password"
                  value={fPassword}
                  onChange={(e) => setFPassword(e.target.value)}
                  placeholder="Iň azyndan 6 simwol"
                  minLength={6}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Rol</Label>
                <Select value={fRole} onValueChange={(v) => setFRole(v as AppRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="coach">Mugallym (Trener)</SelectItem>
                    <SelectItem value="player">Oýunçy</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Goý bolsun
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? "Döredilýär..." : "Döret"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-10 text-muted-foreground">Ýüklenýär...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ulanyjy ady</TableHead>
                <TableHead>Ady we familiýasy</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Hasaba alnan</TableHead>
                <TableHead className="w-56">Roluny üýtget</TableHead>
                <TableHead className="w-20"></TableHead>
                <TableHead className="w-20"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profiles.map((p) => {
                const r = roles[p.id] ?? "player";
                const isSelf = currentUser?.id === p.id;
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-sm">@{p.username}</TableCell>
                    <TableCell className="font-medium">{p.full_name || "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r === "admin"
                            ? "default"
                            : r === "coach"
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {ROLE_LABEL[r]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2 text-sm">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        Aktiw
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString("tk")}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={r}
                        disabled={isSelf}
                        onValueChange={(v) => changeRole(p.id, v as AppRole)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="coach">Mugallym (Trener)</SelectItem>
                          <SelectItem value="player">Oýunçy</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Link
                        to={`/users/${p.id}`}
                        className="text-sm text-primary hover:underline"
                      >
                        Profil
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={isSelf}
                        onClick={() => handleDelete(p)}
                        title="Poz"
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}


export default UsersPage;
