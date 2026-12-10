import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme";
import {
  LayoutDashboard,
  Users,
  UserCircle,
  CalendarDays,
  Trophy,
  BarChart3,
  Settings,
  LogOut,
  Volleyball,
  ChevronRight,
  MapPin,
  Shield,
  Moon,
  Sun,
  Image,
  Database,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navMain = [
  { to: "/dashboard", label: "Baş sahypa", icon: LayoutDashboard, adminOnly: false },
  { to: "/teams", label: "Komandalar", icon: Users, adminOnly: false },
  { to: "/players", label: "Oýunçylar", icon: UserCircle, adminOnly: false },
  { to: "/schedule", label: "Raspisanýe", icon: CalendarDays, adminOnly: false },
  { to: "/results", label: "Netijeler", icon: Trophy, adminOnly: false },
  { to: "/stats", label: "Statistika", icon: BarChart3, adminOnly: false },
  { to: "/venues", label: "Meýdançalar", icon: MapPin, adminOnly: false },
  { to: "/users", label: "Ulanyjylar", icon: Shield, adminOnly: true },
  { to: "/settings", label: "Sazlamalar", icon: Settings, adminOnly: true },
  { to: "/media", label: "Media kitaphanasy", icon: Image, adminOnly: false },
  { to: "/database", label: "Baza dolandyryşy", icon: Database, adminOnly: true },
] as const;

const sports = [
  { label: "Woleýbol", code: "VB" },
  { label: "Kiçi-futbol", code: "MF" },
  { label: "Şaşka", code: "ŞK" },
  { label: "Küşt", code: "KÜ" },
  { label: "Stol tennisi", code: "ST" },
];

export function AppSidebar() {
  const { pathname: path } = useLocation();
  const { user, role, signOut } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const usernameLabel = user?.username || "—";
  const initials = usernameLabel.slice(0, 2).toUpperCase();
  const roleLabel =
    role === "admin"
      ? "Admin"
      : role === "coach"
        ? "Trener"
        : role === "player"
          ? "Oýunçy"
          : "Ýüklenýär";

  return (
    <aside className="w-72 shrink-0 bg-sidebar text-sidebar-foreground flex flex-col h-screen sticky top-0">
      <div className="p-7">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-gold grid place-items-center shadow-md">
            <Trophy className="size-4 text-gold-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold tracking-tight">INSTITUT SPORT</div>
            <div className="text-[10px] uppercase tracking-widest text-sidebar-muted">
              Institut portaly
            </div>
          </div>
          <div className="rounded-lg bg-sidebar-accent px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-gold">
            {roleLabel}
          </div>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-0.5 overflow-y-auto">
        {navMain
          .filter((i) => !i.adminOnly || role === "admin")
          .map((item) => {
            const active = path === item.to || path.startsWith(item.to + "/");
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-foreground"
                    : "text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
                )}
              >
                <item.icon className="size-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {active && <ChevronRight className="size-3.5 text-gold" />}
              </Link>
            );
          })}

      </nav>

      <div className="p-4 mt-auto space-y-3">
        <button
          onClick={toggleTheme}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors"
        >
          {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          {theme === "dark" ? "Açyk reňk" : "Goýy reňk"}
        </button>


        <div className="rounded-2xl bg-sidebar-accent p-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-full bg-gold text-gold-foreground grid place-items-center text-xs font-bold">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">@{usernameLabel}</div>
              <div className="text-[10px] uppercase tracking-widest text-sidebar-muted">
                {roleLabel}
              </div>
            </div>
          </div>
          <button
            onClick={handleSignOut}
            className="mt-3 w-full flex items-center justify-center gap-2 py-2 bg-sidebar-foreground/10 hover:bg-sidebar-foreground text-sidebar-foreground hover:text-sidebar text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors"
          >
            <LogOut className="size-3.5" />
            Çykmak
          </button>
        </div>
      </div>
    </aside>
  );
}

export { Volleyball };
