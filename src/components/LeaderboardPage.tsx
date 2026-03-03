/**
 * LeaderboardPage — main container for Phase 12 leaderboard.
 *
 * Desktop (≥768px): Two-column layout. Left = Rankings + MatchupGrid.
 * Right = RecentGamesFeed. Mobile: segmented tab control.
 *
 * Includes: difficulty filter, mode filter, archetype detail accordion,
 * loading skeleton, error state, empty state with CTA.
 *
 * Phase 12 — Archetype Leaderboard.
 */

import { useState, useCallback, useMemo, useEffect } from "react";
import { useLeaderboard } from "../hooks/useLeaderboard";
import { formatTimeAgo } from "../hooks/useLeaderboard";
import { RecentGamesFeed } from "./RecentGamesFeed";
import { LeaderboardRankings } from "./LeaderboardRankings";
import { LeaderboardMatchupGrid } from "./LeaderboardMatchupGrid";
import { ArchetypeDetail } from "./ArchetypeDetail";
import type { ArchetypeId } from "../archetypes";
import { ARCHETYPE_IDS, getArchetype } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import type { MatchEntry } from "../hooks/useMatchHistory";
import type { DifficultyLevel } from "../difficulty";
import type { DifficultyBreakdownEntry } from "../data/leaderboard-types";
import { API_BASE } from "../data/leaderboard-types";
import { DIFFICULTY_LEVELS } from "../difficulty";

export interface LeaderboardPageProps {
  onBack: () => void;
  /** Local match entries for identifying own games + replay links */
  matchEntries?: MatchEntry[];
  /** Called when user clicks replay on their own game in recent feed */
  onReplayClick?: (gameId: string) => void;
  /** User's favorite archetype (for highlight) */
  favoriteArchetype?: ArchetypeId | null;
}

/** Difficulty filter options */
const DIFF_FILTERS: { key: DifficultyLevel | "all"; emoji: string; label: string }[] = [
  { key: "all", emoji: "", label: "All" },
  ...DIFFICULTY_LEVELS.map((d) => ({ key: d.key as DifficultyLevel, emoji: d.emoji, label: d.label })),
];

/** Difficulty tab border colors (matches DifficultySelector pattern) */
const DIFF_COLORS: Record<string, string> = {
  all: "var(--text-primary)",
  casual: "#34D399",
  standard: "var(--player-red-primary)",
  challenging: "#F97316",
  master: "#FFD700",
};

/** Difficulty tab background tints */
const DIFF_TINTS: Record<string, string> = {
  all: "transparent",
  casual: "rgba(52, 211, 153, 0.08)",
  standard: "rgba(239, 68, 68, 0.08)",
  challenging: "rgba(249, 115, 22, 0.08)",
  master: "rgba(255, 215, 0, 0.08)",
};

/** Mode filter */
type ModeFilter = "all" | "watch" | "play";
const MODE_FILTERS: { key: ModeFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "watch", label: "Watch" },
  { key: "play", label: "Play" },
];

/** Mobile tab */
type MobileTab = "rankings" | "grid" | "feed";

export function LeaderboardPage({
  onBack,
  matchEntries = [],
  onReplayClick,
  favoriteArchetype,
}: LeaderboardPageProps) {
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyLevel | "all">("all");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [selectedArchetype, setSelectedArchetype] = useState<ArchetypeId | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("rankings");

  const {
    rankings,
    matchups,
    recentGames,
    lastUpdated,
    totalGames,
    isLoading,
    isRecentLoading,
    error,
    refresh,
  } = useLeaderboard({ difficulty: difficultyFilter });

  // Build set of local match IDs for replay link matching (SC #38)
  const localMatchIds = useMemo(
    () => new Set(matchEntries.map((e) => e.id)),
    [matchEntries],
  );

  // Filter recent games by mode
  const filteredRecent = useMemo(() => {
    if (modeFilter === "all") return recentGames;
    return recentGames.filter((g) => g.mode === modeFilter);
  }, [recentGames, modeFilter]);

  const handleSelectArchetype = useCallback((id: ArchetypeId) => {
    setSelectedArchetype((prev) => (prev === id ? null : id));
  }, []);

  const selectedEntry = rankings?.find((r) => r.id === selectedArchetype) ?? null;

  // Fetch per-difficulty breakdown when archetype expanded
  const [diffBreakdown, setDiffBreakdown] = useState<DifficultyBreakdownEntry[]>([]);
  useEffect(() => {
    if (!selectedArchetype) { setDiffBreakdown([]); return; }
    fetch(`${API_BASE}/leaderboard/${selectedArchetype}/difficulties`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.breakdown) setDiffBreakdown(data.breakdown); })
      .catch(() => setDiffBreakdown([]));
  }, [selectedArchetype]);

  // === Error state ===
  if (error && (rankings?.length ?? 0) === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center p-8" data-testid="leaderboard-error">
          <p className="text-4xl mb-4">⚠️</p>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            Leaderboard unavailable.
          </p>
          <p className="text-xs text-[var(--text-tertiary)] mb-6">
            The server may be offline.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={refresh}
              className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
              data-testid="leaderboard-retry"
            >
              ↻ Retry
            </button>
            <button
              onClick={onBack}
              className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
              data-testid="leaderboard-back-error"
            >
              ← Back to Game
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === Empty state (0 games) ===
  if (!isLoading && (rankings?.length ?? 0) === 0 && totalGames === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center p-8" data-testid="leaderboard-empty">
          <p className="text-4xl mb-4">🏆</p>
          <p className="text-sm text-[var(--text-secondary)] mb-2">
            The metagame is waiting.
          </p>
          <p className="text-xs text-[var(--text-tertiary)] mb-4">
            Play your first game and see which archetype dominates!
          </p>

          {/* Archetype seals preview */}
          <div className="flex justify-center gap-3 mb-6" data-testid="archetype-seals-preview">
            {ARCHETYPE_IDS.map((id) => {
              const arch = getArchetype(id);
              return (
                <ChineseSeal key={id} character={arch.seal} color={arch.auraColor} size={36} />
              );
            })}
          </div>

          <button
            onClick={onBack}
            className="px-6 py-2.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
            data-testid="leaderboard-play-cta"
          >
            ← Start a Game
          </button>
        </div>
      </div>
    );
  }

  // === Loading skeleton ===
  if (isLoading && (rankings?.length ?? 0) === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] p-4" data-testid="leaderboard-skeleton">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <button onClick={onBack} className="text-sm text-[var(--text-secondary)] cursor-pointer">
            ← Back
          </button>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">🏆 Archetype Leaderboard</h1>
          <div className="w-16" />
        </div>

        <div className="flex flex-col md:flex-row gap-6">
          {/* Rankings skeleton */}
          <div className="w-full md:w-[60%] flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <div
                key={`rank-${i}`}
                className="h-12 rounded-lg bg-[var(--bg-tertiary)] animate-pulse"
                style={{ animationDelay: `${i * 200}ms` }}
              />
            ))}
            {/* Grid skeleton */}
            <div className="grid grid-cols-6 gap-0.5 mt-4">
              {Array.from({ length: 36 }, (_, i) => (
                <div
                  key={`grid-${i}`}
                  className="h-10 rounded-sm bg-[var(--bg-tertiary)] animate-pulse"
                  style={{ animationDelay: `${(i % 6) * 100}ms` }}
                />
              ))}
            </div>
          </div>

          {/* Feed skeleton */}
          <div className="flex-1 flex flex-col gap-1">
            {Array.from({ length: 5 }, (_, i) => (
              <div
                key={`feed-${i}`}
                className="h-8 rounded-lg bg-[var(--bg-tertiary)] animate-pulse"
                style={{ animationDelay: `${i * 200}ms` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // === Main content ===
  const rankingsContent = (
    <div>
      {/* Difficulty filter */}
      <div
        className="flex gap-1 mb-3"
        role="radiogroup"
        aria-label="Difficulty filter"
        data-testid="difficulty-filter"
      >
        {DIFF_FILTERS.map(({ key, emoji, label }) => (
          <button
            key={key}
            role="radio"
            aria-checked={difficultyFilter === key}
            onClick={() => setDifficultyFilter(key as DifficultyLevel | "all")}
            data-testid={`filter-${key}`}
            className={`flex-1 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
              difficultyFilter === key
                ? "text-[var(--text-primary)]"
                : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
            }`}
            style={
              difficultyFilter === key
                ? { border: `1px solid ${DIFF_COLORS[key]}`, background: DIFF_TINTS[key] }
                : undefined
            }
          >
            {emoji && <span className="mr-1">{emoji}</span>}
            {label}
          </button>
        ))}
      </div>

      {/* Mode filter */}
      <div
        className="flex gap-1 mb-4"
        role="radiogroup"
        aria-label="Mode filter"
        data-testid="mode-filter"
      >
        {MODE_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            role="radio"
            aria-checked={modeFilter === key}
            onClick={() => setModeFilter(key)}
            data-testid={`mode-${key}`}
            className={`px-3 py-1 rounded text-xs cursor-pointer transition-colors ${
              modeFilter === key
                ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Rankings */}
      <h2 className="text-xs font-medium text-[var(--text-tertiary)] uppercase tracking-wider mb-2">
        Archetype Rankings
      </h2>
      <LeaderboardRankings
        rankings={rankings}
        favoriteArchetype={favoriteArchetype}
        selectedArchetype={selectedArchetype}
        onSelectArchetype={handleSelectArchetype}
      />

      {/* Archetype detail accordion */}
      {selectedEntry && (
        <ArchetypeDetail entry={selectedEntry} matchups={matchups} difficultyBreakdown={diffBreakdown} />
      )}

      {/* Matchup grid */}
      <div className="mt-6">
        <h2 className="text-xs font-medium text-[var(--text-tertiary)] uppercase tracking-wider mb-2">
          ⚔ Head-to-Head
        </h2>
        <LeaderboardMatchupGrid matchups={matchups} />
      </div>

      {/* Footer */}
      <div className="mt-4 text-[10px] text-[var(--text-tertiary)] text-center" data-testid="rankings-footer">
        {totalGames} games submitted
        {lastUpdated && ` · Updated ${formatTimeAgo(lastUpdated)}`}
      </div>
    </div>
  );

  const feedContent = (
    <div>
      <h2 className="text-sm font-medium text-[var(--text-secondary)] mb-3">
        📜 Recent Games
      </h2>
      <RecentGamesFeed
        games={filteredRecent}
        isLoading={isRecentLoading}
        localMatchIds={localMatchIds}
        onReplayClick={onReplayClick}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] p-4" data-testid="leaderboard-page">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={onBack}
          className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          data-testid="leaderboard-back"
        >
          ← Back
        </button>
        <h1 className="text-lg font-bold text-[var(--text-primary)]">
          🏆 Archetype Leaderboard
        </h1>
        <div className="w-16" />
      </div>

      {/* Mobile: tab control (hidden on desktop) */}
      <div className="md:hidden mb-4" data-testid="mobile-tabs">
        <div className="flex gap-1 bg-[var(--bg-secondary)] rounded-lg p-1" role="tablist">
          {([
            { key: "rankings" as MobileTab, label: "Rankings" },
            { key: "grid" as MobileTab, label: "Grid" },
            { key: "feed" as MobileTab, label: "Feed" },
          ]).map(({ key, label }) => (
            <button
              key={key}
              role="tab"
              aria-selected={mobileTab === key}
              onClick={() => setMobileTab(key)}
              data-testid={`tab-${key}`}
              className={`flex-1 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                mobileTab === key
                  ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile: single tab content */}
      <div className="md:hidden">
        {mobileTab === "rankings" && (
          <div>
            {/* Filters */}
            <div
              className="flex gap-1 mb-3"
              role="radiogroup"
              aria-label="Difficulty filter"
            >
              {DIFF_FILTERS.map(({ key, emoji, label }) => (
                <button
                  key={key}
                  role="radio"
                  aria-checked={difficultyFilter === key}
                  onClick={() => setDifficultyFilter(key as DifficultyLevel | "all")}
                  className={`flex-1 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                    difficultyFilter === key
                      ? "text-[var(--text-primary)]"
                      : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)]"
                  }`}
                  style={
                    difficultyFilter === key
                      ? { border: `1px solid ${DIFF_COLORS[key]}`, background: DIFF_TINTS[key] }
                      : undefined
                  }
                >
                  {emoji && <span className="mr-1">{emoji}</span>}
                  {label}
                </button>
              ))}
            </div>
            <LeaderboardRankings
              rankings={rankings}
              favoriteArchetype={favoriteArchetype}
              selectedArchetype={selectedArchetype}
              onSelectArchetype={handleSelectArchetype}
            />
            {selectedEntry && <ArchetypeDetail entry={selectedEntry} matchups={matchups} difficultyBreakdown={diffBreakdown} />}
          </div>
        )}
        {mobileTab === "grid" && <LeaderboardMatchupGrid matchups={matchups} />}
        {mobileTab === "feed" && feedContent}
      </div>

      {/* Desktop: two-column layout (hidden on mobile) */}
      <div className="hidden md:flex gap-6">
        <div className="w-[60%] min-w-0">
          {rankingsContent}
        </div>
        <div className="flex-1 min-w-0">
          {feedContent}
        </div>
      </div>
    </div>
  );
}
