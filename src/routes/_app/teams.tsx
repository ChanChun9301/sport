import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { SPORT_LABELS, TEAM_SPORTS, type TeamSport } from "@/lib/sports";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Plus, Users, Trash2, UserPlus, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { uploadMedia } from "@/lib/media-upload";



type Team = {
  id: string;
  name: string;
  sport: TeamSport;
  coach_id: string | null;
  coach_name: string | null;
  logo_url: string | null;
  created_at: string;
};

type TeamPlayer = {
  id: string;
  team_id: string;
  full_name: string;
  jersey_number: number | null;
  position: string | null;
  group_name: string | null;
  photo_url: string | null;
};

function TeamsPage() {
  const { user, role } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [playersByTeam, setPlayersByTeam] = useState<Record<string, TeamPlayer[]>>({});
  const [loading, setLoading] = useState(true);
  const [openTeam, setOpenTeam] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [search, setSearch] = useState("");
  const [sportFilter, setSportFilter] = useState<TeamSport | "all">("all");

  const canManage = role === "admin" || role === "coach";

  const filteredTeams = teams.filter((t) => {
    if (sportFilter !== "all" && t.sport !== sportFilter) return false;
    if (search && !t.name.toLowerCase().includes(search.toLowerCase()) &&
        !(t.coach_name ?? "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  async function loadTeams() {
    setLoading(true);
    const { data: teamData, error } = await db
      .from("teams")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }
    setTeams((teamData ?? []) as Team[]);

    const { data: playerData } = await db.from("team_players").select("*");
    const grouped: Record<string, TeamPlayer[]> = {};
    (playerData ?? []).forEach((p: any) => {
      grouped[p.team_id] = grouped[p.team_id] ?? [];
      grouped[p.team_id].push(p);
    });
    setPlayersByTeam(grouped);
    setLoading(false);
  }

  useEffect(() => {
    loadTeams();
  }, []);

  async function deleteTeam(id: string) {
    if (!confirm("Bu komandany pozmaly?")) return;
    const { error } = await db.from("teams").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Komanda pozuldy");
    loadTeams();
  }

  return (
    <div className="p-10 space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Komandalar</h1>
          <p className="text-muted-foreground mt-2">
            Woleýbol we mini-futbol komandalaryny hasaba al we dolandyr.
          </p>
        </div>
        {canManage && (
          <Dialog open={openTeam} onOpenChange={setOpenTeam}>
            <DialogTrigger asChild>
              <Button size="lg" className="gap-2">
                <Plus className="size-4" /> Täze Komanda Goş
              </Button>
            </DialogTrigger>
            <TeamFormDialog
              userId={user?.id ?? ""}
              onSaved={() => {
                setOpenTeam(false);
                loadTeams();
              }}
            />
          </Dialog>
        )}
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Komanda ýa-da trener boýunça gözleg..."
            className="pl-9"
          />
        </div>
        <Select value={sportFilter} onValueChange={(v) => setSportFilter(v as any)}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Sport" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Ähli sportlar</SelectItem>
            {TEAM_SPORTS.map((s) => (
              <SelectItem key={s} value={s}>{SPORT_LABELS[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto text-sm text-muted-foreground">
          Jemi: <span className="font-semibold text-foreground">{filteredTeams.length}</span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : filteredTeams.length === 0 ? (
        <Card className="p-16 text-center">
          <Users className="size-10 mx-auto text-muted-foreground/60" />
          <p className="mt-4 font-semibold">Komanda tapylmady</p>
          <p className="text-sm text-muted-foreground mt-1">
            Gözleg ölçeglerini üýtgediň ýa-da täze komanda goşuň.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredTeams.map((t) => {
            const players = playersByTeam[t.id] ?? [];
            return (
              <Card key={t.id}>
                <CardHeader className="flex flex-row items-start justify-between">
                  <div className="flex items-start gap-3">
                    {t.logo_url ? (
                      <img
                        src={t.logo_url}
                        alt={t.name}
                        className="size-12 rounded-lg object-cover border"
                      />
                    ) : (
                      <div className="size-12 rounded-lg bg-muted grid place-items-center text-xs font-bold text-muted-foreground">
                        {t.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <Link to={`/teams/${t.id}`}>
                        <CardTitle className="text-2xl hover:underline cursor-pointer">{t.name}</CardTitle>
                      </Link>
                      {t.coach_name && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Trener: {t.coach_name}
                        </p>
                      )}
                      <div className="mt-2 flex gap-2">
                        <Badge variant="secondary">{SPORT_LABELS[t.sport]}</Badge>
                        <Badge variant="outline">{players.length} oýunçy</Badge>
                      </div>
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedTeam(t)}
                      >
                        <UserPlus className="size-4 mr-1" /> Oýunçy
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => deleteTeam(t.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent>
                  {players.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Oýunçy goşulmadyk.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12">№</TableHead>
                          <TableHead>Ady</TableHead>
                          <TableHead>Topar</TableHead>
                          <TableHead>Pozisiýa</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {players.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell>{p.jersey_number ?? "-"}</TableCell>
                            <TableCell className="font-medium">
                              <Link
                                to={`/players/${p.id}`}
                                className="flex items-center gap-2 hover:underline"
                              >
                                {p.photo_url && (
                                  <img
                                    src={p.photo_url}
                                    alt={p.full_name}
                                    className="size-7 rounded-full object-cover"
                                  />
                                )}
                                {p.full_name}
                              </Link>
                            </TableCell>
                            <TableCell>{p.group_name ?? "-"}</TableCell>
                            <TableCell>{p.position ?? "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!selectedTeam} onOpenChange={(o) => !o && setSelectedTeam(null)}>
        {selectedTeam && (
          <PlayerFormDialog
            team={selectedTeam}
            onSaved={() => {
              setSelectedTeam(null);
              loadTeams();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function TeamFormDialog({
  userId,
  onSaved,
}: {
  userId: string;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [sport, setSport] = useState<TeamSport>("voleybol");
  const [coachName, setCoachName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoDrag, setLogoDrag] = useState(false);

  async function setLogoFile(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) return toast.error("Diňe PNG ýa-da JPG logotip saýlaň");
    setLogoBusy(true);
    try { const result = await uploadMedia(file); setLogoUrl(result.url); toast.success("Logotip ýüklendi"); }
    catch (e: any) { toast.error(e.message || "Logotip ýüklenmedi"); }
    finally { setLogoBusy(false); }
  }

  async function submit() {
    if (!name.trim()) return toast.error("Komandanyň ady gerek");
    setSaving(true);
    const { error } = await db.from("teams").insert({
      name: name.trim(),
      sport,
      coach_id: userId,
      created_by: userId,
      coach_name: coachName.trim() || null,
      logo_url: logoUrl.trim() || null,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Komanda goşuldy");
    setName("");
    setCoachName("");
    setLogoUrl("");
    onSaved();
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Täze komanda</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Komandanyň ady *</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label>Sport *</Label>
          <Select value={sport} onValueChange={(v) => setSport(v as TeamSport)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TEAM_SPORTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {SPORT_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Treneriň ady</Label>
          <Input
            value={coachName}
            onChange={(e) => setCoachName(e.target.value)}
            maxLength={100}
            placeholder="Aman Amanow"
          />
        </div>
        <div className="space-y-2">
          <Label>Komandanyň logotipi (PNG / JPG)</Label>
          <div
            onDragOver={e => { e.preventDefault(); setLogoDrag(true); }}
            onDragLeave={() => setLogoDrag(false)}
            onDrop={e => { e.preventDefault(); setLogoDrag(false); void setLogoFile(e.dataTransfer.files?.[0]); }}
            className={`rounded-xl border-2 border-dashed p-4 text-center ${logoDrag ? "border-primary bg-primary/5" : "border-border"}`}
          >
            {logoUrl && <img src={logoUrl} alt="Logotip" className="mx-auto mb-3 size-16 rounded-lg object-contain border" />}
            <p className="text-sm text-muted-foreground">PNG/JPG faýly şu ýere süýräň ýa-da saýlaň</p>
            <Input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" disabled={logoBusy} className="mt-3 cursor-pointer" onChange={e => void setLogoFile(e.target.files?.[0])} />
            {logoBusy && <p className="text-xs mt-2">Ýüklenýär...</p>}
          </div>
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

function PlayerFormDialog({
  team,
  onSaved,
}: {
  team: Team;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState("");
  const [jersey, setJersey] = useState("");
  const [position, setPosition] = useState("");
  const [groupName, setGroupName] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!fullName.trim()) return toast.error("Ady gerek");
    setSaving(true);
    const { error } = await db.from("team_players").insert({
      team_id: team.id,
      full_name: fullName.trim(),
      jersey_number: jersey ? Number(jersey) : null,
      position: position.trim() || null,
      group_name: groupName.trim() || null,
      photo_url: photoUrl.trim() || null,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Oýunçy goşuldy");
    onSaved();
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{team.name} — oýunçy goş</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Ady we Familiýasy *</Label>
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={120}
            placeholder="Aman Amanow"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Belgi (№)</Label>
            <Input
              type="number"
              min={0}
              max={99}
              value={jersey}
              onChange={(e) => setJersey(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Pozisiýa</Label>
            <Input value={position} onChange={(e) => setPosition(e.target.value)} maxLength={50} />
          </div>
        </div>
        <div className="space-y-2">
          <Label>Topar / Kurs</Label>
          <Input
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            maxLength={50}
            placeholder="3-A"
          />
        </div>
        <div className="space-y-2">
          <Label>Surat URL salgysy</Label>
          <Input
            value={photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            placeholder="https://..."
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


export default TeamsPage;
