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
import { INSTITUT_DEPARTMENTS, INSTITUT_FACULTIES } from "@/lib/sports";
import { SortableHead, sortRows, toggleSort, type SortState } from "@/components/ui/sortable-head";

type ProfileRow = {
  id: string;
  full_name: string;
  username: string;
  faculty?: string | null;
  department?: string | null;
  team_name?: string | null;
  created_at: string;
};

type AssignableRole = "admin" | "coach" | "player";
type UserSortKey = "username" | "full_name" | "faculty" | "role" | "created_at";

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
  const [teams, setTeams] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | AssignableRole>("all");
  const [tableSort, setTableSort] = useState<SortState<UserSortKey> | null>({
    key: "created_at",
    dir: "desc",
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const [open, setOpen] = useState(false);
  const [fUsername, setFUsername] = useState("");
  const [fName, setFName] = useState("");
  const [fFacultySelect, setFFacultySelect] = useState("_none");
  const [fFacultyCustom, setFFacultyCustom] = useState("");
  const [fTeamSelect, setFTeamSelect] = useState("_none");
  const [fTeamCustom, setFTeamCustom] = useState("");
  const [fDepartmentSelect, setFDepartmentSelect] = useState("_none");
  const [fDepartmentCustom, setFDepartmentCustom] = useState("");
  const [fPassword, setFPassword] = useState("");
  const [fRole, setFRole] = useState<AssignableRole>("player");
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState<ProfileRow | null>(null);

  useEffect(() => {
    if (role && role !== "admin") navigate("/dashboard", { replace: true });
  }, [role, navigate]);

  async function load() {
    setLoading(true);
    const [{ data: profs }, { data: rs }, { data: ts }] = await Promise.all([
      db.from("profiles").select("*").order("created_at", { ascending: false }),
      db.from("user_roles").select("user_id, role"),
      db.from("teams").select("id,name").order("name", { ascending: true }),
    ]);
    setProfiles((profs ?? []) as ProfileRow[]);
    setTeams((ts ?? []) as Array<{ id: string; name: string }>);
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

    const facultyVal =
      fFacultySelect === "_none"
        ? ""
        : fFacultySelect === "_custom"
          ? fFacultyCustom.trim()
          : fFacultySelect;
    const teamVal =
      fTeamSelect === "_none"
        ? ""
        : fTeamSelect === "_custom"
          ? fTeamCustom.trim()
          : fTeamSelect;
    const deptVal =
      fDepartmentSelect === "_none"
        ? ""
        : fDepartmentSelect === "_custom"
          ? fDepartmentCustom.trim()
          : fDepartmentSelect;

    setCreating(true);
    try {
      await adminCreateUser({
        username: u,
        full_name: fName.trim(),
        faculty: facultyVal || null,
        team_name: teamVal || null,
        department: deptVal || null,
        password: fPassword,
        role: fRole,
      });
      toast.success("Ulanyjy döredildi");
      setOpen(false);
      setFUsername("");
      setFName("");
      setFFacultySelect("_none");
      setFFacultyCustom("");
      setFTeamSelect("_none");
      setFTeamCustom("");
      setFDepartmentSelect("_none");
      setFDepartmentCustom("");
      setFPassword("");
      setFRole("player");
      load();
    } catch (err: any) {
      toast.error("Ulanyjy döredilmedi", { description: err?.message ?? String(err) });
    } finally {
      setCreating(false);
    }
  }

  const quickSortVal =
    tableSort?.key === "created_at" && tableSort.dir === "desc"
      ? "newest"
      : tableSort?.key === "full_name" && tableSort.dir === "asc"
        ? "name_asc"
        : tableSort?.key === "full_name" && tableSort.dir === "desc"
          ? "name_desc"
          : tableSort?.key === "username" && tableSort.dir === "asc"
            ? "username_asc"
            : "custom";

  const visibleProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = profiles.filter((p) => {
      const r = roles[p.id] ?? "player";
      if (roleFilter !== "all" && r !== roleFilter) return false;
      if (q) {
        const match =
          p.username.toLowerCase().includes(q) ||
          (p.full_name ?? "").toLowerCase().includes(q) ||
          (p.faculty ?? "").toLowerCase().includes(q) ||
          (p.team_name ?? "").toLowerCase().includes(q) ||
          (p.department ?? "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
    return sortRows(list, tableSort, (p, key) => {
      switch (key) {
        case "username":
          return p.username;
        case "full_name":
          return p.full_name || p.username;
        case "faculty":
          return [p.faculty, p.team_name, p.department].filter(Boolean).join(" ");
        case "role":
          return ROLE_LABEL[roles[p.id] ?? "player"];
        case "created_at":
          return p.created_at;
      }
    });
  }, [profiles, roles, search, roleFilter, tableSort]);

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
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Täze ulanyjy döret</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cu-username">Ulanyjy ady</Label>
                  <Input
                    id="cu-username"
                    value={fUsername}
                    onChange={(e) => setFUsername(e.target.value)}
                    placeholder="amanow"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cu-name">Ady we familiýasy</Label>
                  <Input
                    id="cu-name"
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    placeholder="Aman Amanow"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Fakultet</Label>
                  <Select value={fFacultySelect} onValueChange={setFFacultySelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_none">Saýlanmadyk</SelectItem>
                      {INSTITUT_FACULTIES.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                      <SelectItem value="_custom">Başga (özüm ýazjak)</SelectItem>
                    </SelectContent>
                  </Select>
                  {fFacultySelect === "_custom" && (
                    <Input
                      value={fFacultyCustom}
                      onChange={(e) => setFFacultyCustom(e.target.value)}
                      placeholder="Fakultetiň ady"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Topar / Komanda</Label>
                  <Select value={fTeamSelect} onValueChange={setFTeamSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_none">Saýlanmadyk</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.name}>
                          {t.name}
                        </SelectItem>
                      ))}
                      <SelectItem value="_custom">Başga topar</SelectItem>
                    </SelectContent>
                  </Select>
                  {fTeamSelect === "_custom" && (
                    <Input
                      value={fTeamCustom}
                      onChange={(e) => setFTeamCustom(e.target.value)}
                      placeholder="Toparyň ady"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Bölüm</Label>
                <Select value={fDepartmentSelect} onValueChange={setFDepartmentSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Saýlaň" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">Saýlanmadyk</SelectItem>
                    {INSTITUT_DEPARTMENTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                    <SelectItem value="_custom">Başga bölüm</SelectItem>
                  </SelectContent>
                </Select>
                {fDepartmentSelect === "_custom" && (
                  <Input
                    value={fDepartmentCustom}
                    onChange={(e) => setFDepartmentCustom(e.target.value)}
                    placeholder="Bölümiň ady"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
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
            placeholder="Ulanyjy, fakultet ýa-da topar gözle..."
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
        <Select
          value={quickSortVal}
          onValueChange={(v) => {
            if (v === "newest") setTableSort({ key: "created_at", dir: "desc" });
            else if (v === "name_asc") setTableSort({ key: "full_name", dir: "asc" });
            else if (v === "name_desc") setTableSort({ key: "full_name", dir: "desc" });
            else if (v === "username_asc") setTableSort({ key: "username", dir: "asc" });
          }}
        >
          <SelectTrigger className="w-48 h-9 text-xs">
            <SelectValue placeholder="Tertiple" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Täzeler öňde</SelectItem>
            <SelectItem value="name_asc">A–Z (Ady we familiýasy)</SelectItem>
            <SelectItem value="name_desc">Z–A (Ady we familiýasy)</SelectItem>
            <SelectItem value="username_asc">A–Z (@ulanyjy)</SelectItem>
            {quickSortVal === "custom" && <SelectItem value="custom">Sütün tertibi</SelectItem>}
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
                <SortableHead
                  label="Ulanyjy ady"
                  sortKey="username"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Ady we familiýasy"
                  sortKey="full_name"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Fakultet / Topar / Bölüm"
                  sortKey="faculty"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Rol"
                  sortKey="role"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k))}
                />
                <SortableHead
                  label="Hasaba alnan"
                  sortKey="created_at"
                  sort={tableSort}
                  onSort={(k) => setTableSort((p) => toggleSort(p, k, "desc"))}
                />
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
                  const metaLine = [p.faculty, p.team_name, p.department].filter(Boolean).join(" · ");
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
                      <TableCell className="text-xs text-muted-foreground max-w-64">
                        {metaLine || "—"}
                      </TableCell>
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
                })
              )}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <EditUserDialog
            profile={editing}
            teams={teams}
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
  teams,
  currentRole,
  isSelf,
  onSaved,
}: {
  profile: ProfileRow;
  teams: Array<{ id: string; name: string }>;
  currentRole: AssignableRole;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const facInit = (profile.faculty ?? "").trim();
  const depInit = (profile.department ?? "").trim();
  const teamInit = (profile.team_name ?? "").trim();

  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [facultySelect, setFacultySelect] = useState(
    !facInit ? "_none" : (INSTITUT_FACULTIES as readonly string[]).includes(facInit) ? facInit : "_custom",
  );
  const [facultyCustom, setFacultyCustom] = useState(
    facInit && !(INSTITUT_FACULTIES as readonly string[]).includes(facInit) ? facInit : "",
  );
  const [teamSelect, setTeamSelect] = useState(
    !teamInit ? "_none" : teams.some((t) => t.name === teamInit) ? teamInit : "_custom",
  );
  const [teamCustom, setTeamCustom] = useState(
    teamInit && !teams.some((t) => t.name === teamInit) ? teamInit : "",
  );
  const [departmentSelect, setDepartmentSelect] = useState(
    !depInit ? "_none" : (INSTITUT_DEPARTMENTS as readonly string[]).includes(depInit) ? depInit : "_custom",
  );
  const [departmentCustom, setDepartmentCustom] = useState(
    depInit && !(INSTITUT_DEPARTMENTS as readonly string[]).includes(depInit) ? depInit : "",
  );
  const [roleVal, setRoleVal] = useState<AssignableRole>(currentRole);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return toast.error("Ady hökmany");
    if (password && password.length < 6) return toast.error("Parol iň azyndan 6 simwol bolmaly");

    const facultyVal =
      facultySelect === "_none"
        ? ""
        : facultySelect === "_custom"
          ? facultyCustom.trim()
          : facultySelect;
    const teamVal =
      teamSelect === "_none"
        ? ""
        : teamSelect === "_custom"
          ? teamCustom.trim()
          : teamSelect;
    const deptVal =
      departmentSelect === "_none"
        ? ""
        : departmentSelect === "_custom"
          ? departmentCustom.trim()
          : departmentSelect;

    setSaving(true);
    try {
      await adminUpdateUser(profile.id, {
        full_name: fullName.trim(),
        faculty: facultyVal || null,
        team_name: teamVal || null,
        department: deptVal || null,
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
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Ulanyjyny üýtget — @{profile.username}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Ady we familiýasy *</Label>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Fakultet</Label>
            <Select value={facultySelect} onValueChange={setFacultySelect}>
              <SelectTrigger>
                <SelectValue placeholder="Saýlaň" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">Saýlanmadyk</SelectItem>
                {INSTITUT_FACULTIES.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
                <SelectItem value="_custom">Başga (özüm ýazjak)</SelectItem>
              </SelectContent>
            </Select>
            {facultySelect === "_custom" && (
              <Input
                value={facultyCustom}
                onChange={(e) => setFacultyCustom(e.target.value)}
                placeholder="Fakultetiň ady"
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Topar / Komanda</Label>
            <Select value={teamSelect} onValueChange={setTeamSelect}>
              <SelectTrigger>
                <SelectValue placeholder="Saýlaň" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">Saýlanmadyk</SelectItem>
                {teams.map((t) => (
                  <SelectItem key={t.id} value={t.name}>
                    {t.name}
                  </SelectItem>
                ))}
                <SelectItem value="_custom">Başga topar</SelectItem>
              </SelectContent>
            </Select>
            {teamSelect === "_custom" && (
              <Input
                value={teamCustom}
                onChange={(e) => setTeamCustom(e.target.value)}
                placeholder="Toparyň ady"
              />
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Bölüm</Label>
          <Select value={departmentSelect} onValueChange={setDepartmentSelect}>
            <SelectTrigger>
              <SelectValue placeholder="Saýlaň" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">Saýlanmadyk</SelectItem>
              {INSTITUT_DEPARTMENTS.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
              <SelectItem value="_custom">Başga bölüm</SelectItem>
            </SelectContent>
          </Select>
          {departmentSelect === "_custom" && (
            <Input
              value={departmentCustom}
              onChange={(e) => setDepartmentCustom(e.target.value)}
              placeholder="Bölümiň ady"
            />
          )}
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
