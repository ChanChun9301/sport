import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Trophy } from "lucide-react";
import { isValidUsername, normalizeUsername } from "@/lib/username";



function LoginPage() {
  const { session, signIn } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (session) navigate("/dashboard", { replace: true });
  }, [session, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = normalizeUsername(username);
    if (!isValidUsername(u)) {
      toast.error("Ulanyjy ady nädogry", {
        description: "3-32 simwol, diňe latyn harplary, sanlar, _ . -",
      });
      return;
    }
    setSubmitting(true);
    const { error } = await signIn(u, password);
    setSubmitting(false);
    if (error) {
      toast.error("Giriş başartmady", {
        description: "Ulanyjy ady ýa-da parol nädogry.",
      });
      return;
    }
    toast.success("Hoş geldiňiz!");
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-sidebar text-sidebar-foreground relative overflow-hidden">
        <div className="absolute -right-32 -top-32 w-96 h-96 rounded-full bg-gold/20 blur-3xl" />
        <div className="absolute -left-32 -bottom-32 w-96 h-96 rounded-full bg-primary/30 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="size-10 rounded-xl bg-gold grid place-items-center">
            <Trophy className="size-5 text-gold-foreground" />
          </div>
          <div>
            <div className="font-bold tracking-tight">INSTITUT SPORT</div>
            <div className="text-[10px] uppercase tracking-widest text-sidebar-muted">
              Institut portaly
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-6">
          <h1 className="text-4xl xl:text-5xl font-bold tracking-tight leading-[1.1] text-balance">
            Institut içi sport bäsleşigini bir ýerden dolandyryň.
          </h1>
          <p className="text-sidebar-muted max-w-md">
            Woleýbol, mini-futbol, şaşka, küşt we stol tennisi boýunça komandalar,
            oýunçylar, raspisanýe we netijeler — hemmesi bir paneldede.
          </p>
        </div>

        <div className="relative z-10 text-xs text-sidebar-muted">
          © {new Date().getFullYear()} Institut Sport
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary grid place-items-center">
              <Trophy className="size-5 text-primary-foreground" />
            </div>
            <div className="font-bold tracking-tight">INSTITUT SPORT</div>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-primary mb-2">
              Hasaba giriş
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Ulgama giriň</h2>
            <p className="text-sm text-muted-foreground mt-2">
              Hasabyňyz ýok bolsa{" "}
              <Link to="/signup" className="text-primary font-medium underline-offset-4 hover:underline">
                hasaba alynyň
              </Link>
              .
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="username" className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Ulanyjy ady
              </Label>
              <Input
                id="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="amanow"
                required
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Parol
              </Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="h-11"
              />
            </div>

            <Button type="submit" disabled={submitting} className="w-full h-11 font-semibold">
              {submitting ? "Garaşyň..." : "Ulgama gir"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}


export default LoginPage;
