import { useState } from "react";
import { SPORT_POSITIONS } from "@/lib/sports";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Award, Plus, Target, Trash2, Users } from "lucide-react";
import type { PlayerMatchStatEntry } from "@/lib/standings";

export type { PlayerMatchStatEntry };

export interface LineupSlot {
  player_id?: string | null;
  player_name: string;
  jersey_number?: number | null;
  position: string;
}

export interface MatchLineups {
  team1: LineupSlot[];
  team2: LineupSlot[];
}

export interface ClubPlayerLite {
  id: string;
  team_id: string;
  full_name: string;
  sport?: string | null;
  position?: string | null;
  jersey_number?: number | null;
}

export interface MatchMvpValue {
  mvp_player_id: string | null;
  mvp_player_name: string;
  mvp_team_id: string | null;
  mvp_note?: string;
}

export function initPlayerStatsFromDetails(details: any): PlayerMatchStatEntry[] {
  if (Array.isArray(details?.player_stats) && details.player_stats.length > 0) {
    return details.player_stats.map((s: any) => ({
      player_id: s.player_id ?? null,
      name: String(s.name ?? ""),
      team_id: s.team_id ?? null,
      goals: Number(s.goals) || 0,
      assists: Number(s.assists) || 0,
      yellow_cards: Number(s.yellow_cards) || 0,
      red_cards: Number(s.red_cards) || 0,
    }));
  }
  if (Array.isArray(details?.scorers) && details.scorers.length > 0) {
    return details.scorers.map((s: any) => ({
      player_id: s.player_id ?? null,
      name: String(s.name ?? ""),
      team_id: s.team_id ?? null,
      goals: Number(s.goals) || 0,
      assists: 0,
      yellow_cards: 0,
      red_cards: 0,
    }));
  }
  return [];
}

export function buildScorersFromPlayerStats(stats: PlayerMatchStatEntry[]) {
  return stats
    .filter((s) => s.name.trim() && (s.goals ?? 0) > 0 && s.team_id)
    .map((s) => ({
      player_id: s.player_id ?? null,
      name: s.name.trim(),
      team_id: s.team_id as string,
      goals: Math.max(0, Number(s.goals) || 0),
    }));
}

export function MatchPlayerStatsEditor({
  sport,
  team1Id,
  team2Id,
  team1Name,
  team2Name,
  clubPlayers,
  value,
  onChange,
}: {
  sport: string;
  team1Id: string | null;
  team2Id: string | null;
  team1Name: string;
  team2Name: string;
  clubPlayers: ClubPlayerLite[];
  value: PlayerMatchStatEntry[];
  onChange: (next: PlayerMatchStatEntry[]) => void;
}) {
  const rosterFor = (tid: string | null) => {
    if (!tid) return [];
    const exact = clubPlayers.filter((p) => p.team_id === tid && (!p.sport || p.sport === sport));
    return exact.length > 0 ? exact : clubPlayers.filter((p) => p.team_id === tid);
  };

  const r1 = rosterFor(team1Id);
  const r2 = rosterFor(team2Id);

  const addRow = (defaultTeamId: string | null) => {
    const first = defaultTeamId ? rosterFor(defaultTeamId)[0] : undefined;
    onChange([
      ...value,
      {
        player_id: first?.id ?? null,
        name: first?.full_name ?? "",
        team_id: defaultTeamId,
        goals: 0,
        assists: 0,
        yellow_cards: 0,
        red_cards: 0,
      },
    ]);
  };

  const addFromRosters = () => {
    const existingKeys = new Set(
      value.map((v) => `${v.team_id ?? ""}::${v.player_id || v.name.trim().toLowerCase()}`),
    );
    const additions: PlayerMatchStatEntry[] = [];
    for (const p of [...r1, ...r2]) {
      const k1 = `${p.team_id}::${p.id}`;
      const k2 = `${p.team_id}::${p.full_name.trim().toLowerCase()}`;
      if (existingKeys.has(k1) || existingKeys.has(k2)) continue;
      additions.push({
        player_id: p.id,
        name: p.full_name,
        team_id: p.team_id,
        goals: 0,
        assists: 0,
        yellow_cards: 0,
        red_cards: 0,
      });
    }
    if (additions.length > 0) onChange([...value, ...additions]);
  };

  const updateRow = (idx: number, patch: Partial<PlayerMatchStatEntry>) => {
    onChange(value.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  return (
    <div className="rounded-xl border bg-muted/20 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          <Target className="size-3.5 text-primary" /> Oýunçylaryň gollary, paslary we kartoçkalary
        </Label>
        <div className="flex items-center gap-1.5 flex-wrap">
          {r1.length + r2.length > 0 && (
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-2" onClick={addFromRosters}>
              Düzümden goş
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 gap-1"
            onClick={() => addRow(team1Id ?? team2Id)}
          >
            <Plus className="size-3" /> Oýunçy goş
          </Button>
        </div>
      </div>

      {value.length === 0 ? (
        <p className="text-xs text-muted-foreground py-1">
          Her oýunçy boýunça gol, pas, sary we gyzyl kartoçka sanlaryny girizip bilersiňiz.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="hidden sm:grid grid-cols-[135px_1fr_58px_58px_58px_58px_32px] gap-1.5 text-[11px] font-medium text-muted-foreground px-1">
            <span>Komanda</span>
            <span>Oýunçy</span>
            <span className="text-center">Gol</span>
            <span className="text-center">Pas</span>
            <span className="text-center">Sary</span>
            <span className="text-center">Gyzyl</span>
            <span />
          </div>
          {value.map((row, idx) => {
            const roster = rosterFor(row.team_id);
            const selectedRosterId = row.player_id && roster.some((p) => p.id === row.player_id)
              ? row.player_id
              : row.name && roster.length > 0
                ? "_custom"
                : "_pick";

            return (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-[135px_1fr_58px_58px_58px_58px_32px] gap-1.5 items-center"
              >
                <Select
                  value={row.team_id ?? "_none"}
                  onValueChange={(tid) => {
                    const nextTid = tid === "_none" ? null : tid;
                    const nextRoster = rosterFor(nextTid);
                    const first = nextRoster[0];
                    updateRow(idx, {
                      team_id: nextTid,
                      player_id: first?.id ?? null,
                      name: first?.full_name ?? row.name,
                    });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Komanda" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">Komanda...</SelectItem>
                    {team1Id && <SelectItem value={team1Id}>{team1Name}</SelectItem>}
                    {team2Id && <SelectItem value={team2Id}>{team2Name}</SelectItem>}
                  </SelectContent>
                </Select>

                <div className="flex gap-1 min-w-0">
                  {roster.length > 0 ? (
                    <Select
                      value={selectedRosterId}
                      onValueChange={(val) => {
                        if (val === "_custom") {
                          updateRow(idx, { player_id: null });
                          return;
                        }
                        const found = roster.find((p) => p.id === val);
                        if (found) {
                          updateRow(idx, { player_id: found.id, name: found.full_name });
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs min-w-0 flex-1">
                        <SelectValue placeholder="Oýunçy saýlaň">
                          {row.name || "Oýunçy saýlaň"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {roster.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.full_name}
                          </SelectItem>
                        ))}
                        <SelectItem value="_custom">El bilen ýaz...</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : null}
                  {(roster.length === 0 || selectedRosterId === "_custom") && (
                    <Input
                      className="h-8 text-xs min-w-0 flex-1"
                      placeholder="Oýunçynyň ady"
                      value={row.name}
                      onChange={(e) => updateRow(idx, { player_id: null, name: e.target.value })}
                    />
                  )}
                </div>

                <Input
                  type="number"
                  min={0}
                  aria-label="Gol"
                  className="h-8 text-xs text-center tabular-nums px-1"
                  value={row.goals ?? 0}
                  onChange={(e) => updateRow(idx, { goals: Math.max(0, Number(e.target.value) || 0) })}
                />
                <Input
                  type="number"
                  min={0}
                  aria-label="Pas"
                  className="h-8 text-xs text-center tabular-nums px-1"
                  value={row.assists ?? 0}
                  onChange={(e) => updateRow(idx, { assists: Math.max(0, Number(e.target.value) || 0) })}
                />
                <Input
                  type="number"
                  min={0}
                  aria-label="Sary kartoçka"
                  className="h-8 text-xs text-center tabular-nums px-1"
                  value={row.yellow_cards ?? 0}
                  onChange={(e) => updateRow(idx, { yellow_cards: Math.max(0, Number(e.target.value) || 0) })}
                />
                <Input
                  type="number"
                  min={0}
                  aria-label="Gyzyl kartoçka"
                  className="h-8 text-xs text-center tabular-nums px-1"
                  value={row.red_cards ?? 0}
                  onChange={(e) => updateRow(idx, { red_cards: Math.max(0, Number(e.target.value) || 0) })}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 shrink-0"
                  onClick={() => removeRow(idx)}
                  aria-label="Aýyr"
                >
                  <Trash2 className="size-3.5 text-destructive" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MatchLineupEditor({
  sport,
  team1Id,
  team2Id,
  team1Name,
  team2Name,
  clubPlayers,
  value,
  onChange,
}: {
  sport: string;
  team1Id: string | null;
  team2Id: string | null;
  team1Name: string;
  team2Name: string;
  clubPlayers: ClubPlayerLite[];
  value: MatchLineups;
  onChange: (next: MatchLineups) => void;
}) {
  const positions = SPORT_POSITIONS[sport] ?? ["Oýunçy", "Kapitan", "Ätiýaç"];

  const rosterFor = (tid: string | null) => {
    if (!tid) return [];
    const exact = clubPlayers.filter((p) => p.team_id === tid && (!p.sport || p.sport === sport));
    return exact.length > 0 ? exact : clubPlayers.filter((p) => p.team_id === tid);
  };

  const renderSide = (
    side: "team1" | "team2",
    tid: string | null,
    tName: string,
    slots: LineupSlot[],
  ) => {
    const roster = rosterFor(tid);

    const fillFromRoster = () => {
      if (roster.length === 0) return;
      const existingIds = new Set(slots.map((s) => s.player_id).filter(Boolean));
      const additions: LineupSlot[] = roster
        .filter((p) => !existingIds.has(p.id))
        .map((p) => ({
          player_id: p.id,
          player_name: p.full_name,
          jersey_number: p.jersey_number ?? null,
          position: p.position || positions[0] || "Esasy düzüm",
        }));
      onChange({ ...value, [side]: [...slots, ...additions] });
    };

    const addEmptyRow = () => {
      onChange({
        ...value,
        [side]: [
          ...slots,
          { player_id: null, player_name: "", jersey_number: null, position: positions[0] || "" },
        ],
      });
    };

    const updateSlot = (idx: number, patch: Partial<LineupSlot>) => {
      const next = slots.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      onChange({ ...value, [side]: next });
    };

    const removeSlot = (idx: number) => {
      onChange({ ...value, [side]: slots.filter((_, i) => i !== idx) });
    };

    return (
      <div className="rounded-xl border bg-muted/20 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs font-semibold flex items-center gap-1.5 truncate">
            <Users className="size-3.5 text-primary shrink-0" />
            <span className="truncate">{tName || "Komanda"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {roster.length > 0 && (
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-2" onClick={fillFromRoster}>
                Düzümden doldur ({roster.length})
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs px-2 gap-1" onClick={addEmptyRow}>
              <Plus className="size-3" /> Goş
            </Button>
          </div>
        </div>

        {slots.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">
            Oýunçylaryň pozisiýalary entäk girizilmedik. Ýokardaky düwmelerden goşuň.
          </p>
        ) : (
          <div className="space-y-2">
            {slots.map((slot, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-1.5 items-center">
                {roster.length > 0 ? (
                  <Select
                    value={slot.player_id || (slot.player_name ? "_custom" : "_pick")}
                    onValueChange={(val) => {
                      if (val === "_custom") {
                        updateSlot(idx, { player_id: null });
                        return;
                      }
                      const found = roster.find((p) => p.id === val);
                      if (found) {
                        updateSlot(idx, {
                          player_id: found.id,
                          player_name: found.full_name,
                          jersey_number: found.jersey_number ?? null,
                          position: slot.position || found.position || positions[0] || "",
                        });
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Oýunçy saýlaň">
                        {slot.player_name || "Oýunçy saýlaň"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {roster.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.jersey_number ? `#${p.jersey_number} ` : ""}
                          {p.full_name}
                        </SelectItem>
                      ))}
                      <SelectItem value="_custom">Başga adyny ýaz...</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    className="h-8 text-xs"
                    placeholder="Oýunçynyň ady"
                    value={slot.player_name}
                    onChange={(e) => updateSlot(idx, { player_name: e.target.value })}
                  />
                )}

                {roster.length > 0 && !slot.player_id ? (
                  <div className="flex gap-1">
                    <Input
                      className="h-8 text-xs"
                      placeholder="Ady"
                      value={slot.player_name}
                      onChange={(e) => updateSlot(idx, { player_name: e.target.value })}
                    />
                    <Input
                      className="h-8 text-xs"
                      placeholder="Pozisiýa"
                      value={slot.position}
                      onChange={(e) => updateSlot(idx, { position: e.target.value })}
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <Select
                      value={positions.includes(slot.position) ? slot.position : "_custom"}
                      onValueChange={(pos) => {
                        if (pos !== "_custom") updateSlot(idx, { position: pos });
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Pozisiýa" />
                      </SelectTrigger>
                      <SelectContent>
                        {positions.map((pos) => (
                          <SelectItem key={pos} value={pos}>
                            {pos}
                          </SelectItem>
                        ))}
                        <SelectItem value="_custom">Öz pozisiýaň...</SelectItem>
                      </SelectContent>
                    </Select>
                    {!positions.includes(slot.position) && (
                      <Input
                        className="h-8 text-xs w-24"
                        placeholder="Pozisiýa"
                        value={slot.position}
                        onChange={(e) => updateSlot(idx, { position: e.target.value })}
                      />
                    )}
                  </div>
                )}

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 shrink-0"
                  onClick={() => removeSlot(idx)}
                  aria-label="Aýyr"
                >
                  <Trash2 className="size-3.5 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-semibold">Oýunçylaryň pozisiýalary (Esasy düzüm)</Label>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {renderSide("team1", team1Id, team1Name, value.team1)}
        {renderSide("team2", team2Id, team2Name, value.team2)}
      </div>
    </div>
  );
}

export function MatchMvpPicker({
  sport,
  team1Id,
  team2Id,
  team1Name,
  team2Name,
  clubPlayers,
  extraCandidates = [],
  value,
  onChange,
}: {
  sport: string;
  team1Id: string | null;
  team2Id: string | null;
  team1Name: string;
  team2Name: string;
  clubPlayers: ClubPlayerLite[];
  extraCandidates?: Array<{ id: string; name: string; subtitle?: string | null; team_id: string | null }>;
  value: MatchMvpValue;
  onChange: (next: MatchMvpValue) => void;
}) {
  const [manual, setManual] = useState(!value.mvp_player_id && Boolean(value.mvp_player_name));

  const candidates = clubPlayers.filter(
    (p) => (p.team_id === team1Id || p.team_id === team2Id) && (!p.sport || p.sport === sport),
  );
  const fallbackCandidates =
    candidates.length > 0
      ? candidates
      : clubPlayers.filter((p) => p.team_id === team1Id || p.team_id === team2Id);

  const mergedOptions: Array<{ id: string; name: string; label: string; team_id: string | null }> = [];
  const seenIds = new Set<string>();

  for (const c of fallbackCandidates) {
    seenIds.add(c.id);
    const tName = c.team_id === team1Id ? team1Name : team2Name;
    mergedOptions.push({
      id: c.id,
      name: c.full_name,
      label: `${c.full_name} (${tName})`,
      team_id: c.team_id,
    });
  }
  for (const ec of extraCandidates) {
    if (!ec.name.trim() || seenIds.has(ec.id)) continue;
    seenIds.add(ec.id);
    mergedOptions.push({
      id: ec.id,
      name: ec.name.trim(),
      label: ec.subtitle ? `${ec.name.trim()} (${ec.subtitle})` : ec.name.trim(),
      team_id: ec.team_id ?? null,
    });
  }

  const selectedKey = value.mvp_player_id
    ? value.mvp_player_id
    : manual
      ? "_manual"
      : "_none";

  return (
    <div className="rounded-xl border border-gold/50 bg-gold/5 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
          <Award className="size-4 text-gold" /> Oýnuň iň gowy oýunçysy (MVP)
        </Label>
        {value.mvp_player_name && (
          <span className="text-xs font-semibold text-primary truncate">
            Saýlanan: {value.mvp_player_name}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Select
          value={selectedKey}
          onValueChange={(v) => {
            if (v === "_none") {
              setManual(false);
              onChange({ mvp_player_id: null, mvp_player_name: "", mvp_team_id: null, mvp_note: "" });
            } else if (v === "_manual") {
              setManual(true);
              onChange({ ...value, mvp_player_id: null });
            } else {
              setManual(false);
              const opt = mergedOptions.find((c) => c.id === v);
              if (opt) {
                onChange({
                  ...value,
                  mvp_player_id: opt.id,
                  mvp_player_name: opt.name,
                  mvp_team_id: opt.team_id,
                });
              }
            }
          }}
        >
          <SelectTrigger className="h-9 text-xs">
            <SelectValue placeholder="Iň gowy oýunçyny saýlaň" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_none">Saýlanmadyk</SelectItem>
            {mergedOptions.map((opt) => (
              <SelectItem key={opt.id} value={opt.id}>
                {opt.label}
              </SelectItem>
            ))}
            <SelectItem value="_manual">El bilen adyny ýaz...</SelectItem>
          </SelectContent>
        </Select>

        <Input
          className="h-9 text-xs"
          placeholder="Bellik (meselem: 3 gol, öňdebaryjy)"
          value={value.mvp_note ?? ""}
          onChange={(e) => onChange({ ...value, mvp_note: e.target.value })}
        />
      </div>

      {manual && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Input
            className="h-9 text-xs"
            placeholder="Oýunçynyň doly ady"
            value={value.mvp_player_name}
            onChange={(e) => onChange({ ...value, mvp_player_name: e.target.value })}
          />
          <Select
            value={value.mvp_team_id ?? "_none"}
            onValueChange={(tid) => onChange({ ...value, mvp_team_id: tid === "_none" ? null : tid })}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Komandasy" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">Komanda saýlaň</SelectItem>
              {team1Id && <SelectItem value={team1Id}>{team1Name}</SelectItem>}
              {team2Id && <SelectItem value={team2Id}>{team2Name}</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}
