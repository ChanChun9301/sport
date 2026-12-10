import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SportBrandLogo } from "@/components/sport-logo";
import { toast } from "sonner";
import { Eye, ShieldCheck } from "lucide-react";
import { isValidUsername, normalizeUsername } from "@/lib/username";

function LoginPage() {
  const { session, signIn, signInAsGuest } = useAuth();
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
        description: error,
      });
      return;
    }
    toast.success("Hoş geldiňiz!");
    navigate("/dashboard", { replace: true });
  };

  const quickDemoLogin = async (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setSubmitting(true);
    const { error } = await signIn(u, p);
    setSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Hoş geldiňiz!");
    navigate("/dashboard", { replace: true });
  };

  const handleGuestEnter = async () => {
    setSubmitting(true);
    const { error } = await signInAsGuest();
    setSubmitting(false);
    if (error) {
      toast.error("Myhman girişi başartmady", { description: error });
      return;
    }
    toast.success("Myhman hökmünde ulgama girdiňiz");
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-sidebar text-sidebar-foreground relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-3">
          <span className="font-bold tracking-tight text-sm text-gold">
            "Sport" ulgamy
          </span>
          <span aria-hidden="true" className="text-sidebar-muted">·</span>
          <span className="text-xs text-sidebar-muted">Institut Sport Portaly</span>
        </div>

        <div className="relative z-10 my-auto py-8 flex flex-col items-center text-center gap-7">
          <div className="flex items-center justify-center w-full">
            <SportBrandLogo className="w-52 h-60 xl:w-60 xl:h-[280px] drop-shadow-[0_20px_38px_rgba(0,0,0,0.38)]" />
          </div>
          <div className="space-y-4 flex flex-col items-center">
            <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-[1.12] text-balance max-w-lg">
              "Sport" ulgamy — institut bäsleşiklerini bir ýerden dolandyryň.
            </h1>
            <p className="text-sidebar-muted max-w-md leading-relaxed text-sm xl:text-base">
              Woleýbol, kiçi-futbol, şaşka, küşt we stol tennisi boýunça bitewi komandalar,
              8/6/4/2 liga we pleý-off shemasy, möwsüm taryhy, reýtingler, bildirişler we galereýa.
            </p>
          </div>
        </div>

        <div className="relative z-10 text-xs text-sidebar-muted">
          © {new Date().getFullYear()} Sport ulgamy
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-7">
          <div className="lg:hidden flex items-center gap-4">
            <SportBrandLogo className="w-16 h-[74px]" />
            <div>
              <div className="font-bold tracking-tight text-lg">SPORT</div>
              <div className="text-xs text-muted-foreground">Institut Sport ulgamy</div>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-primary mb-2">Sport ulgamyna giriş</p>
            <h2 className="text-3xl font-bold tracking-tight">Ulgama giriň</h2>
            <p className="text-sm text-muted-foreground mt-2 flex items-start gap-2">
              <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
              <span>
                Ulanyjy hasaplary Administrator tarapyndan döredilýär. Diňe gözden geçirmek üçin
                myhman görnüşini ulanyp bilersiňiz.
              </span>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="username" className="text-xs font-semibold text-muted-foreground">
                Ulanyjy ady
              </Label>
              <Input
                id="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs font-semibold text-muted-foreground">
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

          <div className="space-y-3">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => void handleGuestEnter()}
              className="w-full h-11 font-semibold gap-2"
            >
              <Eye className="size-4" /> Myhman hökmünde gir
            </Button>
            <p className="text-[11px] text-center text-muted-foreground">
              Myhman hasaby diňe netijeleri, shemany, bildirişleri we galereýany görmäge mümkinçilik berýär.
            </p>
          </div>

          <div className="pt-4 border-t border-border space-y-2.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tiz synag üçin taýýar hasaplar:</span>
              <Link to="/signup" className="hover:underline">
                Hasap tertibi
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => void quickDemoLogin("admin", "admin123")}
              >
                Admin
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => void quickDemoLogin("trener", "trener123")}
              >
                Trener
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => void quickDemoLogin("oyuncy", "oyuncy123")}
              >
                Oýunçy
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
