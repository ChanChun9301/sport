import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";



function UserProfile() {
  const { id } = useParams();
  const [profile, setProfile] = useState<any>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [teams, setTeams] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const [{ data: p }, { data: r }, { data: t }] = await Promise.all([
        db.from("profiles").select("*").eq("id", id).maybeSingle(),
        db.from("user_roles").select("role").eq("user_id", id),
        db.from("teams").select("*").or(`coach_id.eq.${id},created_by.eq.${id}`),
      ]);
      setProfile(p);
      setRoles((r ?? []).map((x: any) => x.role));
      setTeams(t ?? []);
    })();
  }, [id]);

  if (!profile) return <div className="p-10 text-muted-foreground">Ýüklenýär...</div>;

  return (
    <div className="p-10 max-w-4xl space-y-6">
      <Link to="/users" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Ulanyjylara dolan
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl">{profile.full_name || "Ulanyjy"}</CardTitle>
          <div className="flex gap-2 mt-2">
            {roles.map((r) => (
              <Badge key={r}>{r}</Badge>
            ))}
          </div>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Hasaba alnan: {new Date(profile.created_at).toLocaleDateString("tk")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Trenerlik edýän komandalary</CardTitle>
        </CardHeader>
        <CardContent>
          {teams.length === 0 ? (
            <p className="text-sm text-muted-foreground">Komandasy ýok.</p>
          ) : (
            <ul className="space-y-2">
              {teams.map((t) => (
                <li key={t.id}>
                  <Link
                    to={`/teams/${t.id}`}
                    className="text-primary hover:underline"
                  >
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}


export default UserProfile;
