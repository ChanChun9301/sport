import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { SPORT_LABELS } from "@/lib/sports";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Pencil, Phone, GraduationCap, Trophy } from "lucide-react";

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  coach: "Trener",
  player: "Oýunçy",
};

function UserProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [teams, setTeams] = useState<any[]>([]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: p } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
      setProfile(p);
      const { data: r } = await db.from("user_roles").select("role").eq("user_id", id);
      setRoles((r ?? []).map((x: any) => x.role));
      const { data: t } = await db
        .from("teams")
        .select("*")
        .or(`coach_id.eq.${id},created_by.eq.${id}`);
      setTeams(t ?? []);
    })();
  }, [id]);

  if (!profile) return <div className="p-10 text-muted-foreground">Ýüklenýär...</div>;

  const isMe = user?.id === profile.id;
  const initials = (profile.full_name || profile.username || "U").slice(0, 2).toUpperCase();

  return (
    <div className="p-6 lg:p-10 max-w-4xl space-y-6">
      <Link
        to="/users"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Ulanyjylara dolan
      </Link>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                referrerPolicy="no-referrer"
                className="size-20 rounded-2xl object-cover border"
              />
            ) : (
              <div className="size-20 rounded-2xl bg-primary/10 text-primary grid place-items-center text-xl font-bold border">
                {initials}
              </div>
            )}
            <div>
              <CardTitle className="text-2xl lg:text-3xl">{profile.full_name || "Ulanyjy"}</CardTitle>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="font-mono">@{profile.username}</span>
                {roles.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{roles.map((r) => ROLE_LABELS[r] ?? r).join(", ")}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Hasaba alnan: {new Date(profile.created_at).toLocaleDateString("tk")}</span>
              </div>
            </div>
          </div>

          {isMe && (
            <Button asChild variant="outline" size="sm" className="gap-2 shrink-0">
              <Link to="/profile">
                <Pencil className="size-3.5" /> Profili üýtget
              </Link>
            </Button>
          )}
        </CardHeader>

        {(profile.faculty || profile.team_name || profile.department || profile.phone || profile.favorite_sport || profile.bio) && (
          <CardContent className="pt-0 space-y-3 border-t border-border/60 mt-2 pt-4">
            <div className="flex flex-wrap gap-6 text-sm">
              {(profile.faculty || profile.team_name || profile.department) && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <GraduationCap className="size-4 text-primary" />
                  <span>
                    {[profile.faculty, profile.team_name, profile.department].filter(Boolean).join(" · ")}
                  </span>
                </div>
              )}
              {profile.phone && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="size-4 text-primary" />
                  <span className="font-mono">{profile.phone}</span>
                </div>
              )}
              {profile.favorite_sport && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Trophy className="size-4 text-primary" />
                  <span>{SPORT_LABELS[profile.favorite_sport] ?? profile.favorite_sport}</span>
                </div>
              )}
            </div>
            {profile.bio && <p className="text-sm text-foreground/90 leading-relaxed">{profile.bio}</p>}
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Trenerlik edýän / dolandyrýan komandalary</CardTitle>
        </CardHeader>
        <CardContent>
          {teams.length === 0 ? (
            <p className="text-sm text-muted-foreground">Komandasy ýok.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {teams.map((t) => (
                <Link
                  key={t.id}
                  to={`/teams/${t.id}`}
                  className="flex items-center gap-3 p-3 rounded-xl border hover:border-primary/50 transition-colors"
                >
                  {t.logo_url ? (
                    <img src={t.logo_url} alt={t.name} className="size-10 rounded-lg object-cover border" />
                  ) : (
                    <div className="size-10 rounded-lg bg-primary/10 text-primary grid place-items-center text-xs font-bold">
                      {t.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-medium truncate">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{SPORT_LABELS[t.sport]}</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default UserProfile;
