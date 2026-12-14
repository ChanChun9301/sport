import { useMemo, useState } from "react";
import type { HolidayParticipant, HolidayParticipantKind } from "@/lib/sports";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

type TeamOption = { id: string; name: string };
type ClubPlayerOption = { id: string; team_id: string; full_name: string; sport?: string | null };
type IndividualOption = { id: string; full_name: string; sport?: string | null };
type ProfileOption = {
  id: string;
  full_name?: string | null;
  username?: string;
  faculty?: string | null;
  team_name?: string | null;
};

type SourceMode = "team" | "team_player" | "free_pool" | "manual";

const KIND_LABELS: Record<HolidayParticipantKind, string> = {
  team: "Komanda",
  team_player: "Topar oýunçysy",
  individual: "Erkin oýunçy",
  profile: "Hasaba alnan",
  free: "Erkin giriş",
};

function makeParticipantId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `hp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function HolidayParticipantsEditor({
  sportTeams,
  clubPlayers,
  individuals,
  profiles,
  teamsMap,
  value,
  onChange,
  showInlineScores = false,
  scoreUnit = "utuk",
}: {
  sportTeams: TeamOption[];
  clubPlayers: ClubPlayerOption[];
  individuals: IndividualOption[];
  profiles: ProfileOption[];
  teamsMap: Record<string, string>;
  value: HolidayParticipant[];
  onChange: (next: HolidayParticipant[]) => void;
  showInlineScores?: boolean;
  scoreUnit?: string;
}) {
  const [sourceMode, setSourceMode] = useState<SourceMode>("team");
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [selectedClubPlayerId, setSelectedClubPlayerId] = useState<string>("");
  const [selectedFreePoolKey, setSelectedFreePoolKey] = useState<string>("");
  const [manualName, setManualName] = useState<string>("");
  const [manualSubtitle, setManualSubtitle] = useState<string>("");

  const freePoolOptions = useMemo(() => {
    const list: Array<{
      key: string;
      kind: "individual" | "profile";
      ref_id: string;
      name: string;
      subtitle: string;
    }> = [];
    const seenNames = new Set<string>();

    for (const ind of individuals) {
      const name = ind.full_name?.trim();
      if (!name) continue;
      seenNames.add(name.toLowerCase());
      list.push({
        key: `ind::${ind.id}`,
        kind: "individual",
        ref_id: ind.id,
        name,
        subtitle: "Erkin oýunçy",
      });
    }

    for (const pr of profiles) {
      const name = (pr.full_name || pr.username || "").trim();
      if (!name) continue;
      if (seenNames.has(name.toLowerCase())) continue;
      seenNames.add(name.toLowerCase());
      const subParts = [pr.team_name, pr.faculty].filter(Boolean);
      list.push({
        key: `prof::${pr.id}`,
        kind: "profile",
        ref_id: pr.id,
        name,
        subtitle: subParts.length > 0 ? subParts.join(" · ") : "Erkin gatnaşyjy",
      });
    }

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [individuals, profiles]);

  const isDuplicate = (kind: HolidayParticipantKind, refId: string | null | undefined, name: string) => {
    const norm = name.trim().toLowerCase();
    return value.some((p) => {
      if (refId && p.ref_id && p.kind === kind && p.ref_id === refId) return true;
      if (kind === "free" && p.name.trim().toLowerCase() === norm) return true;
      return false;
    });
  };

  const addTeam = () => {
    const team = sportTeams.find((t) => t.id === selectedTeamId);
    if (!team) return toast.error("Komanda saýlaň");
    if (isDuplicate("team", team.id, team.name)) {
      return toast.error(`${team.name} eýýäm sanawa goşulan`);
    }
    onChange([
      ...value,
      {
        id: makeParticipantId(),
        kind: "team",
        ref_id: team.id,
        name: team.name,
        team_id: team.id,
        team_name: team.name,
        score: null,
        rank: null,
      },
    ]);
    setSelectedTeamId("");
  };

  const addAllTeams = () => {
    const existingTeamIds = new Set(
      value.filter((p) => p.kind === "team" && p.ref_id).map((p) => p.ref_id as string),
    );
    const additions: HolidayParticipant[] = sportTeams
      .filter((t) => !existingTeamIds.has(t.id))
      .map((t) => ({
        id: makeParticipantId(),
        kind: "team",
        ref_id: t.id,
        name: t.name,
        team_id: t.id,
        team_name: t.name,
        score: null,
        rank: null,
      }));
    if (additions.length === 0) {
      return toast("Ähli komandalar eýýäm goşuldy");
    }
    onChange([...value, ...additions]);
    toast.success(`${additions.length} komanda goşuldy`);
  };

  const addClubPlayer = () => {
    const cp = clubPlayers.find((p) => p.id === selectedClubPlayerId);
    if (!cp) return toast.error("Topar oýunçysyny saýlaň");
    if (isDuplicate("team_player", cp.id, cp.full_name)) {
      return toast.error(`${cp.full_name} eýýäm sanawa goşulan`);
    }
    onChange([
      ...value,
      {
        id: makeParticipantId(),
        kind: "team_player",
        ref_id: cp.id,
        name: cp.full_name,
        team_id: cp.team_id,
        team_name: teamsMap[cp.team_id] ?? null,
        score: null,
        rank: null,
      },
    ]);
    setSelectedClubPlayerId("");
  };

  const addFreePoolPlayer = () => {
    const item = freePoolOptions.find((x) => x.key === selectedFreePoolKey);
    if (!item) return toast.error("Erkin oýunçyny saýlaň");
    if (isDuplicate(item.kind, item.ref_id, item.name)) {
      return toast.error(`${item.name} eýýäm sanawa goşulan`);
    }
    onChange([
      ...value,
      {
        id: makeParticipantId(),
        kind: item.kind,
        ref_id: item.ref_id,
        name: item.name,
        team_id: null,
        team_name: item.subtitle,
        score: null,
        rank: null,
      },
    ]);
    setSelectedFreePoolKey("");
  };

  const addManualEntry = () => {
    const name = manualName.trim();
    if (!name) return toast.error("Gatnaşyjynyň adyny giriziň");
    if (isDuplicate("free", null, name)) {
      return toast.error(`${name} eýýäm sanawa goşulan`);
    }
    onChange([
      ...value,
      {
        id: makeParticipantId(),
        kind: "free",
        ref_id: null,
        name,
        team_id: null,
        team_name: manualSubtitle.trim() || "Erkin oýunçy",
        score: null,
        rank: null,
      },
    ]);
    setManualName("");
    setManualSubtitle("");
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= value.length) return;
    const copy = [...value];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  };

  const updateItem = (idx: number, patch: Partial<HolidayParticipant>) => {
    onChange(value.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeItem = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  return (
    <div className="sm:col-span-2 rounded-xl border border-amber-500/35 bg-amber-500/[0.04] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-xs font-semibold flex items-center gap-1.5">
            <Users className="size-3.5 text-amber-600 dark:text-amber-400" />
            Gatnaşyjylar — birnäçe komanda ýa-da oýunçy ({value.length})
          </Label>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            2 ýa-da has köp komanda, topar oýunçysy we toparlara gatnaşmaýan erkin oýunçylary goşup bilersiňiz.
          </p>
        </div>
        {sportTeams.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1"
            onClick={addAllTeams}
          >
            <Plus className="size-3" /> Ähli komandalary goş ({sportTeams.length})
          </Button>
        )}
      </div>

      {/* Source switcher */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "team", label: "Komanda", icon: Users },
            { key: "team_player", label: "Topar oýunçysy", icon: UserCheck },
            { key: "free_pool", label: "Erkin / Hasaba alnan", icon: UserPlus },
            { key: "manual", label: "El bilen ýaz", icon: Plus },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = sourceMode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSourceMode(tab.key)}
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors",
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground border-border hover:text-foreground",
              )}
            >
              <Icon className="size-3" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Picker controls by mode */}
      {sourceMode === "team" && (
        <div className="flex gap-2">
          <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
            <SelectTrigger className="h-9 text-xs flex-1 bg-background">
              <SelectValue placeholder="Komanda saýlaň..." />
            </SelectTrigger>
            <SelectContent>
              {sportTeams.length === 0 ? (
                <SelectItem value="_empty" disabled>
                  Komanda ýok
                </SelectItem>
              ) : (
                sportTeams.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" className="h-9 px-3 gap-1" onClick={addTeam}>
            <Plus className="size-3.5" /> Goş
          </Button>
        </div>
      )}

      {sourceMode === "team_player" && (
        <div className="flex gap-2">
          <Select value={selectedClubPlayerId} onValueChange={setSelectedClubPlayerId}>
            <SelectTrigger className="h-9 text-xs flex-1 bg-background">
              <SelectValue placeholder="Topar oýunçysyny saýlaň..." />
            </SelectTrigger>
            <SelectContent>
              {clubPlayers.length === 0 ? (
                <SelectItem value="_empty" disabled>
                  Topar oýunçylary ýok
                </SelectItem>
              ) : (
                clubPlayers.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name} {teamsMap[p.team_id] ? `(${teamsMap[p.team_id]})` : ""}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" className="h-9 px-3 gap-1" onClick={addClubPlayer}>
            <Plus className="size-3.5" /> Goş
          </Button>
        </div>
      )}

      {sourceMode === "free_pool" && (
        <div className="flex gap-2">
          <Select value={selectedFreePoolKey} onValueChange={setSelectedFreePoolKey}>
            <SelectTrigger className="h-9 text-xs flex-1 bg-background">
              <SelectValue placeholder="Erkin ýa-da hasaba alnan oýunçyny saýlaň..." />
            </SelectTrigger>
            <SelectContent>
              {freePoolOptions.length === 0 ? (
                <SelectItem value="_empty" disabled>
                  Erkin oýunçy tapylmady — «El bilen ýaz» ulanyň
                </SelectItem>
              ) : (
                freePoolOptions.map((item) => (
                  <SelectItem key={item.key} value={item.key}>
                    {item.name} — {item.subtitle}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" className="h-9 px-3 gap-1" onClick={addFreePoolPlayer}>
            <Plus className="size-3.5" /> Goş
          </Button>
        </div>
      )}

      {sourceMode === "manual" && (
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-2">
          <Input
            className="h-9 text-xs bg-background"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addManualEntry();
              }
            }}
            placeholder="Erkin oýunçynyň ýa-da toparyň ady..."
          />
          <Input
            className="h-9 text-xs bg-background"
            value={manualSubtitle}
            onChange={(e) => setManualSubtitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addManualEntry();
              }
            }}
            placeholder="Fakultet / Erkin oýunçy"
          />
          <Button type="button" size="sm" className="h-9 px-3 gap-1" onClick={addManualEntry}>
            <Plus className="size-3.5" /> Goş
          </Button>
        </div>
      )}

      {/* Selected list */}
      {value.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background/60 px-3 py-4 text-center text-xs text-muted-foreground">
          Entäk gatnaşyjy goşulmady. Ýokardaky bölümlerden azyndan 2 komanda ýa-da oýunçy goşuň.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {value.map((p, idx) => (
            <div
              key={p.id}
              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="font-mono font-bold text-muted-foreground w-5 shrink-0">
                  #{idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{p.name}</div>
                  {p.team_name && p.team_name !== p.name && (
                    <div className="text-[11px] text-muted-foreground truncate">{p.team_name}</div>
                  )}
                </div>
                <Badge variant="outline" className="text-[10px] shrink-0 font-normal">
                  {KIND_LABELS[p.kind]}
                </Badge>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {showInlineScores && (
                  <Input
                    type="number"
                    step="any"
                    min={0}
                    className="h-7 w-20 text-xs text-center tabular-nums"
                    placeholder={scoreUnit}
                    value={p.score ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      updateItem(idx, {
                        score: raw === "" ? null : Number(raw),
                      });
                    }}
                  />
                )}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  aria-label="Ýokary süýşür"
                >
                  <ArrowUp className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  disabled={idx === value.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  aria-label="Aşak süýşür"
                >
                  <ArrowDown className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  onClick={() => removeItem(idx)}
                  aria-label="Aýyr"
                >
                  <Trash2 className="size-3 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
