import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Trophy } from "lucide-react";
import { isValidUsername, normalizeUsername } from "@/lib/username";



function SignupPage() {
  const { session, signUp } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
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
    const { error } = await signUp({ username: u, password, full_name: fullName });
    setSubmitting(false);
    if (error) {
      const msg = error;
      toast.error("Hasap döredilmedi", { description: msg });
      return;
    }
    toast.success("Hasabyňyz döredildi!");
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
            Bäsleşige goşulyň.
          </h1>
          <p className="text-sidebar-muted max-w-md">
            Hasap dörediň we komandaňyz, oýunçylaryňyz we netijeleriňiz bilen
            işläp başlaň.
          </p>
        </div>
        <div className="relative z-10 text-xs text-sidebar-muted">
          © {new Date().getFullYear()} Institut Sport
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-8">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-primary mb-2">
              Täze hasap
            </div>
            <h2 className="text-3xl font-bold tracking-tight">Hasaba alynyň</h2>
            <p className="text-sm text-muted-foreground mt-2">
              Eýýäm hasabyňyz barmy?{" "}
              <Link to="/login" className="text-primary font-medium underline-offset-4 hover:underline">
                Ulgama girmek
              </Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Ady we familiýasy
              </Label>
              <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Aman Amanow" required className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="username" className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Ulanyjy ady</Label>
              <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="amanow" required className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">Parol</Label>
              <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Iň azyndan 6 simwol" required minLength={6} className="h-11" />
            </div>

            <Button type="submit" disabled={submitting} className="w-full h-11 font-semibold">
              {submitting ? "Garaşyň..." : "Hasap döret"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}


export default SignupPage;
