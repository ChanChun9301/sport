import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/db";
import { ALL_SPORTS, SPORT_LABELS } from "@/lib/sports";
import type { ClubPlayerLite } from "@/components/match-extras-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export const AWARD_TITLE_PRESETS = [
  "Möwsümiň iň gowy oýunçysy",
  "Finalyň iň gowy oýunçysy",
  "Iň gowy hüjümçi",
  "Iň gowy goragçy",
  "Iň ökde ýaş oýunçy",
];

export type AwardTeamLite = {
  id: string;
  name: string;
};

export type IndividualLite = {
  id: string;
  full_name: string;
  sport?: string | null;
};

interface SeasonAwardDialogProps {
  defaultSeason: string;
  defaultSport: string;
  seasons: string[];
  teams: AwardTeamLite[];
  clubPlayers: ClubPlayerLite[];
  individuals?: IndividualLite[];
  userId: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export function SeasonAwardDialog({
  defaultSeason,
  defaultSport,
  seasons,
  teams,
  clubPlayers,
  individuals = [],
  userId,
  onClose,
  onSaved,
}: SeasonAwardDialogProps) {
  const seasonOptions = useMemo(
    () => Array.from(new Set([defaultSeason, ...seasons].filter(Boolean))),
    [defaultSeason, seasons],
  );

  const [season, setSeason] = useState(defaultSeason || seasonOptions[0] || "2025/2026");
  const [sport, setSport] = useState(defaultSport || "voleybol");
  const [awardTitle, setAwardTitle] = useState(AWARD_TITLE_PRESETS[0]);
  const [customAwardTitle, setCustomAwardTitle] = useState("");
  const [teamFilter, setTeamFilter] = useState<string>("_all");
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string>("");
  const [manualPlayerName, setManualPlayerName] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const teamNameMap = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t.name])), [teams]);

  const candidates = useMemo(() => {
    const items: Array<{
      key: string;
      playerId: string | null;
      fullName: string;
      teamId: string | null;
      teamName: string | null;
      meta: string;
    }> = [];

    if (teamFilter !== "_none") {
      const matchingClub = clubPlayers.filter((p) => {
        if (teamFilter !== "_all" && p.team_id !== teamFilter) return false;
        if (sport !== "general" && p.sport && p.sport !== sport) return false;
        return true;
      });
      // Fallback: if filtered by specific team and no exact sport match, include all club players in that team
      const list =
        matchingClub.length > 0 || teamFilter === "_all"
          ? matchingClub
          : clubPlayers.filter((p) => p.team_id === teamFilter);

      for (const p of list) {
        const tName = teamNameMap[p.team_id] ?? null;
        const sportLbl = p.sport ? SPORT_LABELS[p.sport] : "";
        items.push({
          key: `cp:${p.id}`,
          playerId: p.id,
          fullName: p.full_name,
          teamId: p.team_id,
          teamName: tName,
          meta: [tName, p.position, sport === "general" ? sportLbl : ""].filter(Boolean).join(" · "),
        });
      }
    }

    if (teamFilter === "_all" || teamFilter === "_none") {
      const matchingInd = individuals.filter(
        (ind) => sport === "general" || !ind.sport || ind.sport === sport,
      );
      for (const ind of matchingInd) {
        items.push({
          key: `ind:${ind.id}`,
          playerId: ind.id,
          fullName: ind.full_name,
          teamId: null,
          teamName: null,
          meta: ind.sport ? `Ýekelik · ${SPORT_LABELS[ind.sport] ?? ind.sport}` : "Ýekelik gatnaşyjy",
        });
      }
    }

    return items.sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: "base" }));
  }, [clubPlayers, individuals, teamFilter, sport, teamNameMap]);

  // Auto-select first matching player whenever filter changes so the user isn't stuck on empty selection
  useEffect(() => {
    if (candidates.length > 0) {
      setSelectedCandidateKey((prev) =>
        candidates.some((c) => c.key === prev) ? prev : candidates[0].key,
      );
    } else {
      setSelectedCandidateKey("_custom");
    }
  }, [candidates]);

  const isCustomTitle = awardTitle === "_custom";

  const submit = async () => {
    const picked = candidates.find((c) => c.key === selectedCandidateKey);
    const finalName =
      selectedCandidateKey === "_custom" ? manualPlayerName.trim() : picked?.fullName?.trim() ?? manualPlayerName.trim();

    if (!finalName) {
      toast.error("Oýunçyny saýlaň ýa-da adyny ýazyň");
      return;
    }

    const finalAwardTitle = (isCustomTitle ? customAwardTitle : awardTitle).trim() || AWARD_TITLE_PRESETS[0];
    const resolvedTeamId =
      picked?.teamId ??
      (teamFilter !== "_all" && teamFilter !== "_none" ? teamFilter : null);
    const resolvedTeamName =
      picked?.teamName ??
      (resolvedTeamId ? teamNameMap[resolvedTeamId] ?? null : null);

    setSaving(true);
    const { error } = await db.from("season_awards").insert({
      season: season.trim() || defaultSeason,
      sport: sport || "general",
      award_title: finalAwardTitle,
      player_id: picked?.playerId ?? null,
      player_name: finalName,
      team_id: resolvedTeamId,
      team_name: resolvedTeamName,
      notes: notes.trim() || null,
      created_by: userId ?? "system",
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Möwsümiň iň gowy oýunçysy saklandy");
    onSaved();
  };

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Möwsümiň iň gowy oýunçysyny saýla</DialogTitle>
        <DialogDescription>
          Möwsüm we sport görnüşi boýunça resmi baýrak we iň gowy oýunçyny belle.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Möwsüm *</Label>
            <Select value={season} onValueChange={setSeason}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {seasonOptions.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Sport *</Label>
            <Select value={sport} onValueChange={setSport}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_SPORTS.map((sp) => (
                  <SelectItem key={sp} value={sp}>
                    {SPORT_LABELS[sp]}
                  </SelectItem>
                ))}
                <SelectItem value="general">Umumy (Ähli sportlar)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Baýragyň ady *</Label>
          <Select value={awardTitle} onValueChange={setAwardTitle}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AWARD_TITLE_PRESETS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
              <SelectItem value="_custom">Öz adyňy ýaz...</SelectItem>
            </SelectContent>
          </Select>
          {isCustomTitle && (
            <Input
              placeholder="Baýragyň adyny ýazyň"
              value={customAwardTitle}
              onChange={(e) => setCustomAwardTitle(e.target.value)}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Komanda boýunça süzgüç</Label>
          <Select value={teamFilter} onValueChange={setTeamFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Komanda saýlaň" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Ähli komandalar ({clubPlayers.length + individuals.length} oýunçy)</SelectItem>
              {teams.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
              <SelectItem value="_none">Komandasyz / Ýekelik</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Oýunçy *</Label>
          <Select value={selectedCandidateKey} onValueChange={setSelectedCandidateKey}>
            <SelectTrigger>
              <SelectValue placeholder="Oýunçy saýlaň" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((c) => (
                <SelectItem key={c.key} value={c.key}>
                  {c.fullName}
                  {c.meta ? ` (${c.meta})` : ""}
                </SelectItem>
              ))}
              <SelectItem value="_custom">El bilen adyny ýaz...</SelectItem>
            </SelectContent>
          </Select>
          {selectedCandidateKey === "_custom" && (
            <Input
              placeholder="Oýunçynyň doly adyny ýazyň"
              value={manualPlayerName}
              onChange={(e) => setManualPlayerName(e.target.value)}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Bellik (islege görä)</Label>
          <Input
            placeholder="Meselem: 14 gol, finalyň iň netijeli oýunçysy"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Goý bolsun
        </Button>
        <Button type="button" onClick={() => void submit()} disabled={saving}>
          {saving ? "Saklanýar..." : "Sakla"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
