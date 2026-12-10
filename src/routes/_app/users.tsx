import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { adminCreateUser, adminDeleteUser, adminUpdateUser } from "@/lib/admin-users";
import { useAuth, type AppRole } from "@/lib/auth-context";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { isValidUsername, normalizeUsername } from "@/lib/username";

type ProfileRow = {
  id: string;
  full_name: string;
  username: string;
  faculty?: string | null;
  created_at: string;
};

type AssignableRole = "admin" | "coach" | "player";

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  coach: "Mugallym (Trener)",
  player: "Oýunçy",
  guest: "Myhman",
};

function UsersPage() {
  const { role, user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [roles, setRoles] = useState<Record<string, AssignableRole>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | AssignableRole>("all");
  const [sortBy, setSortBy] = useState<"newest" | "name_asc" | "name_desc" | "username_asc">("newest");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const [open, setOpen] = useState(false);
  const [fUsername, setFUsername] = useState("");
  const [fName, setFName] = useState("");
  const [fFaculty, setFFaculty] = useState("");
  const [fPassword, setFPassword] = useState("");
  const [fRole, setFRole] = useState<AssignableRole>("player");
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState<ProfileRow | null>(null);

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
    const map: Record<string, AssignableRole> = {};
    (rs ?? []).forEach((r: any) => {
      const cur = map[r.user_id];
      const rank = (x: AssignableRole) => (x === "admin" ? 3 : x === "coach" ? 2 : 1);
      if (!cur || rank(r.role) > rank(cur)) map[r.user_id] = r.role;
    });
    setRoles(map);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function changeRole(userId: string, newRole: AssignableRole) {
    const { error: delErr } = await db.from("user_roles").delete().eq("user_id", userId);
    if (delErr) return toast.error(delErr.message);
    const { error } = await db.from("user_roles").insert({ user_id: userId, role: newRole });
    if (error) return toast.error(error.message);
    toast.success("Rol üýtgedildi");
    load();
  }

  async function executeDelete() {
    const ids = confirmDelete;
    setConfirmDelete(null);
    if (!ids || ids.length === 0) return;
    let deleted = 0;
    for (const id of ids) {
      if (id === currentUser?.id) continue;
      try {
        await adminDeleteUser(id);
        deleted++;
      } catch (err: any) {
        toast.error(err?.message ?? "Pozup bolmady");
      }
    }
    if (deleted > 0) {
      toast.success(`${deleted} ulanyjy pozuldy`);
      setSelectedIds([]);
      load();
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
        faculty: fFaculty.trim() || null,
        password: fPassword,
        role: fRole,
      });
      toast.success("Ulanyjy döredildi");
      setOpen(false);
      setFUsername("");
      setFName("");
      setFFaculty("");
      setFPassword("");
      setFRole("player");
      load();
    } catch (err: any) {
      toast.error("Ulanyjy döredilmedi", { description: err?.message ?? String(err) });
    } finally {
      setCreating(false);
    }
  }

  const visibleProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = profiles.filter((p) => {
      const r = roles[p.id] ?? "player";
      if (roleFilter !== "all" && r !== roleFilter) return false;
      if (q) {
        const match =
          p.username.toLowerCase().includes(q) ||
          (p.full_name ?? "").toLowerCase().includes(q) ||
          (p.faculty ?? "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
    if (sortBy === "newest") return list;
    return [...list].sort((a, b) => {
      if (sortBy === "name_asc") return (a.full_name || a.username).localeCompare(b.full_name || b.username, "tk", { sensitivity: "base" });
      if (sortBy === "name_desc") return (b.full_name || b.username).localeCompare(a.full_name || a.username, "tk", { sensitivity: "base" });
      if (sortBy === "username_asc") return a.username.localeCompare(b.username, "tk", { sensitivity: "base" });
      return 0;
    });
  }, [profiles, roles, search, roleFilter, sortBy]);

  if (role !== "admin") return null;

  const selectable = visibleProfiles.filter((p) => p.id !== currentUser?.id);
  const allSelected = selectable.length > 0 && selectable.every((p) => selectedIds.includes(p.id));

  return (
    <div className="p-6 lg:p-10 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight">Ulanyjylar</h1>
          <p className="text-muted-foreground mt-1.5">
            Hasaplar diňe administrator tarapyndan döredilýär, redaktirlenýär we dolandyrylýar.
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
                <Label htmlFor="cu-faculty">Fakultet / Bölüm (islege görä)</Label>
                <Input
                  id="cu-faculty"
                  value={fFaculty}
                  onChange={(e) => setFFaculty(e.target.value)}
                  placeholder="Sanly tehnologiýalar fakulteti"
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
                <Select value={fRole} onValueChange={(v) => setFRole(v as AssignableRole)}>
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

      {/* Filters & A-Z sorting */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52 max-w-xs">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ulanyjy ýa-da fakultet gözle..."
            className="pl-9 h-9"
          />
        </div>
        <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as any)}>
          <SelectTrigger className="w-44 h-9 text-xs">
            <SelectValue placeholder="Rol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli rollar</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="coach">Mugallym (Trener)</SelectItem>
            <SelectItem value="player">Oýunçy</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
          <SelectTrigger className="w-48 h-9 text-xs">
            <SelectValue placeholder="Tertiple" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Täzeler öňde</SelectItem>
            <SelectItem value="name_asc">A–Z (Ady we familiýasy)</SelectItem>
            <SelectItem value="name_desc">Z–A (Ady we familiýasy)</SelectItem>
            <SelectItem value="username_asc">A–Z (@ulanyjy)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-2.5 text-sm">
          <span>
            Saýlanan: <strong>{selectedIds.length}</strong> ulanyjy
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="destructive"
              className="gap-1.5"
              onClick={() => setConfirmDelete(selectedIds)}
            >
              <Trash2 className="size-3.5" /> Saýlananlary poz
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Arassala
            </Button>
          </div>
        </div>
      )}

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-10 text-muted-foreground">Ýüklenýär...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(chk) =>
                      setSelectedIds(chk ? selectable.map((p) => p.id) : [])
                    }
                    aria-label="Ählisini saýla"
                  />
                </TableHead>
                <TableHead>Ulanyjy ady</TableHead>
                <TableHead>Ady we familiýasy</TableHead>
                <TableHead>Fakultet</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Hasaba alnan</TableHead>
                <TableHead className="w-52">Roluny üýtget</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleProfiles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    Ulanyjy tapylmady
                  </TableCell>
                </TableRow>
              ) : (
                visibleProfiles.map((p) => {
                const r = roles[p.id] ?? "player";
                const isSelf = currentUser?.id === p.id;
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Checkbox
                        disabled={isSelf}
                        checked={selectedIds.includes(p.id)}
                        onCheckedChange={(chk) =>
                          setSelectedIds((prev) =>
                            chk ? [...prev, p.id] : prev.filter((x) => x !== p.id),
                          )
                        }
                        aria-label={`${p.username} saýla`}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-sm">@{p.username}</TableCell>
                    <TableCell className="font-medium">
                      <Link to={`/users/${p.id}`} className="hover:underline">
                        {p.full_name || "—"}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{p.faculty || "—"}</TableCell>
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
                    <TableCell className="text-muted-foreground text-xs">
                      {new Date(p.created_at).toLocaleDateString("tk")}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={r}
                        disabled={isSelf}
                        onValueChange={(v) => changeRole(p.id, v as AssignableRole)}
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
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Üýtget"
                          onClick={() => setEditing(p)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isSelf}
                          onClick={() => setConfirmDelete([p.id])}
                          title="Poz"
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              }))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <EditUserDialog
            profile={editing}
            currentRole={roles[editing.id] ?? "player"}
            isSelf={editing.id === currentUser?.id}
            onSaved={() => {
              setEditing(null);
              load();
            }}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Ulanyjylary pozmalymy?"
        description="Saýlanan ulanyjy hasaplary doly pozular."
        confirmLabel="Poz"
        destructive
        onConfirm={() => void executeDelete()}
      />
    </div>
  );
}

function EditUserDialog({
  profile,
  currentRole,
  isSelf,
  onSaved,
}: {
  profile: ProfileRow;
  currentRole: AssignableRole;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [faculty, setFaculty] = useState(profile.faculty ?? "");
  const [roleVal, setRoleVal] = useState<AssignableRole>(currentRole);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return toast.error("Ady hökmany");
    if (password && password.length < 6) return toast.error("Parol iň azyndan 6 simwol bolmaly");
    setSaving(true);
    try {
      await adminUpdateUser(profile.id, {
        full_name: fullName.trim(),
        faculty: faculty.trim() || null,
        role: isSelf ? undefined : roleVal,
        password: password.trim() || undefined,
      });
      toast.success("Ulanyjy täzelendi");
      onSaved();
    } catch (err: any) {
      toast.error(err?.message ?? "Täzelenip bilmedi");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Ulanyjyny üýtget — @{profile.username}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Ady we familiýasy *</Label>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label>Fakultet / Bölüm</Label>
          <Input value={faculty} onChange={(e) => setFaculty(e.target.value)} />
        </div>
        {!isSelf && (
          <div className="space-y-1.5">
            <Label>Rol</Label>
            <Select value={roleVal} onValueChange={(v) => setRoleVal(v as AssignableRole)}>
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
        )}
        <div className="space-y-1.5">
          <Label>Täze parol (üýtgetmek isleseňiz)</Label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Boş goýsaňyz öňki parol galar"
            minLength={6}
          />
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

export default UsersPage;
