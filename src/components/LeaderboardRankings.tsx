/**
 * LeaderboardRankings — Archetype rankings list with medal colors,
 * inline win-rate bars, and favorite archetype highlight.
 *
 * Phase 12 — Archetype Leaderboard.
 */

import { getArchetype, ARCHETYPE_IDS, type ArchetypeId } from "../archetypes";
import type { LeaderboardEntry } from "../data/leaderboard-types";
import { ChineseSeal } from "./ChineseSeal";

export interface LeaderboardRankingsProps {
  rankings: LeaderboardEntry[];
  /** User's favorite archetype (highlighted row) */
  favoriteArchetype?: ArchetypeId | null;
  /** Currently expanded archetype detail */
  selectedArchetype?: ArchetypeId | null;
  /** Called when user clicks an archetype row */
  onSelectArchetype?: (id: ArchetypeId) => void;
}

/** Medal colors for top 3 ranks */
const MEDAL_COLORS = ["#FFD700", "#C0C0C0", "#CD7F32"] as const;

/** Win rate text color based on percentage */
function winRateTextColor(rate: number): string {
  if (rate > 55) return "#34D399"; // green
  if (rate < 45) return "#F87171"; // red
  return "var(--text-primary)";    // neutral
}

export function LeaderboardRankings({
  rankings,
  favoriteArchetype,
  selectedArchetype,
  onSelectArchetype,
}: LeaderboardRankingsProps) {
  if (rankings.length === 0) return null;

  // Sort by win rate descending
  const sorted = [...rankings].sort((a, b) => b.winRate - a.winRate);

  return (
    <div data-testid="leaderboard-rankings" role="list" aria-label="Archetype rankings">
      {sorted.map((entry, idx) => {
        const arch = getArchetype(entry.id);
        const rank = idx + 1;
        const isFavorite = entry.id === favoriteArchetype;
        const isSelected = entry.id === selectedArchetype;
        const rankColor = rank <= 3 ? MEDAL_COLORS[rank - 1] : "var(--text-tertiary)";

        return (
          <div
            key={entry.id}
            role="listitem"
            data-testid={`ranking-row-${entry.id}`}
            onClick={() => onSelectArchetype?.(entry.id)}
            className={`relative rounded-lg px-4 py-3 cursor-pointer transition-colors ${
              isSelected
                ? "bg-[var(--bg-tertiary)]"
                : "hover:bg-[var(--bg-secondary)]"
            }`}
            style={{
              borderLeft: isFavorite || isSelected
                ? `3px solid ${isSelected ? arch.auraColor : "var(--player-red-primary)"}`
                : "3px solid transparent",
            }}
          >
            <div className="flex items-center gap-3">
              {/* Rank */}
              <span
                className="text-sm font-bold w-8 text-center tabular-nums"
                style={{ color: rankColor }}
                data-testid={`rank-${rank}`}
              >
                #{rank}
              </span>

              {/* Seal */}
              <ChineseSeal character={arch.seal} color={arch.auraColor} size={28} />

              {/* Name */}
              <span className="text-sm font-medium text-[var(--text-primary)] flex-1">
                {arch.name}
              </span>

              {/* Win rate */}
              <span
                className="text-sm font-bold tabular-nums"
                style={{ color: winRateTextColor(entry.winRate) }}
                data-testid={`winrate-${entry.id}`}
              >
                {entry.winRate.toFixed(1)}%
              </span>

              {/* Games count */}
              <span className="text-xs text-[var(--text-tertiary)] tabular-nums w-16 text-right">
                {entry.totalGames} games
              </span>

              {/* Brilliant rate */}
              <span className="text-xs text-[var(--text-tertiary)] tabular-nums hidden md:inline">
                ⚡{(entry.brilliantRate * 100).toFixed(1)}%
              </span>
            </div>

            {/* Inline win-rate bar */}
            <div
              className="absolute bottom-0 left-0 h-0.5 rounded-full"
              style={{
                width: `${entry.winRate}%`,
                background: arch.auraColor,
                opacity: 0.3,
              }}
              data-testid={`winrate-bar-${entry.id}`}
            />
          </div>
        );
      })}
    </div>
  );
}
