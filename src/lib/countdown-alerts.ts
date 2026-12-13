export const REMINDERS_KEY = "sport_countdown_reminders_v1";
export const LIVE_ALERTS_KEY = "sport_live_match_alerts_v1";
export const FIRED_THRESHOLDS_KEY = "sport_fired_alert_thresholds_v1";

export interface LiveMatchAlert {
  id: string;
  eventId: string;
  kind: "completed" | "soon_15m" | "soon_60m" | "watched_24h" | "new_match" | "live_now";
  title: string;
  description: string;
  createdAt: number;
  read: boolean;
  href: string;
}

export function parseEventTimestamp(dateStr: string, timeStr?: string | null): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return null;
  const cleanTime = timeStr && /^\d{1,2}:\d{2}/.test(timeStr.trim()) ? timeStr.trim().slice(0, 5) : "15:00";
  const [hh, mm] = cleanTime.split(":");
  const isoLocal = `${dateStr.trim()}T${hh.padStart(2, "0")}:${mm.padStart(2, "0")}:00`;
  const ts = new Date(isoLocal).getTime();
  return Number.isFinite(ts) ? ts : null;
}

export function getWatchedReminders(): string[] {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setWatchedReminders(ids: string[]): void {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("sport:reminders-changed", { detail: ids }));
}

export function toggleWatchedReminder(id: string): { next: string[]; added: boolean } {
  const current = getWatchedReminders();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [...current, id];
  setWatchedReminders(next);
  return { next, added: !exists };
}

export function getLiveMatchAlerts(): LiveMatchAlert[] {
  try {
    const raw = localStorage.getItem(LIVE_ALERTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushLiveMatchAlert(alert: Omit<LiveMatchAlert, "createdAt" | "read">): LiveMatchAlert[] {
  const current = getLiveMatchAlerts();
  // Deduplicate by alert id
  if (current.some((a) => a.id === alert.id)) return current;
  const next: LiveMatchAlert[] = [
    { ...alert, createdAt: Date.now(), read: false },
    ...current,
  ].slice(0, 20);
  try {
    localStorage.setItem(LIVE_ALERTS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("sport:alerts-updated", { detail: next }));
  return next;
}

export function markAllLiveAlertsRead(): LiveMatchAlert[] {
  const next = getLiveMatchAlerts().map((a) => ({ ...a, read: true }));
  try {
    localStorage.setItem(LIVE_ALERTS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("sport:alerts-updated", { detail: next }));
  return next;
}

export function markLiveAlertRead(id: string): LiveMatchAlert[] {
  const next = getLiveMatchAlerts().map((a) => (a.id === id ? { ...a, read: true } : a));
  try {
    localStorage.setItem(LIVE_ALERTS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("sport:alerts-updated", { detail: next }));
  return next;
}

export function clearLiveAlerts(): void {
  try {
    localStorage.removeItem(LIVE_ALERTS_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("sport:alerts-updated", { detail: [] }));
}

export function hasThresholdFired(key: string): boolean {
  try {
    const raw = sessionStorage.getItem(FIRED_THRESHOLDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) && parsed.includes(key);
  } catch {
    return false;
  }
}

export function markThresholdFired(key: string): void {
  try {
    const raw = sessionStorage.getItem(FIRED_THRESHOLDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const arr = Array.isArray(parsed) ? parsed : [];
    if (!arr.includes(key)) {
      arr.push(key);
      sessionStorage.setItem(FIRED_THRESHOLDS_KEY, JSON.stringify(arr.slice(-150)));
    }
  } catch {
    /* ignore */
  }
}

export function sendBrowserNotification(title: string, body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, {
      body,
      icon: "/sport-logo.svg",
    });
  } catch {
    /* ignore */
  }
}
