import { useCallback, useEffect, useMemo, useState } from "react";
import { db } from "./db";
import { DEFAULT_SEASONS } from "./sports";

export type SeasonRecord = {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  status: "active" | "completed";
  is_current: boolean;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
};

export function useSeasons() {
  const [seasons, setSeasons] = useState<SeasonRecord[]>([]);
  const [settingsSeason, setSettingsSeason] = useState<string>("2025/2026");
  const [matchSeasons, setMatchSeasons] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [sRes, cfgRes, mRes] = await Promise.all([
      (db as any).from("seasons").select("*").order("name", { ascending: false }),
      (db as any).from("app_settings").select("season").limit(1).maybeSingle(),
      (db as any).from("matches").select("season"),
    ]);

    const rows = ((sRes?.data ?? []) as SeasonRecord[]).map((r) => ({
      ...r,
      is_current: Boolean(r.is_current),
      status: (r.status === "completed" ? "completed" : "active") as "active" | "completed",
    }));
    setSeasons(rows);

    if (cfgRes?.data?.season) {
      setSettingsSeason(String(cfgRes.data.season));
    }
    const extraMatches = Array.from(
      new Set(((mRes?.data ?? []) as Array<{ season?: string | null }>).map((x) => x.season).filter(Boolean) as string[]),
    );
    setMatchSeasons(extraMatches);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
    return db.subscribe(["seasons", "app_settings", "matches"], () => {
      void reload();
    });
  }, [reload]);

  const currentSeason = useMemo(() => {
    const flagged = seasons.find((s) => s.is_current)?.name;
    return flagged || settingsSeason || seasons[0]?.name || DEFAULT_SEASONS[0];
  }, [seasons, settingsSeason]);

  const seasonNames = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const add = (val?: string | null) => {
      const s = val?.trim();
      if (!s || seen.has(s)) return;
      seen.add(s);
      ordered.push(s);
    };

    // Put current season first, then all DB seasons sorted descending, then match/default seasons
    add(currentSeason);
    const sortedDb = [...seasons].sort((a, b) => b.name.localeCompare(a.name));
    for (const s of sortedDb) add(s.name);
    for (const m of matchSeasons) add(m);
    if (ordered.length === 0) {
      for (const d of DEFAULT_SEASONS) add(d);
    }
    return ordered;
  }, [seasons, matchSeasons, currentSeason]);

  return { seasons, seasonNames, currentSeason, loading, reload };
}
