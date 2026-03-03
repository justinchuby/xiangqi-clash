/**
 * RecentGamesFeed — scrollable list of recent leaderboard games.
 *
 * Displays last 20 games with auto-refresh every 30s.
 * Each row shows: time-ago, archetype seals, result icon, move count,
 * difficulty badge (if ≠ standard), and replay link for own games.
 */

import { ChineseSeal } from "./ChineseSeal";
import { getArchetype } from "../archetypes";
import { formatTimeAgo } from "../hooks/useLeaderboard";
import type { RecentGame } from "../data/leaderboard-types";
import type { Side } from "../types";

export interface RecentGamesFeedProps {
  games: RecentGame[];
  isLoading: boolean;
  /** Local match IDs for identifying own games (from localStorage) */
  localMatchIds?: Set<string>;
  /** Called when user clicks replay on own game */
  onReplayClick?: (gameId: string) => void;
}

/** Result icon for a game outcome */
function resultIcon(winner: Side | "draw"): string {
  if (winner === "draw") return "🤝";
  return "✅";
}

/** Result text for a game outcome */
function resultText(winner: Side | "draw"): string {
  if (winner === "draw") return "Draw";
  return `${winner === "red" ? "Red" : "Black"} wins`;
}

/** Difficulty badge (only shown for non-standard) */
function difficultyBadge(difficulty?: string): string | null {
  if (!difficulty || difficulty === "standard") return null;
  const badges: Record<string, string> = {
    casual: "🌱",
    challenging: "🔥",
    master: "👑",
  };
  return badges[difficulty] ?? null;
}

export function RecentGamesFeed({
  games,
  isLoading,
  localMatchIds,
  onReplayClick,
}: RecentGamesFeedProps) {
  // Skeleton loading state
  if (isLoading && games.length === 0) {
    return (
      <div className="flex flex-col gap-1" data-testid="recent-feed-skeleton">
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="h-8 rounded-lg bg-[var(--bg-tertiary)] animate-pulse"
            style={{ animationDelay: `${i * 200}ms` }}
          />
        ))}
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <p className="text-sm text-[var(--text-tertiary)] italic text-center py-4">
        No recent games yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col" data-testid="recent-games-feed">
      {games.map((game) => {
        const redArch = getArchetype(game.redArchetype);
        const blackArch = getArchetype(game.blackArchetype);
        const isOwnGame = localMatchIds?.has(game.id);
        const badge = difficultyBadge(game.difficulty);

        return (
          <div
            key={game.id}
            className="flex items-center gap-2 py-2 border-b border-[var(--border-subtle)] text-xs"
            data-testid="recent-game-row"
          >
            {/* Time-ago (fixed width) */}
            <span className="text-[10px] text-[var(--text-tertiary)] tabular-nums w-16 shrink-0">
              {formatTimeAgo(game.timestamp)}
            </span>

            {/* Archetype seals */}
            <ChineseSeal
              character={redArch.seal}
              color={redArch.auraColor}
              size={16}
            />
            <span className="text-[10px] text-[var(--text-tertiary)]">vs</span>
            <ChineseSeal
              character={blackArch.seal}
              color={blackArch.auraColor}
              size={16}
            />

            {/* Result */}
            <span className="text-xs" title={resultText(game.winner)}>
              {resultIcon(game.winner)}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              {resultText(game.winner)}
            </span>

            {/* Move count */}
            <span className="text-[10px] text-[var(--text-tertiary)] tabular-nums">
              {game.moveCount} moves
            </span>

            {/* Difficulty badge */}
            {badge && (
              <span className="text-[10px]" title={game.difficulty}>
                {badge}
              </span>
            )}

            {/* Replay link for own games (SC #38) */}
            {isOwnGame && onReplayClick && (
              <button
                onClick={() => onReplayClick(game.id)}
                className="text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer ml-auto"
                title="Watch replay"
                data-testid="replay-link"
              >
                🔄
              </button>
            )}
          </div>
        );
      })}

      {/* Auto-refresh indicator */}
      <p className="text-[10px] text-[var(--text-tertiary)] text-center mt-2">
        Auto-refreshing every 30s
      </p>
    </div>
  );
}
