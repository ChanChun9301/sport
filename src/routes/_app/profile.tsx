import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/db";
import { uploadMedia } from "@/lib/media-upload";
import { INSTITUT_DEPARTMENTS, INSTITUT_FACULTIES, SPORT_LABELS } from "@/lib/sports";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Camera, KeyRound, Save, Trash2, Users, UserCog } from "lucide-react";

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  coach: "Mugallym (Trener)",
  player: "Oýunçy",
};

function ProfilePage() {
  const { user, role, updateProfile, changePassword } = useAuth();
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [phone, setPhone] = useState("");
  const [facultySelect, setFacultySelect] = useState("_none");
  const [facultyCustom, setFacultyCustom] = useState("");
  const [teamSelect, setTeamSelect] = useState("_none");
  const [teamCustom, setTeamCustom] = useState("");
  const [departmentSelect, setDepartmentSelect] = useState("_none");
  const [departmentCustom, setDepartmentCustom] = useState("");
  const [favoriteSport, setFavoriteSport] = useState("none");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  const [myTeams, setMyTeams] = useState<any[]>([]);
  const [allTeams, setAllTeams] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    if (!user || role === "guest") return;
    setFullName(user.full_name ?? "");
    setAvatarUrl(user.avatar_url ?? "");
    setPhone(user.phone ?? "");
    setFavoriteSport(user.favorite_sport || "none");
    setBio(user.bio ?? "");

    const facVal = (user.faculty ?? "").trim();
    if (!facVal) {
      setFacultySelect("_none");
      setFacultyCustom("");
    } else if ((INSTITUT_FACULTIES as readonly string[]).includes(facVal)) {
      setFacultySelect(facVal);
      setFacultyCustom("");
    } else {
      setFacultySelect("_custom");
      setFacultyCustom(facVal);
    }

    const depVal = (user.department ?? "").trim();
    if (!depVal) {
      setDepartmentSelect("_none");
      setDepartmentCustom("");
    } else if ((INSTITUT_DEPARTMENTS as readonly string[]).includes(depVal)) {
      setDepartmentSelect(depVal);
      setDepartmentCustom("");
    } else {
      setDepartmentSelect("_custom");
      setDepartmentCustom(depVal);
    }

    Promise.all([
      db
        .from("teams")
        .select("id,name,sport,logo_url")
        .or(`coach_id.eq.${user.id},created_by.eq.${user.id}`),
      db.from("teams").select("id,name").order("name", { ascending: true }),
    ]).then(([myRes, allRes]) => {
      setMyTeams(myRes.data ?? []);
      const teamRows = ((allRes.data ?? []) as Array<{ id: string; name: string }>);
      setAllTeams(teamRows);
      const tVal = (user.team_name ?? "").trim();
      if (!tVal) {
        setTeamSelect("_none");
        setTeamCustom("");
      } else if (teamRows.some((t) => t.name === tVal)) {
        setTeamSelect(tVal);
        setTeamCustom("");
      } else {
        setTeamSelect("_custom");
        setTeamCustom(tVal);
      }
    });
  }, [user, role]);

  if (role === "guest") {
    return <Navigate to="/dashboard" replace />;
  }

  const resolvedFaculty =
    facultySelect === "_none"
      ? ""
      : facultySelect === "_custom"
        ? facultyCustom.trim()
        : facultySelect;
  const resolvedTeam =
    teamSelect === "_none"
      ? ""
      : teamSelect === "_custom"
        ? teamCustom.trim()
        : teamSelect;
  const resolvedDepartment =
    departmentSelect === "_none"
      ? ""
      : departmentSelect === "_custom"
        ? departmentCustom.trim()
        : departmentSelect;

  async function handleAvatarFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      return toast.error("Diňe surat faýlyny (PNG, JPG, WEBP) saýlaň");
    }
    setUploadingAvatar(true);
    try {
      const res = await uploadMedia(file, { purpose: "avatar" });
      setAvatarUrl(res.url);
      toast.success("Profil suraty ýüklendi. Ýatda saklamagy unutmaň.");
    } catch (e: any) {
      toast.error(e.message || "Surat ýüklenmedi");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return toast.error("Ady we familiýasy hökmany");
    setSaving(true);
    const { error } = await updateProfile({
      full_name: fullName.trim(),
      avatar_url: avatarUrl.trim() || null,
      phone: phone.trim() || null,
      faculty: resolvedFaculty || null,
      team_name: resolvedTeam || null,
      department: resolvedDepartment || null,
      favorite_sport: favoriteSport === "none" ? null : favoriteSport,
      bio: bio.trim() || null,
    });
    setSaving(false);
    if (error) return toast.error(error);
    toast.success("Profil maglumatlaryňyz täzelendi");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) return toast.error("Täze parol iň azyndan 6 simwol bolmaly");
    if (newPassword !== confirmPassword) return toast.error("Täze parollar gabat gelmeýär");
    setChangingPass(true);
    const { error } = await changePassword({
      current_password: currentPassword,
      new_password: newPassword,
    });
    setChangingPass(false);
    if (error) return toast.error(error);
    toast.success("Parol üstünlikli täzelendi");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  if (!user) return null;

  const initials = (fullName || user.username).slice(0, 2).toUpperCase();

  return (
    <div className="p-6 lg:p-10 max-w-5xl space-y-8">
      <div>
        <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
          <UserCog className="size-3.5" /> Şahsy otag
        </p>
        <h1 className="mt-1 text-3xl lg:text-4xl font-bold tracking-tight">Meniň profilim</h1>
        <p className="text-muted-foreground mt-1.5">
          Şahsy maglumatlaryňyzy, profil suratyňyzy we howpsuzlyk sazlamalaryňyzy dolandyryň.
        </p>
      </div>

      {/* Top profile identity card */}
      <Card>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="relative size-24 shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fullName}
                referrerPolicy="no-referrer"
                className="size-24 rounded-2xl object-cover border border-border"
              />
            ) : (
              <div className="size-24 rounded-2xl bg-primary/10 text-primary grid place-items-center text-2xl font-bold border border-border">
                {initials}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <h2 className="text-2xl font-bold truncate">{fullName || user.username}</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="font-mono">@{user.username}</span>
              <span aria-hidden="true">·</span>
              <span>{ROLE_LABELS[role ?? "player"]}</span>
              {user.created_at && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Hasaba alnan: {new Date(user.created_at).toLocaleDateString("tk")}</span>
                </>
              )}
            </div>
            {(resolvedFaculty || resolvedTeam || resolvedDepartment) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {resolvedFaculty && (
                  <Badge variant="secondary" className="text-xs">
                    Fakultet: {resolvedFaculty}
                  </Badge>
                )}
                {resolvedTeam && (
                  <Badge variant="outline" className="text-xs">
                    Topar: {resolvedTeam}
                  </Badge>
                )}
                {resolvedDepartment && (
                  <Badge variant="outline" className="text-xs">
                    Bölüm: {resolvedDepartment}
                  </Badge>
                )}
              </div>
            )}
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity">
                <Camera className="size-3.5" />
                {uploadingAvatar ? "Ýüklenýär..." : "Profil suratyny ýükle"}
                <input
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={uploadingAvatar}
                  onChange={(e) => void handleAvatarFile(e.target.files?.[0])}
                />
              </label>
              {avatarUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAvatarUrl("")}
                  className="gap-1.5"
                >
                  <Trash2 className="size-3.5" /> Suraty aýyr
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Edit Personal Details */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Şahsy maglumatlar</CardTitle>
            <CardDescription>
              Bu maglumatlar portalda we ulanyjy profilinde görkezilýär
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="prof-fullname">Ady we familiýasy *</Label>
                  <Input
                    id="prof-fullname"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    maxLength={120}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Fakultet</Label>
                  <Select value={facultySelect} onValueChange={setFacultySelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Fakultet saýlaň" />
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
                      placeholder="Fakultetiň adyny ýazyň"
                      maxLength={120}
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Topar / Komanda</Label>
                  <Select value={teamSelect} onValueChange={setTeamSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Topar saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_none">Saýlanmadyk</SelectItem>
                      {allTeams.map((t) => (
                        <SelectItem key={t.id} value={t.name}>
                          {t.name}
                        </SelectItem>
                      ))}
                      <SelectItem value="_custom">Başga topar (özüm ýazjak)</SelectItem>
                    </SelectContent>
                  </Select>
                  {teamSelect === "_custom" && (
                    <Input
                      value={teamCustom}
                      onChange={(e) => setTeamCustom(e.target.value)}
                      placeholder="Toparyň ýa-da okuw toparynyň ady"
                      maxLength={120}
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Bölüm</Label>
                  <Select value={departmentSelect} onValueChange={setDepartmentSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Bölüm saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_none">Saýlanmadyk</SelectItem>
                      {INSTITUT_DEPARTMENTS.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                      <SelectItem value="_custom">Başga bölüm (özüm ýazjak)</SelectItem>
                    </SelectContent>
                  </Select>
                  {departmentSelect === "_custom" && (
                    <Input
                      value={departmentCustom}
                      onChange={(e) => setDepartmentCustom(e.target.value)}
                      placeholder="Bölümiň adyny ýazyň"
                      maxLength={120}
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prof-phone">Telefon belgisi</Label>
                  <Input
                    id="prof-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+993 65 00 00 00"
                    maxLength={40}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Halaýan sport görnüşi</Label>
                  <Select value={favoriteSport} onValueChange={setFavoriteSport}>
                    <SelectTrigger>
                      <SelectValue placeholder="Saýlaň" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Saýlanmadyk</SelectItem>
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
                <Label htmlFor="prof-bio">Özüňiz barada gysgaça maglumat</Label>
                <Textarea
                  id="prof-bio"
                  rows={4}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Sport tejribäňiz, pozisiýaňyz ýa-da maksatlaryňyz..."
                  maxLength={600}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving} className="gap-2">
                  <Save className="size-4" />
                  {saving ? "Ýatda saklanýar..." : "Üýtgeşmeleri sakla"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right column: Password & My Teams */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="size-4 text-primary" /> Paroly üýtgetmek
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="cur-pass">Häzirki parol</Label>
                  <Input
                    id="cur-pass"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-pass">Täze parol</Label>
                  <Input
                    id="new-pass"
                    type="password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="conf-pass">Täze paroly tassyklaň</Label>
                  <Input
                    id="conf-pass"
                    type="password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" variant="outline" disabled={changingPass} className="w-full">
                  {changingPass ? "Üýtgedilýär..." : "Paroly täzele"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4 text-primary" /> Dolandyrýan komandalarym
              </CardTitle>
            </CardHeader>
            <CardContent>
              {myTeams.length === 0 ? (
                <p className="text-sm text-muted-foreground">Häzirlikçe berkidilen komanda ýok.</p>
              ) : (
                <ul className="space-y-2.5">
                  {myTeams.map((t) => (
                    <li key={t.id}>
                      <Link
                        to={`/teams/${t.id}`}
                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted transition-colors"
                      >
                        {t.logo_url ? (
                          <img
                            src={t.logo_url}
                            alt={t.name}
                            className="size-8 rounded-md object-cover border"
                          />
                        ) : (
                          <div className="size-8 rounded-md bg-primary/10 text-primary grid place-items-center text-xs font-bold">
                            {t.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">{t.name}</div>
                          <div className="text-xs text-muted-foreground">{SPORT_LABELS[t.sport]}</div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default ProfilePage;
