import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { SPORT_LABELS, getMatchSportLabel } from "@/lib/sports";
import {
  getWatchedReminders,
  parseEventTimestamp,
  toggleWatchedReminder,
} from "@/lib/countdown-alerts";
import { ConfettiBurst } from "@/components/confetti-burst";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Bell,
  BellRing,
  CalendarClock,
  Clock,
  MapPin,
  ArrowUpRight,
  PartyPopper,
  Timer,
  Flame,
} from "lucide-react";

export interface CountdownEventItem {
  id: string;
  kind: "match" | "competition";
  title: string;
  sport?: string | null;
  sportLabel?: string | null;
  venue?: string | null;
  match_date: string;
  match_time?: string | null;
  status?: string | null;
  holidayLabel?: string | null;
  targetMs: number;
}

interface CountdownWidgetProps {
  matches: Array<{
    id: string;
    sport: string;
    status: string;
    match_date: string;
    match_time?: string | null;
    venue?: string | null;
    team1_id?: string | null;
    team2_id?: string | null;
    player1_id?: string | null;
    player2_id?: string | null;
    details?: any;
  }>;
  announcements?: Array<{
    id: string;
    title: string;
    sport?: string | null;
    match_date?: string | null;
    venue?: string | null;
  }>;
  resolveMatchTitle: (m: any) => string;
  sportFilter?: string;
  compact?: boolean;
}

function splitRemaining(ms: number) {
  const safe = Math.max(0, ms);
  const totalSec = Math.floor(safe / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

function formatShortRemaining(ms: number, status?: string | null): string {
  if (status === "ongoing") return "Dowam edýär";
  if (ms <= 0) return ms > -3600_000 ? "Wagt dolandy!" : "Wagty ýetdi";
  const { days, hours, minutes, seconds } = splitRemaining(ms);
  if (days > 0) return `${days}g ${hours}sag`;
  if (hours > 0) return `${hours}sag ${minutes}min`;
  if (minutes > 0) return `${minutes} min`;
  return `${seconds} sek`;
}

function getUrgencyBadge(ms: number, status?: string | null): {
  label: string;
  tone: "live" | "urgent" | "today" | "soon" | "planned";
} {
  if (status === "ongoing") return { label: "Häzir dowam edýär", tone: "live" };
  if (ms <= 0) return { label: ms > -3600_000 ? "Wagt dolandy!" : "Wagty ýetdi", tone: "urgent" };
  const hours = ms / 3600_000;
  if (hours <= 2) return { label: "Tiz başlanýar!", tone: "urgent" };
  if (hours <= 24) return { label: "24 sagat içinde", tone: "today" };
  if (hours <= 48) return { label: "Ertir", tone: "soon" };
  return { label: "Meýilleşdirilen", tone: "planned" };
}

export function UpcomingCountdownWidget({
  matches,
  announcements = [],
  resolveMatchTitle,
  sportFilter = "all",
  compact = false,
}: CountdownWidgetProps) {
  const [now, setNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reminders, setReminders] = useState<string[]>(() => getWatchedReminders());
  const [burstKey, setBurstKey] = useState(0);
  const prevActiveRemainingRef = useRef<{ id: string; ms: number } | null>(null);
  const celebratedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    const onSync = () => setReminders(getWatchedReminders());
    const onCompleted = (e: Event) => {
      const detail = (e as CustomEvent<{ eventId?: string }>).detail;
      if (detail?.eventId) {
        celebratedIdsRef.current.add(detail.eventId);
      }
      setBurstKey((k) => k + 1);
    };
    window.addEventListener("sport:reminders-changed", onSync);
    window.addEventListener("sport:countdown-completed", onCompleted);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("sport:reminders-changed", onSync);
      window.removeEventListener("sport:countdown-completed", onCompleted);
    };
  }, []);

  const events = useMemo<CountdownEventItem[]>(() => {
    const list: CountdownEventItem[] = [];

    for (const m of matches) {
      if (m.status === "completed" || m.status === "cancelled") continue;
      if (sportFilter !== "all" && m.sport !== sportFilter) continue;
      const ts = parseEventTimestamp(m.match_date, m.match_time);
      if (ts === null) continue;
      list.push({
        id: `m:${m.id}`,
        kind: "match",
        title: resolveMatchTitle(m),
        sport: m.sport,
        sportLabel: getMatchSportLabel(m),
        venue: m.venue,
        match_date: m.match_date,
        match_time: m.match_time?.slice(0, 5) || "15:00",
        status: m.status,
        holidayLabel:
          m.details?.stage === "holiday" ? String(m.details?.holiday_name || "Baýramçylyk oýny") : null,
        targetMs: ts,
      });
    }

    for (const a of announcements) {
      if (!a.match_date) continue;
      if (sportFilter !== "all" && a.sport && a.sport !== sportFilter) continue;
      const ts = parseEventTimestamp(a.match_date, "15:00");
      if (ts === null) continue;
      if (ts < now - 12 * 3600_000) continue;
      list.push({
        id: `a:${a.id}`,
        kind: "competition",
        title: a.title,
        sport: a.sport,
        sportLabel: a.sport ? SPORT_LABELS[a.sport] ?? a.sport : null,
        venue: a.venue,
        match_date: a.match_date,
        match_time: "15:00",
        status: "planned",
        targetMs: ts,
      });
    }

    // Order: ongoing first, then future closest ascending, then overdue planned
    return list.sort((a, b) => {
      const aOngoing = a.status === "ongoing" ? 0 : 1;
      const bOngoing = b.status === "ongoing" ? 0 : 1;
      if (aOngoing !== bOngoing) return aOngoing - bOngoing;

      const aFuture = a.targetMs >= now ? 0 : 1;
      const bFuture = b.targetMs >= now ? 0 : 1;
      if (aFuture !== bFuture) return aFuture - bFuture;

      return a.targetMs - b.targetMs;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, announcements, sportFilter, Math.floor(now / 60000)]);

  const activeEvent = useMemo(() => {
    if (events.length === 0) return null;
    if (selectedId) {
      const found = events.find((e) => e.id === selectedId);
      if (found) return found;
    }
    return events[0];
  }, [events, selectedId]);

  const activeRemainingMs = activeEvent ? activeEvent.targetMs - now : 0;

  useEffect(() => {
    if (!activeEvent) return;
    const prev = prevActiveRemainingRef.current;
    prevActiveRemainingRef.current = { id: activeEvent.id, ms: activeRemainingMs };

    const crossedZero =
      prev && prev.id === activeEvent.id && prev.ms > 0 && activeRemainingMs <= 0;
    const withinFirstMinute =
      activeRemainingMs <= 0 &&
      activeRemainingMs > -60_000 &&
      !celebratedIdsRef.current.has(activeEvent.id);

    if (crossedZero || withinFirstMinute) {
      celebratedIdsRef.current.add(activeEvent.id);
      setBurstKey((k) => k + 1);
    }
  }, [activeEvent, activeRemainingMs]);

  const handleToggleReminder = async (ev: CountdownEventItem) => {
    const { next, added } = toggleWatchedReminder(ev.id);
    setReminders(next);
    if (added) {
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        try {
          await Notification.requestPermission();
        } catch {
          /* ignore */
        }
      }
      toast.success(`Ýatlatma goşuldy: ${ev.title}`, {
        description: `${ev.match_date} · ${ev.match_time ?? "15:00"} — wagt dolanda habar berler.`,
      });
    } else {
      toast("Wagt ýatlatmasy öçürildi");
    }
  };

  if (events.length === 0 || !activeEvent) {
    return (
      <section className="rounded-2xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
            <CalendarClock className="size-5" />
          </div>
          <div>
            <h2 className="font-bold text-base">Wagt ýatlatmasy (Countdown)</h2>
            <p className="text-xs text-muted-foreground">
              Häzirlikçe öňde meýilleşdirilen bäsleşik ýa-da oýun ýok.
            </p>
          </div>
        </div>
        <Link
          to="/schedule"
          className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
        >
          Oýun tertibini aç <ArrowUpRight className="size-3.5" />
        </Link>
      </section>
    );
  }

  const remainingMs = activeRemainingMs;
  const parts = splitRemaining(remainingMs);
  const urgency = getUrgencyBadge(remainingMs, activeEvent.status);
  const isReminded = reminders.includes(activeEvent.id);
  const justCompleted = remainingMs <= 0 && remainingMs > -3600_000;
  const finalMinutePulse = remainingMs > 0 && remainingMs <= 60_000;
  const shouldPulse = justCompleted || activeEvent.status === "ongoing" || urgency.tone === "urgent";

  const timeBlocks = [
    { label: "Gün", val: String(parts.days).padStart(2, "0") },
    { label: "Sagat", val: String(parts.hours).padStart(2, "0") },
    { label: "Minut", val: String(parts.minutes).padStart(2, "0") },
    { label: "Sekunt", val: String(parts.seconds).padStart(2, "0") },
  ];

  return (
    <section
      className={cn(
        "rounded-2xl border bg-card overflow-hidden shadow-sm transition-shadow duration-500",
        shouldPulse
          ? "border-[#E5B94E]/60 shadow-[0_0_24px_-6px_rgba(16,185,129,0.45)]"
          : "border-emerald-700/30",
      )}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Hero Emerald Countdown Panel */}
        <div className="lg:col-span-7 bg-gradient-to-br from-[#023D2D] via-[#034e39] to-[#047857] text-[#FFF6DC] p-5 sm:p-6 flex flex-col justify-between gap-5 relative overflow-hidden">
          <ConfettiBurst triggerKey={burstKey} mode="contained" particleCount={72} />

          {/* Smooth ambient pulse aura */}
          <motion.div
            aria-hidden="true"
            animate={
              shouldPulse
                ? { scale: [1, 1.18, 1], opacity: [0.16, 0.34, 0.16] }
                : { scale: [1, 1.06, 1], opacity: [0.14, 0.22, 0.14] }
            }
            transition={{
              duration: shouldPulse ? 2.2 : 4.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="pointer-events-none absolute -right-14 -top-14 size-56 rounded-full bg-[#E5B94E]/25 blur-2xl"
          />
          {shouldPulse && (
            <motion.div
              aria-hidden="true"
              animate={{ scale: [0.95, 1.12, 0.95], opacity: [0.1, 0.26, 0.1] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute -left-16 -bottom-16 size-52 rounded-full bg-emerald-400/20 blur-2xl"
            />
          )}

          <div className="relative z-10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E5B94E]">
                  <Timer className="size-3.5" />
                  Wagt ýatlatmasy
                </span>
                {activeEvent.sportLabel && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-emerald-100 border border-white/15">
                    {activeEvent.sportLabel}
                  </span>
                )}
                {activeEvent.holidayLabel && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E5B94E]/20 text-[#FFF6DC] border border-[#E5B94E]/45 inline-flex items-center gap-1">
                    <PartyPopper className="size-3 text-[#E5B94E]" />
                    {activeEvent.holidayLabel}
                  </span>
                )}
                <motion.span
                  animate={
                    shouldPulse
                      ? { scale: [1, 1.04, 1], opacity: [0.92, 1, 0.92] }
                      : undefined
                  }
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  className={cn(
                    "text-[11px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1",
                    urgency.tone === "live" && "bg-emerald-400/25 text-emerald-100 border border-emerald-300/40",
                    urgency.tone === "urgent" && "bg-[#E5B94E] text-[#023D2D]",
                    urgency.tone === "today" && "bg-amber-400/25 text-amber-100 border border-amber-300/40",
                    (urgency.tone === "soon" || urgency.tone === "planned") &&
                      "bg-white/10 text-emerald-100 border border-white/15",
                  )}
                >
                  {(urgency.tone === "urgent" || urgency.tone === "live") && <Flame className="size-3" />}
                  {urgency.label}
                </motion.span>
              </div>

              <div className="flex items-center gap-1.5">
                {justCompleted && (
                  <button
                    type="button"
                    onClick={() => setBurstKey((k) => k + 1)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border bg-white/10 text-[#E5B94E] border-[#E5B94E]/40 hover:bg-white/20 transition-colors"
                    title="Baýramçylyk konfettisini täzeden görkez"
                  >
                    <PartyPopper className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleReminder(activeEvent)}
                  className={cn(
                    "inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition-colors",
                    isReminded
                      ? "bg-[#E5B94E] text-[#023D2D] border-[#E5B94E]"
                      : "bg-white/10 text-[#FFF6DC] border-white/20 hover:bg-white/20",
                  )}
                  title={isReminded ? "Ýatlatmany öçür" : "Ýatlatma goş"}
                >
                  {isReminded ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
                  <span className="hidden sm:inline">{isReminded ? "Ýatlatma açyk" : "Ýatlat"}</span>
                </button>
              </div>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-white">
                {activeEvent.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100/85">
                <span className="inline-flex items-center gap-1 font-mono">
                  <CalendarClock className="size-3.5 text-[#E5B94E]" />
                  {activeEvent.match_date} · {activeEvent.match_time ?? "15:00"}
                </span>
                {activeEvent.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 text-[#E5B94E]" />
                    {activeEvent.venue}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 4-column Countdown Digits */}
          <div className="relative z-10">
            {activeEvent.status === "ongoing" ? (
              <motion.div
                animate={{ boxShadow: ["0 0 0 0 rgba(52,211,153,0.18)", "0 0 0 6px rgba(52,211,153,0)", "0 0 0 0 rgba(52,211,153,0)"] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
                className="rounded-xl bg-black/25 border border-emerald-300/40 px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-100">
                  <span className="size-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  Bu oýun häzirki wagtda dowam edýär
                </div>
                <Link to="/results" className="text-xs font-bold text-[#E5B94E] hover:underline shrink-0">
                  Netije giriz →
                </Link>
              </motion.div>
            ) : remainingMs <= 0 ? (
              <motion.div
                initial={{ scale: 0.96, opacity: 0.85 }}
                animate={{
                  scale: [1, 1.015, 1],
                  opacity: 1,
                  boxShadow: [
                    "0 0 0 0 rgba(229,185,78,0.4)",
                    "0 0 0 10px rgba(229,185,78,0)",
                    "0 0 0 0 rgba(229,185,78,0)",
                  ],
                }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
                className="rounded-xl bg-black/30 border border-[#E5B94E]/70 px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-sm font-semibold text-[#FFF6DC]">
                  <span className="size-2.5 rounded-full bg-[#E5B94E] animate-ping shrink-0" />
                  <span>
                    {justCompleted
                      ? "Wagt dolandy! Oýun häzir başlanýar"
                      : "Bellenilen wagt ýetdi · Netije garaşylýar"}
                  </span>
                </div>
                <Link to="/schedule" className="text-xs font-bold text-[#E5B94E] hover:underline shrink-0">
                  Tertibe geç →
                </Link>
              </motion.div>
            ) : (
              <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                {timeBlocks.map((b) => (
                  <motion.div
                    key={b.label}
                    animate={
                      finalMinutePulse
                        ? {
                            scale: [1, 1.03, 1],
                            borderColor: [
                              "rgba(255,255,255,0.2)",
                              "rgba(229,185,78,0.65)",
                              "rgba(255,255,255,0.2)",
                            ],
                          }
                        : undefined
                    }
                    transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}
                    className="rounded-xl bg-black/25 border border-white/15 px-2 py-2.5 sm:py-3 text-center backdrop-blur-sm"
                  >
                    <div className="font-mono font-bold text-2xl sm:text-3xl leading-none tabular-nums text-white">
                      {b.val}
                    </div>
                    <div className="mt-1.5 text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-emerald-100/80">
                      {b.label}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Queue List */}
        <div className="lg:col-span-5 p-5 flex flex-col justify-between gap-3 bg-card">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Clock className="size-4 text-primary" />
              Golaýlaşýan bäsleşikler ({events.length})
            </h3>
            <Link
              to="/schedule"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
            >
              Tertip <ArrowUpRight className="size-3.5" />
            </Link>
          </div>

          <div className="space-y-2">
            {events.slice(0, compact ? 3 : 4).map((ev) => {
              const isSelected = ev.id === activeEvent.id;
              const diff = ev.targetMs - now;
              const badgeText = formatShortRemaining(diff, ev.status);
              const watched = reminders.includes(ev.id);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedId(ev.id)}
                  className={cn(
                    "w-full text-left rounded-xl border px-3 py-2.5 transition-colors flex items-center justify-between gap-3",
                    isSelected
                      ? "border-primary/50 bg-primary/8"
                      : "border-border/80 hover:bg-muted/50",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {watched && <BellRing className="size-3 text-primary shrink-0" />}
                      <span className="text-xs font-semibold truncate text-foreground">
                        {ev.title}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground truncate">
                      {ev.kind === "competition" ? "Bildiriş · " : ""}
                      {ev.sportLabel ? `${ev.sportLabel} · ` : ""}
                      {ev.match_date} {ev.match_time ?? ""}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "text-[11px] font-mono font-bold px-2 py-0.5 rounded-md shrink-0 tabular-nums",
                      ev.status === "ongoing" || (diff <= 24 * 3600_000)
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-primary/10 text-primary",
                    )}
                  >
                    {badgeText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
