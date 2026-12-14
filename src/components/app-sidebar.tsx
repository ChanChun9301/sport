import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme";
import { SportBrandLogo } from "@/components/sport-logo";
import {
  LayoutDashboard,
  Users,
  UserCircle,
  CalendarDays,
  CalendarRange,
  Trophy,
  BarChart3,
  Settings,
  LogOut,
  LogIn,
  ChevronRight,
  MapPin,
  Shield,
  Moon,
  Sun,
  Image,
  Database,
  GitBranch,
  UserCog,
  Megaphone,
  MessageSquarePlus,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  PartyPopper,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navMain = [
  { to: "/dashboard", label: "Baş sahypa", icon: LayoutDashboard, adminOnly: false, hideForGuest: false },
  { to: "/teams", label: "Komandalar", icon: Users, adminOnly: false, hideForGuest: false },
  { to: "/players", label: "Oýunçylar", icon: UserCircle, adminOnly: false, hideForGuest: false },
  { to: "/schedule", label: "Raspisanýe", icon: CalendarDays, adminOnly: false, hideForGuest: false },
  { to: "/bracket", label: "Liga shemasy", icon: GitBranch, adminOnly: false, hideForGuest: false },
  { to: "/results", label: "Netijeler", icon: Trophy, adminOnly: false, hideForGuest: false },
  { to: "/stats", label: "Statistika", icon: BarChart3, adminOnly: false, hideForGuest: false },
  { to: "/announcements", label: "Bildirişler", icon: Megaphone, adminOnly: false, hideForGuest: false },
  { to: "/suggestions", label: "Teklipler", icon: MessageSquarePlus, adminOnly: false, hideForGuest: true },
  { to: "/media", label: "Surat we wideo", icon: Image, adminOnly: false, hideForGuest: false },
  { to: "/seasons", label: "Möwsümler", icon: CalendarRange, adminOnly: false, hideForGuest: false },
  { to: "/holidays", label: "Baýramçylyklar", icon: PartyPopper, adminOnly: false, hideForGuest: false },
  { to: "/venues", label: "Meýdançalar", icon: MapPin, adminOnly: false, hideForGuest: false },
  { to: "/profile", label: "Meniň profilim", icon: UserCog, adminOnly: false, hideForGuest: true },
  { to: "/users", label: "Ulanyjylar", icon: Shield, adminOnly: true, hideForGuest: true },
  { to: "/settings", label: "Sazlamalar", icon: Settings, adminOnly: true, hideForGuest: true },
  { to: "/database", label: "Baza dolandyryşy", icon: Database, adminOnly: true, hideForGuest: true },
] as const;

export function AppSidebar({
  collapsed = false,
  onToggleCollapse,
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const { pathname: path } = useLocation();
  const { user, role, signOut } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isGuest = role === "guest";

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const usernameLabel = user?.username || "myhman";
  const displayName = user?.full_name || (isGuest ? "Myhman" : usernameLabel);
  const initials = displayName.slice(0, 2).toUpperCase();
  const roleLabel =
    role === "admin"
      ? "Admin"
      : role === "coach"
        ? "Trener"
        : role === "player"
          ? "Oýunçy"
          : role === "guest"
            ? "Myhman"
            : "Ýüklenýär";

  const renderSidebarInner = (isCompact: boolean) => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground">
      <div className={cn("p-4 flex items-center gap-2.5", isCompact ? "justify-center" : "justify-between px-5 py-5")}>
        <Link
          to="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 min-w-0"
          title="Sport ulgamy"
        >
          <SportBrandLogo className="size-9 shrink-0" />
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight truncate">SPORT</div>
              <div className="text-[11px] text-sidebar-muted truncate">Sport ulgamy · {roleLabel}</div>
            </div>
          )}
        </Link>
        {!isCompact && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent shrink-0"
            title="Gapdala ýygna"
            aria-label="Menýuny ýygna"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent"
          aria-label="Menýuny ýap"
        >
          <X className="size-5" />
        </button>
      </div>

      {isCompact && onToggleCollapse && (
        <div className="hidden lg:flex justify-center pb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-2 rounded-lg text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent"
            title="Menýuny giňelt"
            aria-label="Menýuny giňelt"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        </div>
      )}

      <nav className={cn("flex-1 space-y-0.5 overflow-y-auto", isCompact ? "px-2" : "px-3.5")}>
        {navMain
          .filter((i) => (!i.adminOnly || role === "admin") && (!i.hideForGuest || !isGuest))
          .map((item) => {
            const active = path === item.to || path.startsWith(item.to + "/");
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center rounded-xl text-sm font-medium transition-colors whitespace-nowrap",
                  isCompact ? "justify-center p-2.5" : "gap-3 px-3.5 py-2.5",
                  active
                    ? "bg-sidebar-accent text-sidebar-foreground"
                    : "text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent/50",
                )}
              >
                <item.icon className="size-4 shrink-0" />
                {!isCompact && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {active && <ChevronRight className="size-3.5 text-gold shrink-0" />}
                  </>
                )}
              </Link>
            );
          })}
      </nav>

      <div className={cn("mt-auto space-y-2.5 border-t border-sidebar-accent", isCompact ? "p-2.5" : "p-4")}>
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Açyk reňk" : "Goýy reňk"}
          className={cn(
            "w-full flex items-center rounded-xl text-sm font-medium text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors",
            isCompact ? "justify-center p-2.5" : "gap-3 px-3.5 py-2",
          )}
        >
          {theme === "dark" ? <Sun className="size-4 shrink-0" /> : <Moon className="size-4 shrink-0" />}
          {!isCompact && <span>{theme === "dark" ? "Açyk reňk" : "Goýy reňk"}</span>}
        </button>

        {isCompact ? (
          <button
            type="button"
            onClick={handleSignOut}
            title={isGuest ? "Ulgama gir" : "Çykmak"}
            className="w-full flex items-center justify-center p-2.5 rounded-xl bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-foreground hover:text-sidebar transition-colors"
          >
            {isGuest ? <LogIn className="size-4" /> : <LogOut className="size-4" />}
          </button>
        ) : (
          <div className="rounded-xl bg-sidebar-accent p-3.5">
            {isGuest ? (
              <div className="flex items-center gap-3">
                <div className="size-9 rounded-full bg-gold text-gold-foreground grid place-items-center text-xs font-bold shrink-0">
                  MH
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">Myhman</div>
                  <div className="text-[11px] text-sidebar-muted truncate">Diňe görmek tertibi</div>
                </div>
              </div>
            ) : (
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 group"
              >
                {user?.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="size-9 rounded-full object-cover border border-sidebar-foreground/20 shrink-0"
                  />
                ) : (
                  <div className="size-9 rounded-full bg-gold text-gold-foreground grid place-items-center text-xs font-bold shrink-0">
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate group-hover:underline">{displayName}</div>
                  <div className="text-[11px] text-sidebar-muted truncate">
                    @{usernameLabel} · {roleLabel}
                  </div>
                </div>
              </Link>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-3 w-full flex items-center justify-center gap-2 py-2 bg-sidebar-foreground/10 hover:bg-sidebar-foreground text-sidebar-foreground hover:text-sidebar text-xs font-semibold rounded-lg transition-colors"
            >
              {isGuest ? <LogIn className="size-3.5" /> : <LogOut className="size-3.5" />}
              {isGuest ? "Ulgama gir" : "Çykmak"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-sidebar text-sidebar-foreground border-b border-sidebar-accent">
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <SportBrandLogo className="size-8 shrink-0" />
          <span className="font-bold text-sm tracking-tight truncate">SPORT</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/announcements"
            className="size-8 rounded-full bg-sidebar-accent grid place-items-center"
            aria-label="Bildirişler"
          >
            <Megaphone className="size-4" />
          </Link>
          {!isGuest && (
            <Link
              to="/profile"
              className="size-8 rounded-full bg-sidebar-accent grid place-items-center overflow-hidden"
              aria-label="Profil"
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt={displayName} className="size-8 object-cover" />
              ) : (
                <span className="text-xs font-bold">{initials}</span>
              )}
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg bg-sidebar-accent text-sidebar-foreground"
            aria-label="Menýuny aç"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {renderSidebarInner(false)}
          </aside>
        </div>
      )}

      <aside
        className={cn(
          "hidden lg:flex shrink-0 flex-col h-screen sticky top-0 transition-[width] duration-200 border-r border-sidebar-accent",
          collapsed ? "w-[70px]" : "w-68",
        )}
      >
        {renderSidebarInner(collapsed)}
      </aside>
    </>
  );
}
