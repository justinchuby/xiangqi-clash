/**
 * Stats Dashboard Overlay — full-screen overlay for player stats.
 *
 * Sections:
 * 1. Profile identity card (hero seal + name + total games + W/L/D bar + favorite rival)
 * 2. Archetype breakdown (5 mini cards with W/L/D bars)
 * 3. Milestones (8 safe milestones, achieved/unachieved)
 * 4. Match history timeline (50-game ring buffer, scrollable)
 *
 * Three close affordances: ✕ button + click-outside + Escape key (P0-C).
 * Accessible from both config screen and in-game header (P0-A).
 */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ARCHETYPES, ARCHETYPE_IDS, getArchetype, type ArchetypeId } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import type { MatchEntry } from "../hooks/useMatchHistory";
import type { ArchetypeWLD, MatchupRecord } from "../hooks/useArchetypeStats";
import type { PlayerProfile } from "../hooks/usePlayerProfile";
import { computeMilestones } from "../engine/milestones";
import { DIFFICULTY_LEVELS, DIFFICULTY_META } from "../types";
import type { Difficulty } from "../types";
import { getDifficultyInfo } from "../difficulty";
import { getNemesisInsight } from "../engine/nemesis-insights";
import { getNemesis } from "../hooks/useMatchHistory";
import { MatchupGrid } from "./MatchupGrid";
import { ShareButton } from "./ShareButton";
import { GameDetailOverlay } from "./GameDetailOverlay";

export interface StatsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  profile: PlayerProfile;
  matchEntries: MatchEntry[];
  getArchetypeRecord: (id: ArchetypeId) => ArchetypeWLD;
  favoriteArchetype: ArchetypeId | null;
  favoriteRival: { archetype: ArchetypeId; games: number } | null;
  totalGames: number;
  /** Raw archetype matchup stats for the 5×5 grid */
  archetypeStats?: Record<string, MatchupRecord>;
  /** Build replay URL from a match entry (Phase 11) */
  getReplayUrl?: (entry: MatchEntry) => string | null;
  /** Open the replay viewer for a match entry (Phase 11) */
  onWatchReplay?: (entry: MatchEntry) => void;
}

/** Format relative timestamp (e.g. "2m ago", "3h ago", "1d ago") */
function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// === Sub-components ===

function WLDBar({ wins, losses, draws }: ArchetypeWLD) {
  const total = wins + losses + draws;
  if (total === 0) return <div className="h-2 rounded-full bg-[var(--bg-tertiary)]" />;

  const winPct = (wins / total) * 100;
  const lossPct = (losses / total) * 100;
  const drawPct = (draws / total) * 100;

  return (
    <div className="flex h-2 rounded-full overflow-hidden" role="meter" aria-label={`${wins}W ${losses}L ${draws}D`}>
      {winPct > 0 && (
        <div style={{ width: `${winPct}%`, background: "#34D399" }} />
      )}
      {drawPct > 0 && (
        <div style={{ width: `${drawPct}%`, background: "#6B7280" }} />
      )}
      {lossPct > 0 && (
        <div style={{ width: `${lossPct}%`, background: "#F87171" }} />
      )}
    </div>
  );
}

function ProfileCard({
  profile,
  favoriteArchetype,
  favoriteRival,
  totalGames,
  overallRecord,
}: {
  profile: PlayerProfile;
  favoriteArchetype: ArchetypeId | null;
  favoriteRival: { archetype: ArchetypeId; games: number } | null;
  totalGames: number;
  overallRecord: ArchetypeWLD;
}) {
  const arch = getArchetype(favoriteArchetype ?? undefined);

  return (
    <div className="flex items-center gap-4 p-4 rounded-xl" style={{
      background: "var(--bg-secondary)",
      border: "1px solid var(--border-subtle)",
      boxShadow: favoriteArchetype ? `0 0 20px ${arch.auraColor}20` : undefined,
    }}>
      <ChineseSeal character={arch.seal} color={arch.auraColor} size={64} />
      <div className="flex-1 min-w-0">
        <h3 className="text-lg font-bold text-[var(--text-primary)]">{profile.name}</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          {favoriteArchetype ? arch.name : "No archetype yet"}
        </p>
        <p className="text-xs text-[var(--text-tertiary)]">
          Commander of {totalGames} Battle{totalGames !== 1 ? "s" : ""}
        </p>
        <div className="mt-2 max-w-[200px]">
          <WLDBar {...overallRecord} />
          {(overallRecord.wins > 0 || overallRecord.losses > 0 || overallRecord.draws > 0) && (
            <p className="text-xs text-[var(--text-tertiary)] mt-1 tabular-nums">
              {overallRecord.wins}W {overallRecord.losses}L {overallRecord.draws}D
            </p>
          )}
        </div>
        {favoriteRival && (
          <p className="text-xs text-[var(--text-tertiary)] mt-1">
            Favorite rival: {ARCHETYPES[favoriteRival.archetype].name} ({favoriteRival.games} games)
          </p>
        )}
      </div>
    </div>
  );
}

function ArchetypeBreakdown({
  getRecord,
  matchEntries,
}: {
  getRecord: (id: ArchetypeId) => ArchetypeWLD;
  matchEntries: MatchEntry[];
}) {
  const nemesis = useMemo(() => getNemesis(matchEntries), [matchEntries]);
  const nemesisInsight = useMemo(() => {
    if (!nemesis) return null;
    // Find the player's most-played archetype for insight lookup
    const playerArchCounts: Partial<Record<ArchetypeId, number>> = {};
    for (const e of matchEntries) {
      if (e.mode === "play" && e.humanSide) {
        const arch = e.humanSide === "red" ? e.redArchetype : e.blackArchetype;
        playerArchCounts[arch] = (playerArchCounts[arch] ?? 0) + 1;
      }
    }
    let topArch: ArchetypeId | null = null;
    let topCount = 0;
    for (const [arch, count] of Object.entries(playerArchCounts)) {
      if (count! > topCount) { topCount = count!; topArch = arch as ArchetypeId; }
    }
    if (!topArch) return null;
    return getNemesisInsight(topArch, nemesis.archetype);
  }, [nemesis, matchEntries]);

  return (
    <div>
      <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Archetype Stats</h4>
      <div className="grid grid-cols-5 gap-2">
        {ARCHETYPE_IDS.map((id) => {
          const arch = ARCHETYPES[id];
          const record = getRecord(id);
          const total = record.wins + record.losses + record.draws;
          const winRate = total > 0 ? Math.round((record.wins / total) * 100) : 0;

          return (
            <div
              key={id}
              className="flex flex-col items-center rounded-lg p-2"
              style={{
                background: `color-mix(in srgb, ${arch.auraColor} 8%, var(--bg-tertiary))`,
                border: `1px solid color-mix(in srgb, ${arch.auraColor} 20%, transparent)`,
              }}
            >
              <span
                className="text-xl leading-none mb-1"
                style={{ fontFamily: "'Noto Serif SC', serif", color: arch.auraColor }}
              >
                {arch.seal}
              </span>
              <span className="text-[10px] text-[var(--text-secondary)] mb-1">
                {arch.name.replace("The ", "")}
              </span>
              <div className="w-full mt-auto">
                <WLDBar {...record} />
                {total > 0 && (
                  <p className="text-[10px] text-center mt-0.5 tabular-nums" style={{ color: arch.auraColor }}>
                    {winRate}%
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {nemesis && nemesisInsight && (
        <div className="mt-3 p-3 rounded-lg text-xs" style={{
          background: "var(--bg-tertiary)",
          border: "1px solid var(--border-subtle)",
        }}>
          <p className="font-semibold text-[var(--text-secondary)] mb-1">
            💡 Nemesis Insight — vs {ARCHETYPES[nemesis.archetype].name}
          </p>
          <p className="text-[var(--text-tertiary)] italic">{nemesisInsight}</p>
        </div>
      )}
    </div>
  );
}

/** W/L/D breakdown per difficulty level — only shows levels with ≥1 game */
function DifficultyBreakdown({ entries }: { entries: MatchEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  const stats = useMemo(() => {
    const result: { diff: Difficulty; wins: number; losses: number; draws: number; total: number }[] = [];
    for (const diff of DIFFICULTY_LEVELS) {
      let wins = 0, losses = 0, draws = 0;
      for (const e of entries) {
        if (e.mode !== "play" || !e.humanSide) continue;
        const entryDiff = (e.difficulty ?? "standard") as Difficulty;
        if (entryDiff !== diff) continue;
        if (e.winner === "draw") draws++;
        else if (e.winner === e.humanSide) wins++;
        else losses++;
      }
      const total = wins + losses + draws;
      if (total > 0) result.push({ diff, wins, losses, draws, total });
    }
    return result;
  }, [entries]);

  if (stats.length === 0) return null;

  // Collapsed by default when ≤2 difficulty levels played (SC #35)
  const collapsed = stats.length <= 2 && !expanded;

  return (
    <div data-testid="difficulty-breakdown">
      <button
        type="button"
        className="text-sm font-semibold text-[var(--text-primary)] mb-3 flex items-center gap-1 cursor-pointer bg-transparent border-none p-0"
        onClick={() => setExpanded((prev) => !prev)}
        data-testid="difficulty-breakdown-toggle"
      >
        Difficulty Stats
        {stats.length <= 2 && (
          <span className="text-xs text-[var(--text-tertiary)]">{collapsed ? "▸" : "▾"}</span>
        )}
      </button>
      {!collapsed && (
        <div className="space-y-2">
          {stats.map(({ diff, wins, losses, draws, total }) => {
            const meta = DIFFICULTY_META[diff];
            const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
            return (
              <div key={diff} className="flex items-center gap-2">
                <span className="text-sm w-28 shrink-0">
                  {meta.emoji} {meta.label}
                </span>
                <div className="flex-1">
                  <WLDBar wins={wins} losses={losses} draws={draws} />
                </div>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums w-16 text-right">
                  {winRate}% · {total}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MilestonesSection({ entries }: { entries: MatchEntry[] }) {
  const { achieved, unachieved } = useMemo(() => computeMilestones(entries), [entries]);

  // SC34: Difficulty Climber progress tooltip
  const climberTooltip = useMemo(() => {
    const wonSet = new Set<string>();
    for (const e of entries) {
      if (e.mode === "play" && e.humanSide && e.winner === e.humanSide) {
        wonSet.add((e.difficulty ?? "standard") as string);
      }
    }
    const parts = DIFFICULTY_LEVELS.map(
      (d) => `${wonSet.has(d) ? "✅" : "⬜"} ${DIFFICULTY_META[d]?.label ?? d}`,
    );
    return `Progress: ${parts.join(" ")}`;
  }, [entries]);

  /** Get tooltip for a milestone — SC34 for Climber, heuristic disclaimer for others */
  function getMilestoneTooltip(m: { id: string; isHeuristic?: boolean }): string | undefined {
    if (m.id === "difficulty-climber") return climberTooltip;
    if (m.isHeuristic) return "Move quality is estimated by heuristic evaluation. Results may differ from expert analysis.";
    return undefined;
  }

  return (
    <div>
      <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Milestones</h4>
      <div className="grid grid-cols-4 gap-2">
        {[...achieved, ...unachieved].map((m) => {
          const done = achieved.includes(m);
          const isLegendary = m.tier === "legendary";
          return (
            <div
              key={m.id}
              className="relative flex flex-col items-center rounded-lg p-2 text-center"
              style={{
                background: done ? "var(--bg-secondary)" : "var(--bg-tertiary)",
                border: isLegendary
                  ? `1px solid ${done ? "#FFD700" : "rgba(255,215,0,0.3)"}`
                  : `1px solid ${done ? "var(--border-subtle)" : "transparent"}`,
                opacity: done ? 1 : 0.5,
              }}
              title={getMilestoneTooltip(m)}
            >
              {isLegendary && (
                <span className="absolute top-0.5 right-0.5 text-[8px]" title="Legendary">⭐</span>
              )}
              <span className="text-xl mb-0.5">{m.emoji}</span>
              <span className="text-[10px] font-medium text-[var(--text-primary)]">{m.name}</span>
              <span className="text-[9px] text-[var(--text-tertiary)]">{m.description}</span>
              {m.isHeuristic && (
                <span className="text-[8px] text-[var(--text-tertiary)] mt-0.5 italic">(heuristic eval)</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MatchTimeline({ entries, getReplayUrl, onWatchReplay }: {
  entries: MatchEntry[];
  getReplayUrl?: (entry: MatchEntry) => string | null;
  onWatchReplay?: (entry: MatchEntry) => void;
}) {
  const [detailEntry, setDetailEntry] = useState<MatchEntry | null>(null);
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 opacity-50">
        <span className="text-6xl mb-3" style={{
          fontFamily: "'Noto Serif SC', serif",
          opacity: 0.05,
        }}>
          將
        </span>
        <p className="text-sm text-[var(--text-tertiary)] italic text-center">
          No battles yet. Your legacy begins with the first move.
        </p>
      </div>
    );
  }

  // Detect win streaks (3+ consecutive human wins, play mode only)
  const streakMap = new Map<string, boolean>();
  let currentStreak = 0;
  const streakIds: string[] = [];
  for (const entry of entries) {
    if (entry.mode !== "play" || !entry.humanSide) continue;
    if (entry.winner === entry.humanSide) {
      currentStreak++;
      streakIds.push(entry.id);
    } else {
      if (currentStreak >= 3) {
        streakIds.forEach((id) => streakMap.set(id, true));
      }
      currentStreak = 0;
      streakIds.length = 0;
    }
  }
  if (currentStreak >= 3) {
    streakIds.forEach((id) => streakMap.set(id, true));
  }

  // Find best game (longest human win)
  let bestId: string | null = null;
  let bestMoves = 0;
  for (const entry of entries) {
    if (entry.mode === "play" && entry.humanSide && entry.winner === entry.humanSide && entry.moveCount > bestMoves) {
      bestMoves = entry.moveCount;
      bestId = entry.id;
    }
  }

  return (
    <div className="space-y-1 max-h-[280px] overflow-y-auto pr-1">
      {entries.length >= MAX_DISPLAY && (
        <p className="text-xs text-[var(--text-tertiary)] mb-2">
          Showing your last {entries.length} battles
        </p>
      )}
      {entries.map((entry, index) => {
        const redArch = ARCHETYPES[entry.redArchetype];
        const blackArch = ARCHETYPES[entry.blackArchetype];
        const resultColor =
          entry.winner === "draw" ? "#6B7280" :
          entry.winner === "red" ? "#EF4444" : "#1F2937";
        const isStreak = streakMap.has(entry.id);
        const isBest = entry.id === bestId;
        // Temporal opacity: full for last 10, fade for older
        const opacity = index < 10 ? 1 : 0.7;

        return (
          <div
            key={entry.id}
            className={`flex items-center gap-2 rounded-lg px-3 py-2${entry.hasReplay ? " cursor-pointer hover:brightness-110" : ""}`}
            style={{
              background: isStreak
                ? "linear-gradient(90deg, rgba(251,191,36,0.05), transparent)"
                : "var(--bg-tertiary)",
              borderLeft: `4px solid ${resultColor}`,
              border: isBest ? "1px solid #FBBF24" : undefined,
              borderLeftWidth: 4,
              borderLeftColor: resultColor,
              opacity,
            }}
            onClick={entry.hasReplay ? () => setDetailEntry(entry) : undefined}
          >
            {/* Red archetype seal */}
            <span className="text-sm" style={{ fontFamily: "'Noto Serif SC', serif", color: redArch.auraColor }}>
              {redArch.seal}
            </span>

            <span className="text-xs text-[var(--text-tertiary)]">vs</span>

            {/* Black archetype seal */}
            <span className="text-sm" style={{ fontFamily: "'Noto Serif SC', serif", color: blackArch.auraColor }}>
              {blackArch.seal}
            </span>

            {/* Result */}
            <span className="text-xs text-[var(--text-secondary)] flex-1 min-w-0">
              {entry.winner === "draw"
                ? "Draw"
                : `${entry.winner === "red" ? "Red" : "Black"} Win`}
              {" — "}
              {entry.moveCount} moves
            </span>

            {/* Mode badge */}
            <span className="text-xs" title={entry.mode === "watch" ? "Watched" : "Played"}>
              {entry.mode === "watch" ? "👁" : "⚔"}
            </span>

            {/* Difficulty badge — SC12 */}
            {entry.difficulty && entry.difficulty !== "standard" && (
              <span
                className="text-[10px]"
                title={getDifficultyInfo(entry.difficulty).label}
                data-testid="timeline-difficulty"
              >
                {getDifficultyInfo(entry.difficulty).emoji}
              </span>
            )}

            {/* Streak badge */}
            {isStreak && <span className="text-xs" title="Win streak!">🔥</span>}

            {/* Best game badge */}
            {isBest && <span className="text-xs" title="Best Game">⭐</span>}

            {/* Share icon — Phase 11: only for games with replay data */}
            {entry.hasReplay && getReplayUrl && (
              <ShareButton
                url={getReplayUrl(entry) ?? ""}
                variant="icon"
              />
            )}

            {/* Timestamp */}
            <span className="text-[10px] text-[var(--text-tertiary)] whitespace-nowrap tabular-nums">
              {formatRelativeTime(entry.timestamp)}
            </span>
          </div>
        );
      })}

      {/* Game Detail Overlay — Phase 11 */}
      {detailEntry && (
        <GameDetailOverlay
          entry={detailEntry}
          replayUrl={getReplayUrl?.(detailEntry) ?? undefined}
          onWatchReplay={onWatchReplay ? () => {
            onWatchReplay(detailEntry);
            setDetailEntry(null);
          } : undefined}
          onClose={() => setDetailEntry(null)}
        />
      )}
    </div>
  );
}

const MAX_DISPLAY = 50;

// === Main Component ===

export function StatsOverlay({
  isOpen,
  onClose,
  profile,
  matchEntries,
  getArchetypeRecord,
  favoriteArchetype,
  favoriteRival,
  totalGames,
  archetypeStats,
  getReplayUrl,
  onWatchReplay,
}: StatsOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Overall W/L/D from match history (play mode only)
  const overallRecord = useMemo(() => {
    let w = 0, l = 0, d = 0;
    for (const entry of matchEntries) {
      if (entry.mode !== "play" || !entry.humanSide) continue;
      if (entry.winner === entry.humanSide) w++;
      else if (entry.winner === "draw") d++;
      else l++;
    }
    return { wins: w, losses: l, draws: d };
  }, [matchEntries]);

  // Escape key close (P0-C)
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  // Click-outside close (P0-C)
  const handleOverlayClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === overlayRef.current) onClose();
    },
    [onClose],
  );

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={handleOverlayClick}
      data-testid="stats-overlay"
    >
      <div
        ref={contentRef}
        className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl p-6"
        style={{
          background: "var(--bg-primary)",
          border: "1px solid var(--border-subtle)",
          animation: "slide-up 300ms ease-out",
        }}
      >
        {/* Close button (P0-C) */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full cursor-pointer text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors"
          aria-label="Close stats"
        >
          ✕
        </button>

        <h2 className="text-xl font-bold text-[var(--text-primary)] mb-6">
          ⚔ Battle Stats
        </h2>

        <div className="space-y-6">
          {/* Profile Card */}
          <ProfileCard
            profile={profile}
            favoriteArchetype={favoriteArchetype}
            favoriteRival={favoriteRival}
            totalGames={totalGames}
            overallRecord={overallRecord}
          />

          {/* Archetype Breakdown */}
          <ArchetypeBreakdown
            getRecord={getArchetypeRecord}
            matchEntries={matchEntries}
          />

          {/* 5×5 Matchup Grid (collapsed by default) */}
          {archetypeStats && <MatchupGrid stats={archetypeStats} />}

          {/* Difficulty Stats */}
          <DifficultyBreakdown entries={matchEntries} />

          {/* Milestones */}
          <MilestonesSection entries={matchEntries} />

          {/* Match History Timeline */}
          <div>
            <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
              Match History
            </h4>
            <MatchTimeline entries={matchEntries} getReplayUrl={getReplayUrl} onWatchReplay={onWatchReplay} />
          </div>
        </div>
      </div>
    </div>
  );
}
