import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { SportBrandLogo } from "@/components/sport-logo";
import { toast } from "sonner";
import { Eye, ArrowLeft, ShieldAlert } from "lucide-react";

function SignupPage() {
  const { session, signInAsGuest } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (session) navigate("/dashboard", { replace: true });
  }, [session, navigate]);

  const handleGuest = async () => {
    setLoading(true);
    const { error } = await signInAsGuest();
    setLoading(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Myhman hökmünde ulgama girdiňiz");
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-sidebar text-sidebar-foreground relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-3">
          <SportBrandLogo className="size-11" />
          <div>
            <div className="font-bold tracking-tight text-base">SPORT</div>
            <div className="text-xs text-sidebar-muted">Sport ulgamy</div>
          </div>
        </div>
        <div className="relative z-10 space-y-6">
          <h1 className="text-4xl xl:text-5xl font-bold tracking-tight leading-[1.1] text-balance">
            Howpsuz hasap dolandyryşy.
          </h1>
          <p className="text-sidebar-muted max-w-md leading-relaxed">
            Sport ulgamyndaky hasaplar diňe institut administratory tarapyndan açylýar.
            Gözden geçirmek üçin myhman görnüşinden peýdalanyp bilersiňiz.
          </p>
        </div>
        <div className="relative z-10 text-xs text-sidebar-muted">
          © {new Date().getFullYear()} Sport ulgamy
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-3">
            <SportBrandLogo className="size-10" />
            <div className="font-bold tracking-tight">SPORT ulgamy</div>
          </div>

          <div className="rounded-2xl border bg-card p-6 space-y-4">
            <div className="size-11 rounded-xl bg-primary/10 text-primary grid place-items-center">
              <ShieldAlert className="size-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Hasaba alyş diňe Admin arkaly</h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Özbaşdak hasap açmak ýapyk. Täze ulanyjy hasaby almak üçin institut sport bölüminiň
                administratoryna ýüz tutuň ýa-da myhman hökmünde ulgama giriň.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <Button asChild className="h-11 gap-2">
                <Link to="/login">
                  <ArrowLeft className="size-4" /> Giriş sahypasyna dolan
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => void handleGuest()}
                className="h-11 gap-2"
              >
                <Eye className="size-4" /> {loading ? "Garaşyň..." : "Myhman hökmünde gir"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SignupPage;
