import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Trophy, CalendarDays, MapPin, Pencil, Minus, Plus, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  getMatchWinnerId,
  getParticipantId,
  type BracketMatch,
  type BracketParticipant,
  type BracketRound,
  type BracketSize,
} from "@/lib/bracket";

interface LeagueBracketProps {
  size: BracketSize;
  matches: BracketMatch[];
  participants: Record<string, BracketParticipant>;
  canEdit: boolean;
  onSelectMatch: (match: BracketMatch) => void;
  onQuickScore?: (match: BracketMatch, score1: number, score2: number, complete?: boolean) => void;
}

const ROUND_LABELS: Record<BracketRound, string> = {
  qf: "Çärýek final",
  sf: "Ýarym final",
  final: "Final",
};

interface ConnectorLine {
  id: string;
  d: string;
  active: boolean;
}

function sameLines(a: ConnectorLine[], b: ConnectorLine[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].d !== b[i].d || a[i].active !== b[i].active) {
      return false;
    }
  }
  return true;
}

export function LeagueBracket({
  size,
  matches,
  participants,
  canEdit,
  onSelectMatch,
  onQuickScore,
}: LeagueBracketProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const refCallbacks = useRef<Record<string, (el: HTMLDivElement | null) => void>>({});
  const [lines, setLines] = useState<ConnectorLine[]>([]);

  const setNodeRef = useCallback((key: string) => {
    if (!refCallbacks.current[key]) {
      refCallbacks.current[key] = (el: HTMLDivElement | null) => {
        nodeRefs.current[key] = el;
      };
    }
    return refCallbacks.current[key];
  }, []);

  const { qfMatches, sfMatches, finalMatches, finalMatch, championId, champion, byeSeeds } = useMemo(() => {
    const byRound = (round: BracketRound) =>
      matches
        .filter((m) => m.details?.bracket_round === round)
        .sort((a, b) => (a.details?.bracket_slot ?? 0) - (b.details?.bracket_slot ?? 0));

    const qf = byRound("qf");
    const sf = byRound("sf");
    const fn = byRound("final");
    const fm = fn[0];
    const cId = fm ? getMatchWinnerId(fm) : null;
    const champ = cId ? participants[cId] : null;
    const byes =
      size === 6
        ? sf.map((m, idx) => {
            const pId = getParticipantId(m, 1);
            const p = pId ? participants[pId] : null;
            return { seed: idx + 1, participant: p };
          })
        : [];

    return {
      qfMatches: qf,
      sfMatches: sf,
      finalMatches: fn,
      finalMatch: fm,
      championId: cId,
      champion: champ,
      byeSeeds: byes,
    };
  }, [matches, participants, size]);

  const showQf = size === 8 || size === 6;
  const showSf = size >= 4;

  const computeLines = useCallback(() => {
    const root = containerRef.current;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();

    const pointOf = (key: string, side: "left" | "right", yRatio = 0.5) => {
      const el = nodeRefs.current[key];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: (side === "right" ? r.right : r.left) - rootRect.left,
        y: r.top - rootRect.top + r.height * yRatio,
      };
    };

    const nextLines: ConnectorLine[] = [];
    const addElbow = (
      id: string,
      fromKey: string,
      toKey: string,
      toRatio = 0.5,
      active = false,
    ) => {
      const p1 = pointOf(fromKey, "right", 0.5);
      const p2 = pointOf(toKey, "left", toRatio);
      if (!p1 || !p2) return;
      const midX = p1.x + (p2.x - p1.x) * 0.5;
      const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} H ${midX.toFixed(1)} V ${p2.y.toFixed(1)} H ${p2.x.toFixed(1)}`;
      nextLines.push({ id, d, active });
    };

    if (size === 8) {
      qfMatches.forEach((m, idx) => {
        const targetIdx = idx < 2 ? 0 : 1;
        const ratio = idx % 2 === 0 ? 0.34 : 0.66;
        addElbow(`qf-${idx}`, `qf-${idx}`, `sf-${targetIdx}`, ratio, Boolean(getMatchWinnerId(m)));
      });
      sfMatches.forEach((m, idx) => {
        addElbow(`sf-${idx}`, `sf-${idx}`, "final-0", idx === 0 ? 0.34 : 0.66, Boolean(getMatchWinnerId(m)));
      });
    } else if (size === 6) {
      if (byeSeeds[0]?.participant) {
        addElbow("bye-0", "bye-0", "sf-0", 0.34, true);
      }
      if (qfMatches[0]) {
        addElbow("qf-0", "qf-0", "sf-0", 0.66, Boolean(getMatchWinnerId(qfMatches[0])));
      }
      if (qfMatches[1]) {
        addElbow("qf-1", "qf-1", "sf-1", 0.66, Boolean(getMatchWinnerId(qfMatches[1])));
      }
      if (byeSeeds[1]?.participant) {
        addElbow("bye-1", "bye-1", "sf-1", 0.34, true);
      }
      sfMatches.forEach((m, idx) => {
        addElbow(`sf-${idx}`, `sf-${idx}`, "final-0", idx === 0 ? 0.34 : 0.66, Boolean(getMatchWinnerId(m)));
      });
    } else if (size === 4) {
      sfMatches.forEach((m, idx) => {
        addElbow(`sf-${idx}`, `sf-${idx}`, "final-0", idx === 0 ? 0.34 : 0.66, Boolean(getMatchWinnerId(m)));
      });
    }

    if (finalMatch) {
      addElbow("final-champ", "final-0", "champion", 0.5, Boolean(championId));
    }

    setLines((prev) => (sameLines(prev, nextLines) ? prev : nextLines));
  }, [size, qfMatches, sfMatches, finalMatch, byeSeeds, championId]);

  useLayoutEffect(() => {
    computeLines();
    const ro = new ResizeObserver(() => computeLines());
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener("resize", computeLines);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", computeLines);
    };
  }, [computeLines]);

  return (
    <div className="w-full overflow-x-auto pb-4">
      <div
        ref={containerRef}
        className="relative min-w-[860px] grid gap-10 items-stretch"
        style={{ gridTemplateColumns: getGridTemplate(size) }}
      >
        {/* SVG progression lines layer */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-0"
          aria-hidden="true"
        >
          {lines.map((ln) => (
            <path
              key={ln.id}
              d={ln.d}
              fill="none"
              strokeWidth={ln.active ? 2.25 : 1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cn(
                "transition-colors duration-200",
                ln.active ? "stroke-primary" : "stroke-border",
              )}
            />
          ))}
        </svg>

        {showQf && (
          <div className="relative z-10 flex flex-col justify-around gap-4">
            <div className="text-xs font-semibold text-muted-foreground tracking-wide">
              {size === 6 ? "Saýlama (Çärýek final)" : ROUND_LABELS.qf}
            </div>
            <div className="flex-1 flex flex-col justify-around gap-4">
              {size === 6 && byeSeeds[0]?.participant && (
                <div ref={setNodeRef("bye-0")}>
                  <ByeSlot seed={1} participant={byeSeeds[0].participant} />
                </div>
              )}
              {qfMatches.map((m, idx) => (
                <div key={m.id} ref={setNodeRef(`qf-${idx}`)}>
                  <BracketMatchCard
                    match={m}
                    participants={participants}
                    canEdit={canEdit}
                    onSelect={() => onSelectMatch(m)}
                    onQuickScore={onQuickScore}
                  />
                </div>
              ))}
              {size === 6 && byeSeeds[1]?.participant && (
                <div ref={setNodeRef("bye-1")}>
                  <ByeSlot seed={2} participant={byeSeeds[1].participant} />
                </div>
              )}
            </div>
          </div>
        )}

        {showSf && (
          <div className="relative z-10 flex flex-col justify-around gap-4">
            <div className="text-xs font-semibold text-muted-foreground tracking-wide">
              {ROUND_LABELS.sf}
            </div>
            <div className="flex-1 flex flex-col justify-around gap-8">
              {sfMatches.map((m, idx) => (
                <div key={m.id} ref={setNodeRef(`sf-${idx}`)}>
                  <BracketMatchCard
                    match={m}
                    participants={participants}
                    canEdit={canEdit}
                    onSelect={() => onSelectMatch(m)}
                    onQuickScore={onQuickScore}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="relative z-10 flex flex-col justify-around gap-4">
          <div className="text-xs font-semibold text-muted-foreground tracking-wide">
            {ROUND_LABELS.final}
          </div>
          <div className="flex-1 flex flex-col justify-center">
            {finalMatches.map((m) => (
              <div key={m.id} ref={setNodeRef("final-0")}>
                <BracketMatchCard
                  match={m}
                  participants={participants}
                  canEdit={canEdit}
                  isFinal
                  onSelect={() => onSelectMatch(m)}
                  onQuickScore={onQuickScore}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Champion box */}
        <div className="relative z-10 flex flex-col justify-around gap-4">
          <div className="text-xs font-semibold text-muted-foreground tracking-wide">Çempion</div>
          <div className="flex-1 flex flex-col justify-center">
            <div
              ref={setNodeRef("champion")}
              className={cn(
                "rounded-xl border p-5 text-center transition-colors bg-card",
                champion
                  ? "bg-gold/15 border-gold text-foreground shadow-sm"
                  : "border-dashed border-border text-muted-foreground",
              )}
            >
              <div
                className={cn(
                  "mx-auto size-12 rounded-xl grid place-items-center mb-3",
                  champion ? "bg-gold text-gold-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                <Trophy className="size-6" />
              </div>
              {champion ? (
                <div className="space-y-1.5">
                  {champion.logo_url && (
                    <img
                      src={champion.logo_url}
                      alt={champion.name}
                      className="mx-auto size-12 rounded-lg object-contain border bg-background p-1"
                    />
                  )}
                  <div className="font-bold text-base">{champion.name}</div>
                  <div className="text-xs text-muted-foreground">Ýeňiji topar</div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-sm font-medium">Kesgitlenmedi</div>
                  <div className="text-xs">Final oýnundan soň belli bolar</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function getGridTemplate(size: BracketSize): string {
  if (size === 8 || size === 6) return "1fr 1fr 1fr 0.85fr";
  if (size === 4) return "1fr 1fr 0.85fr";
  return "1fr 0.85fr";
}

function ByeSlot({ seed, participant }: { seed: number; participant: BracketParticipant }) {
  return (
    <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-3 flex items-center gap-2.5">
      <span className="text-xs font-mono text-primary font-semibold">#{seed}</span>
      {participant.logo_url ? (
        <img
          src={participant.logo_url}
          alt={participant.name}
          className="size-7 rounded-md object-contain bg-background border p-0.5 shrink-0"
        />
      ) : (
        <div className="size-7 rounded-md bg-primary/10 text-primary grid place-items-center text-[11px] font-bold shrink-0">
          {participant.name.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold truncate">{participant.name}</div>
        <div className="text-[11px] text-primary">Göni geçiş (Ýarym final)</div>
      </div>
    </div>
  );
}

function BracketMatchCard({
  match,
  participants,
  canEdit,
  isFinal,
  onSelect,
  onQuickScore,
}: {
  match: BracketMatch;
  participants: Record<string, BracketParticipant>;
  canEdit: boolean;
  isFinal?: boolean;
  onSelect: () => void;
  onQuickScore?: (match: BracketMatch, score1: number, score2: number, complete?: boolean) => void;
}) {
  const id1 = getParticipantId(match, 1);
  const id2 = getParticipantId(match, 2);
  const p1 = id1 ? participants[id1] : null;
  const p2 = id2 ? participants[id2] : null;
  const winnerId = getMatchWinnerId(match);
  const completed = match.status === "completed";
  const s1 = match.score1 ?? 0;
  const s2 = match.score2 ?? 0;
  const allowQuick = Boolean(canEdit && onQuickScore && p1 && p2);

  const renderRow = (
    side: 1 | 2,
    p: BracketParticipant | null,
    score: number,
    rawScore: number | null,
    seed?: number,
    isWinner?: boolean,
  ) => (
    <div
      className={cn(
        "flex items-center justify-between gap-2 px-3 py-2 text-sm",
        isWinner && "bg-primary/10 font-semibold text-foreground",
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        {seed && <span className="text-[11px] font-mono text-muted-foreground w-5 shrink-0">#{seed}</span>}
        {p ? (
          <>
            {p.logo_url ? (
              <img
                src={p.logo_url}
                alt={p.name}
                className="size-6 rounded object-contain border bg-background p-0.5 shrink-0"
              />
            ) : (
              <div className="size-6 rounded bg-muted text-foreground/80 grid place-items-center text-[10px] font-bold shrink-0">
                {p.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <span className="truncate">{p.name}</span>
          </>
        ) : (
          <span className="text-muted-foreground italic text-xs">Garaşylýar...</span>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        {allowQuick && (
          <button
            type="button"
            onClick={() => {
              const next1 = side === 1 ? Math.max(0, score - 1) : s1;
              const next2 = side === 2 ? Math.max(0, score - 1) : s2;
              onQuickScore?.(match, next1, next2, false);
            }}
            className="size-5 rounded border border-border bg-muted/60 hover:bg-muted grid place-items-center text-muted-foreground hover:text-foreground"
            aria-label="Utugy azalt"
          >
            <Minus className="size-3" />
          </button>
        )}
        <span
          className={cn(
            "font-mono tabular-nums text-sm w-6 text-center",
            isWinner ? "text-primary font-bold" : "text-muted-foreground",
          )}
        >
          {rawScore !== null || completed ? score : "—"}
        </span>
        {allowQuick && (
          <button
            type="button"
            onClick={() => {
              const next1 = side === 1 ? score + 1 : s1;
              const next2 = side === 2 ? score + 1 : s2;
              onQuickScore?.(match, next1, next2, false);
            }}
            className="size-5 rounded border border-border bg-muted/60 hover:bg-muted grid place-items-center text-muted-foreground hover:text-foreground"
            aria-label="Utugy köpelt"
          >
            <Plus className="size-3" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "rounded-xl border bg-card overflow-hidden transition-colors shadow-xs",
        isFinal ? "border-gold/70 shadow-sm" : "border-border",
        canEdit && "hover:border-primary",
      )}
    >
      <div className="divide-y divide-border/70">
        {renderRow(1, p1, s1, match.score1, match.details?.seed1, Boolean(winnerId && winnerId === id1))}
        {renderRow(2, p2, s2, match.score2, match.details?.seed2, Boolean(winnerId && winnerId === id2))}
      </div>
      {match.details?.mvp_player_name && (
        <div className="px-3 py-1 bg-gold/10 border-t border-gold/30 text-[11px] font-medium text-foreground truncate">
          MVP: {match.details.mvp_player_name}
        </div>
      )}
      <div
        onClick={canEdit ? onSelect : undefined}
        className={cn(
          "px-3 py-1.5 bg-muted/40 border-t border-border/60 flex items-center justify-between gap-2 text-[11px] text-muted-foreground",
          canEdit && "cursor-pointer hover:bg-muted/70",
        )}
      >
        <span className="flex items-center gap-1.5 truncate">
          <CalendarDays className="size-3 shrink-0" />
          <span className="font-mono">{match.match_date}</span>
          <span>·</span>
          <span className="font-mono">{match.match_time?.slice(0, 5)}</span>
          {match.venue && (
            <>
              <span>·</span>
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{match.venue}</span>
            </>
          )}
        </span>
        {canEdit && (
          <div className="flex items-center gap-1 shrink-0">
            {allowQuick && !completed && s1 !== s2 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickScore?.(match, s1, s2, true);
                }}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary text-primary-foreground text-[10px] font-semibold hover:opacity-90"
                title="Netijäni tassykla we ýeňijini indiki tapgyra geçir"
              >
                <Check className="size-2.5" /> Geçir
              </button>
            )}
            <Pencil className="size-3 text-primary" />
          </div>
        )}
      </div>
    </div>
  );
}
