import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "@/lib/db";
import { apiFetch } from "@/lib/session-token";
import { SPORT_LABELS } from "@/lib/sports";
import {
  getWatchedReminders,
  hasThresholdFired,
  markThresholdFired,
  parseEventTimestamp,
  pushLiveMatchAlert,
  sendBrowserNotification,
} from "@/lib/countdown-alerts";
import { ConfettiBurst } from "@/components/confetti-burst";
import { toast } from "sonner";

type MatchLite = {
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
};

type AnnLite = {
  id: string;
  title: string;
  sport?: string | null;
  match_date?: string | null;
  venue?: string | null;
  priority?: string | null;
};

export function MatchAlertsMonitor() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState<MatchLite[]>([]);
  const [announcements, setAnnouncements] = useState<AnnLite[]>([]);
  const [teamMap, setTeamMap] = useState<Record<string, string>>({});
  const [indMap, setIndMap] = useState<Record<string, string>>({});
  const [reminders, setReminders] = useState<string[]>(() => getWatchedReminders());
  const [confettiTick, setConfettiTick] = useState(0);

  const initializedRef = useRef(false);
  const seenMatchIdsRef = useRef<Set<string>>(new Set());
  const seenMatchStatusRef = useRef<Map<string, string>>(new Map());
  const seenAnnIdsRef = useRef<Set<string>>(new Set());
  const prevRemainingRef = useRef<Map<string, number>>(new Map());

  const resolveMatchTitle = (
    m: MatchLite,
    tMap: Record<string, string>,
    iMap: Record<string, string>,
  ) => {
    const side = (s: 1 | 2) => {
      const tid = s === 1 ? m.team1_id : m.team2_id;
      const pid = s === 1 ? m.player1_id : m.player2_id;
      const board = s === 1 ? m.details?.player1_name : m.details?.player2_name;
      if (tid) {
        const base = tMap[tid] ?? "Komanda";
        return board ? `${base} (${board})` : base;
      }
      if (pid) return iMap[pid] ?? "Oýunçy";
      return "Garaşylýar";
    };
    return `${side(1)} vs ${side(2)}`;
  };

  async function syncData() {
    try {
      const [mRes, tRes, iRes, aRes] = await Promise.all([
        db
          .from("matches")
          .select("id,sport,status,match_date,match_time,venue,team1_id,team2_id,player1_id,player2_id,details")
          .order("match_date", { ascending: true }),
        db.from("teams").select("id,name"),
        db.from("individual_registrations").select("id,full_name"),
        apiFetch("/api/announcements")
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
      ]);

      const nextMatches = (mRes.data ?? []) as MatchLite[];
      const nextTeams: Record<string, string> = Object.fromEntries(
        ((tRes.data ?? []) as Array<{ id: string; name: string }>).map((t) => [t.id, t.name]),
      );
      const nextInds: Record<string, string> = Object.fromEntries(
        ((iRes.data ?? []) as Array<{ id: string; full_name: string }>).map((p) => [p.id, p.full_name]),
      );
      const nextAnns = (aRes?.data ?? []) as AnnLite[];

      if (initializedRef.current) {
        // Real-time SSE notifications for newly created or started matches
        for (const m of nextMatches) {
          const prevKnown = seenMatchIdsRef.current.has(m.id);
          const prevStatus = seenMatchStatusRef.current.get(m.id);
          const title = resolveMatchTitle(m, nextTeams, nextInds);
          const sportName = SPORT_LABELS[m.sport] ?? m.sport;

          if (!prevKnown && (m.status === "planned" || m.status === "ongoing")) {
            const desc = `${sportName} · ${m.match_date} ${m.match_time?.slice(0, 5) ?? ""}${m.venue ? ` · ${m.venue}` : ""}`;
            toast.info(`Täze oýun goşuldy: ${title}`, {
              description: desc,
              action: {
                label: "Tertibi gör",
                onClick: () => navigate("/schedule"),
              },
            });
            pushLiveMatchAlert({
              id: `new:${m.id}`,
              eventId: `m:${m.id}`,
              kind: "new_match",
              title: `Täze oýun: ${title}`,
              description: desc,
              href: "/schedule",
            });
          } else if (prevStatus && prevStatus !== "ongoing" && m.status === "ongoing") {
            const desc = `${sportName} · ${m.venue ?? "Sport zaly"}`;
            toast.success(`Oýun başlandy: ${title}`, {
              description: desc,
              action: {
                label: "Netijeler",
                onClick: () => navigate("/results"),
              },
            });
            pushLiveMatchAlert({
              id: `live:${m.id}`,
              eventId: `m:${m.id}`,
              kind: "live_now",
              title: `Häzir dowam edýär: ${title}`,
              description: desc,
              href: "/results",
            });
          }
        }

        // Real-time SSE notifications for newly posted announcements
        for (const a of nextAnns) {
          if (!seenAnnIdsRef.current.has(a.id)) {
            toast.info(`Täze bildiriş: ${a.title}`, {
              description: a.venue ? `${a.match_date ?? ""} · ${a.venue}` : a.match_date ?? undefined,
              action: {
                label: "Oka",
                onClick: () => navigate("/announcements"),
              },
            });
          }
        }
      } else {
        initializedRef.current = true;
      }

      seenMatchIdsRef.current = new Set(nextMatches.map((m) => m.id));
      seenMatchStatusRef.current = new Map(nextMatches.map((m) => [m.id, m.status]));
      seenAnnIdsRef.current = new Set(nextAnns.map((a) => a.id));

      setMatches(nextMatches);
      setTeamMap(nextTeams);
      setIndMap(nextInds);
      setAnnouncements(nextAnns);
    } catch {
      /* ignore transient fetch errors */
    }
  }

  useEffect(() => {
    syncData();
    const offDb = db.subscribe(["matches", "announcements", "teams", "individual_registrations"], () => {
      syncData();
    });
    const onReminders = () => setReminders(getWatchedReminders());
    window.addEventListener("sport:reminders-changed", onReminders);
    return () => {
      offDb();
      window.removeEventListener("sport:reminders-changed", onReminders);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upcomingEvents = useMemo(() => {
    const out: Array<{
      eventId: string;
      title: string;
      sport?: string | null;
      match_date: string;
      match_time: string;
      venue?: string | null;
      status?: string | null;
      targetMs: number;
    }> = [];

    for (const m of matches) {
      if (m.status === "completed" || m.status === "cancelled") continue;
      const ts = parseEventTimestamp(m.match_date, m.match_time);
      if (ts === null) continue;
      out.push({
        eventId: `m:${m.id}`,
        title: resolveMatchTitle(m, teamMap, indMap),
        sport: m.sport,
        match_date: m.match_date,
        match_time: m.match_time?.slice(0, 5) || "15:00",
        venue: m.venue,
        status: m.status,
        targetMs: ts,
      });
    }

    for (const a of announcements) {
      if (!a.match_date) continue;
      const ts = parseEventTimestamp(a.match_date, "15:00");
      if (ts === null) continue;
      out.push({
        eventId: `a:${a.id}`,
        title: a.title,
        sport: a.sport,
        match_date: a.match_date,
        match_time: "15:00",
        venue: a.venue,
        status: "planned",
        targetMs: ts,
      });
    }

    return out;
  }, [matches, announcements, teamMap, indMap]);

  // 1-second real-time countdown completion & approaching match alerts watcher
  useEffect(() => {
    const checkTimers = () => {
      const now = Date.now();
      for (const ev of upcomingEvents) {
        const diff = ev.targetMs - now;
        const prevDiff = prevRemainingRef.current.get(ev.eventId);
        prevRemainingRef.current.set(ev.eventId, diff);

        const sportName = ev.sport && SPORT_LABELS[ev.sport] ? SPORT_LABELS[ev.sport] : "Sport";
        const metaDesc = `${sportName} · ${ev.match_date} ${ev.match_time}${ev.venue ? ` · ${ev.venue}` : ""}`;
        const isWatched = reminders.includes(ev.eventId);

        // 1. Live countdown completion (crossed from > 0 to <= 0)
        if (prevDiff !== undefined && prevDiff > 0 && diff <= 0) {
          const key = `done:${ev.eventId}:${ev.targetMs}`;
          if (!hasThresholdFired(key)) {
            markThresholdFired(key);
            setConfettiTick((t) => t + 1);
            window.dispatchEvent(
              new CustomEvent("sport:countdown-completed", {
                detail: { eventId: ev.eventId, title: ev.title },
              }),
            );
            toast.warning(`Wagt dolandy! "${ev.title}" başlanýar!`, {
              description: metaDesc,
              duration: 12000,
              action: {
                label: "Oýun tertibi",
                onClick: () => navigate("/schedule"),
              },
            });
            sendBrowserNotification(`Wagt dolandy: ${ev.title}`, metaDesc);
            pushLiveMatchAlert({
              id: key,
              eventId: ev.eventId,
              kind: "completed",
              title: `Wagt dolandy: ${ev.title}`,
              description: `${metaDesc} — oýny başlap ýa-da netijesini girizip bilersiňiz.`,
              href: "/schedule",
            });
          }
          continue;
        }

        // 2. Approaching match alerts (<= 15m, <= 60m, or watched <= 24h)
        if (diff > 0 && diff <= 15 * 60_000) {
          const key = `15m:${ev.eventId}:${ev.targetMs}`;
          if (!hasThresholdFired(key)) {
            markThresholdFired(key);
            const mins = Math.max(1, Math.ceil(diff / 60_000));
            toast.warning(`Tiz başlanýar (${mins} min galdy): ${ev.title}`, {
              description: metaDesc,
              duration: 9000,
              action: {
                label: "Gör",
                onClick: () => navigate("/schedule"),
              },
            });
            sendBrowserNotification(`Tiz başlanýar (${mins} min)`, `${ev.title} — ${metaDesc}`);
            pushLiveMatchAlert({
              id: key,
              eventId: ev.eventId,
              kind: "soon_15m",
              title: `${mins} minutdan başlanýar: ${ev.title}`,
              description: metaDesc,
              href: "/schedule",
            });
          }
        } else if (diff > 15 * 60_000 && diff <= 60 * 60_000) {
          const key = `60m:${ev.eventId}:${ev.targetMs}`;
          if (!hasThresholdFired(key)) {
            markThresholdFired(key);
            const mins = Math.max(1, Math.round(diff / 60_000));
            toast.info(`Golaýlaşýan oýun (${mins} min galdy): ${ev.title}`, {
              description: metaDesc,
              duration: 7000,
              action: {
                label: "Tertip",
                onClick: () => navigate("/schedule"),
              },
            });
            if (isWatched) {
              sendBrowserNotification(`1 sagatdan az galdy`, `${ev.title} — ${metaDesc}`);
            }
            pushLiveMatchAlert({
              id: key,
              eventId: ev.eventId,
              kind: "soon_60m",
              title: `${mins} min galdy: ${ev.title}`,
              description: metaDesc,
              href: "/schedule",
            });
          }
        } else if (isWatched && diff > 60 * 60_000 && diff <= 24 * 3600_000) {
          const key = `24h:${ev.eventId}:${ev.targetMs}`;
          if (!hasThresholdFired(key)) {
            markThresholdFired(key);
            const hrs = Math.max(1, Math.round(diff / 3600_000));
            toast.info(`Ýatlatma (${hrs} sagat galdy): ${ev.title}`, {
              description: metaDesc,
              duration: 6000,
              action: {
                label: "Gör",
                onClick: () => navigate("/schedule"),
              },
            });
            pushLiveMatchAlert({
              id: key,
              eventId: ev.eventId,
              kind: "watched_24h",
              title: `${hrs} sagat galdy: ${ev.title}`,
              description: metaDesc,
              href: "/schedule",
            });
          }
        }
      }
    };

    checkTimers();
    const timer = window.setInterval(checkTimers, 1000);
    return () => window.clearInterval(timer);
  }, [upcomingEvents, reminders, navigate]);

  return <ConfettiBurst triggerKey={confettiTick} mode="viewport" particleCount={90} />;
}
