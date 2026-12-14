import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme";
import {
  clearLiveAlerts,
  getLiveMatchAlerts,
  markAllLiveAlertsRead,
  markLiveAlertRead,
  type LiveMatchAlert,
} from "@/lib/countdown-alerts";
import {
  Bell,
  CalendarDays,
  CheckCheck,
  MapPin,
  Megaphone,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Timer,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Baş sahypa",
  "/teams": "Komandalar we oýunçy düzümi",
  "/players": "Oýunçylar we reýting",
  "/schedule": "Oýun tertibi (Raspisanýe)",
  "/bracket": "Liga we Pleý-off shemasy",
  "/results": "Oýun netijeleri",
  "/stats": "Statistika we reýting tablisasy",
  "/announcements": "Bildirişler",
  "/suggestions": "Oýunçy teklipleri",
  "/media": "Surat we wideo galereýasy",
  "/venues": "Meýdançalar",
  "/holidays": "Baýramçylyklar we bir gezeklik ýaryşlar",
  "/seasons": "Möwsümler",
  "/profile": "Meniň profilim",
  "/users": "Ulanyjylary dolandyrmak",
  "/settings": "Sazlamalar",
  "/database": "Baza dolandyryşy",
};

const READ_STORAGE_PREFIX = "sport_read_announcements_";

export function AppNavbar({
  collapsed,
  onToggleCollapse,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const { pathname } = useLocation();
  const { user, role } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<LiveMatchAlert[]>(() => getLiveMatchAlerts());
  const [open, setOpen] = useState(false);

  const storageKey = `${READ_STORAGE_PREFIX}${user?.id ?? "guest"}`;

  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setReadIds(raw ? JSON.parse(raw) : []);
    } catch {
      setReadIds([]);
    }
  }, [storageKey]);

  async function loadAnnouncements() {
    try {
      const res = await apiFetch("/api/announcements");
      if (!res.ok) return;
      const body = await res.json().catch(() => null);
      setAnnouncements(Array.isArray(body?.data) ? body.data.slice(0, 12) : []);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    loadAnnouncements();
    const off = db.subscribe(["announcements"], () => loadAnnouncements());
    const onAlerts = (ev: Event) => {
      const detail = (ev as CustomEvent<LiveMatchAlert[]>).detail;
      setLiveAlerts(Array.isArray(detail) ? detail : getLiveMatchAlerts());
    };
    window.addEventListener("sport:alerts-updated", onAlerts);
    return () => {
      off();
      window.removeEventListener("sport:alerts-updated", onAlerts);
    };
  }, []);

  const unreadAnnouncements = useMemo(
    () => announcements.filter((a) => !readIds.includes(a.id)).length,
    [announcements, readIds],
  );
  const unreadAlerts = useMemo(
    () => liveAlerts.filter((a) => !a.read).length,
    [liveAlerts],
  );
  const totalUnread = unreadAnnouncements + unreadAlerts;

  function markAllRead() {
    const next = Array.from(new Set([...readIds, ...announcements.map((a) => a.id)]));
    setReadIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    setLiveAlerts(markAllLiveAlertsRead());
  }

  function markOneRead(id: string) {
    if (readIds.includes(id)) return;
    const next = [...readIds, id];
    setReadIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  const basePath = "/" + (pathname.split("/")[1] || "dashboard");
  const title = PAGE_TITLES[basePath] ?? "Sport ulgamy";

  return (
    <header className="sticky top-0 z-20 hidden lg:flex items-center justify-between gap-4 px-6 h-14 bg-background/90 backdrop-blur border-b border-border">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="size-8 rounded-lg border border-border bg-card hover:bg-muted grid place-items-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
          title={collapsed ? "Menýuny giňelt" : "Menýuny ýygna"}
          aria-label={collapsed ? "Menýuny giňelt" : "Menýuny ýygna"}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
        <div className="min-w-0 flex items-center gap-2 text-sm">
          <span className="font-semibold truncate">{title}</span>
          {role === "guest" && (
            <span className="text-xs text-muted-foreground whitespace-nowrap">· Myhman tertibi</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          title={theme === "dark" ? "Açyk reňk" : "Goýy reňk"}
          aria-label="Reňk tertibini üýtget"
        >
          {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>

        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="relative gap-2 h-9 px-3 whitespace-nowrap"
              aria-label="Bildirişler we ýatlatmalar"
            >
              <Bell className="size-4" />
              <span className="text-xs font-medium">Bildirişler</span>
              {totalUnread > 0 && (
                <span className="ml-0.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold tabular-nums">
                  {totalUnread}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96 p-0 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <Megaphone className="size-4 text-primary" />
                <span className="text-sm font-semibold">Bildirişler we Wagt ýatlatmalary</span>
              </div>
              {totalUnread > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs text-primary hover:underline flex items-center gap-1"
                >
                  <CheckCheck className="size-3.5" /> Ählisini okadym
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-border">
              {liveAlerts.length > 0 && (
                <div className="bg-emerald-500/5">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-border/60">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <Timer className="size-3.5" /> Wagt ýatlatmalary ({liveAlerts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearLiveAlerts();
                        setLiveAlerts([]);
                      }}
                      className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1"
                    >
                      <Trash2 className="size-3" /> Arassala
                    </button>
                  </div>
                  <div className="divide-y divide-border/60">
                    {liveAlerts.slice(0, 6).map((al) => (
                      <Link
                        key={al.id}
                        to={al.href}
                        onClick={() => {
                          setLiveAlerts(markLiveAlertRead(al.id));
                          setOpen(false);
                        }}
                        className={cn(
                          "block px-4 py-2.5 hover:bg-muted/50 transition-colors",
                          !al.read && "bg-primary/8",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold flex items-center gap-1.5 min-w-0 truncate">
                            {!al.read && <span className="size-2 rounded-full bg-amber-500 shrink-0" />}
                            <span className="truncate">{al.title}</span>
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                            {new Date(al.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{al.description}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {announcements.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  Entek bildiriş ýok
                </div>
              ) : (
                announcements.map((a) => {
                  const isUnread = !readIds.includes(a.id);
                  return (
                    <Link
                      key={a.id}
                      to="/announcements"
                      onClick={() => {
                        markOneRead(a.id);
                        setOpen(false);
                      }}
                      className={cn(
                        "block px-4 py-3 hover:bg-muted/50 transition-colors",
                        isUnread && "bg-primary/5",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-medium text-sm leading-snug flex items-center gap-2 min-w-0">
                          {isUnread && <span className="size-2 rounded-full bg-primary shrink-0" />}
                          <span className="truncate">{a.title}</span>
                        </div>
                        {a.priority === "urgent" && (
                          <span className="text-[11px] font-semibold text-destructive shrink-0">
                            Gyssagly
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{a.content}</p>
                      {(a.match_date || a.venue) && (
                        <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted-foreground">
                          {a.match_date && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <CalendarDays className="size-3" /> {a.match_date}
                            </span>
                          )}
                          {a.venue && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="size-3" /> {a.venue}
                            </span>
                          )}
                        </div>
                      )}
                    </Link>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between">
              <Link
                to="/announcements"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Ähli bildirişleri gör →
              </Link>
              {role === "admin" && (
                <Link
                  to="/announcements"
                  onClick={() => setOpen(false)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  + Täze bildiriş
                </Link>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
