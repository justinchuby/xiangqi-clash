/**
 * useLeaderboard — fetches rankings, matchups, and recent games.
 *
 * - Rankings + matchups: fetched on mount, manual refresh via `refresh()`
 * - Recent games: 30s auto-poll (separate interval)
 * - All fetches are fire-and-forget on error (never blocks UI)
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  MatchupGridResponse,
  RecentGame,
} from "../data/leaderboard-types";
import {
  API_BASE,
  RECENT_POLL_INTERVAL,
  RECENT_GAMES_LIMIT,
} from "../data/leaderboard-types";
import type { ArchetypeId } from "../archetypes";
import type { DifficultyLevel } from "../difficulty";

export interface UseLeaderboardOptions {
  /** Auto-start fetching on mount (default: true) */
  enabled?: boolean;
  /** Difficulty filter for rankings/matchups (default: all) */
  difficulty?: DifficultyLevel | "all";
}

export interface UseLeaderboardResult {
  rankings: LeaderboardEntry[];
  matchups: MatchupGridResponse | null;
  recentGames: RecentGame[];
  lastUpdated: number | null;
  totalGames: number;
  isLoading: boolean;
  isRecentLoading: boolean;
  error: string | null;
  /** Manual refresh for rankings + matchups */
  refresh: () => void;
  /** Manual refresh for recent games */
  refreshRecent: () => void;
}

/** Format a relative time string (e.g. "2 min ago", "just now") */
export function formatTimeAgo(timestampMs: number): string {
  const diffMs = Date.now() - timestampMs;
  if (diffMs < 0) return "just now";
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

async function fetchJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  }
  return res.json();
}

export function useLeaderboard(
  options: UseLeaderboardOptions = {},
): UseLeaderboardResult {
  const { enabled = true, difficulty = "all" } = options;

  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [matchups, setMatchups] = useState<MatchupGridResponse | null>(null);
  const [recentGames, setRecentGames] = useState<RecentGame[]>([]);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [totalGames, setTotalGames] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isRecentLoading, setIsRecentLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  // Fetch rankings + matchups
  const fetchRankings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const diffParam = difficulty !== "all" ? `?difficulty=${difficulty}` : "";
      const [leaderboard, matchupData] = await Promise.all([
        fetchJSON<LeaderboardResponse>(`${API_BASE}/leaderboard${diffParam}`),
        fetchJSON<MatchupGridResponse>(`${API_BASE}/leaderboard/matchups${diffParam}`),
      ]);
      if (!mountedRef.current) return;
      // Map server response shape to client LeaderboardEntry type
      // Server returns: { entries: [{archetype, wins, losses, draws, games, winRate}], total }
      // Client expects: { archetypes: [{id, wins, losses, draws, totalGames, winRate, ...}] }
      const raw = leaderboard as unknown as Record<string, unknown>;
      const rawEntries = (raw.archetypes ?? raw.entries ?? []) as Array<Record<string, unknown>>;
      const mappedRankings: LeaderboardEntry[] = rawEntries.map((e) => ({
        id: (e.archetype ?? e.id) as ArchetypeId,
        wins: (e.wins ?? 0) as number,
        losses: (e.losses ?? 0) as number,
        draws: (e.draws ?? 0) as number,
        totalGames: (e.games ?? e.totalGames ?? 0) as number,
        winRate: (e.winRate ?? 0) as number,
        avgMoves: (e.avgMoves ?? 0) as number,
        avgDurationS: (e.avgDurationS ?? 0) as number,
        brilliantRate: (e.brilliantRate ?? 0) as number,
        blunderRate: (e.blunderRate ?? 0) as number,
      }));
      setRankings(mappedRankings);
      setLastUpdated((raw.lastUpdated as number) ?? Date.now());
      setTotalGames((raw.totalGamesSubmitted as number) ?? (raw.total as number) ?? 0);
      setMatchups(matchupData);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load leaderboard");
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [difficulty]);

  // Fetch recent games
  const fetchRecent = useCallback(async () => {
    setIsRecentLoading(true);
    try {
      const data = await fetchJSON<{ games: RecentGame[] }>(
        `${API_BASE}/games/recent?limit=${RECENT_GAMES_LIMIT}`,
      );
      if (!mountedRef.current) return;
      setRecentGames(data.games);
    } catch {
      // Silent failure for recent feed — don't override main error
      if (!mountedRef.current) return;
    } finally {
      if (mountedRef.current) setIsRecentLoading(false);
    }
  }, []);

  // Initial fetch on mount
  useEffect(() => {
    mountedRef.current = true;
    if (enabled) {
      fetchRankings();
      fetchRecent();
    }
    return () => {
      mountedRef.current = false;
    };
  }, [enabled, fetchRankings, fetchRecent]);

  // 30s auto-poll for recent games (pauses when tab hidden — SC #45)
  useEffect(() => {
    if (!enabled) return;

    const startPoll = () => {
      pollRef.current = setInterval(fetchRecent, RECENT_POLL_INTERVAL);
    };
    const stopPoll = () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopPoll();
      else { fetchRecent(); startPoll(); }
    };

    startPoll();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopPoll();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, fetchRecent]);

  return {
    rankings,
    matchups,
    recentGames,
    lastUpdated,
    totalGames,
    isLoading,
    isRecentLoading,
    error,
    refresh: fetchRankings,
    refreshRecent: fetchRecent,
  };
}

// === Auto-submit helper ===

export interface SubmitGameOptions {
  /** Called on first successful submit (for toast) */
  onFirstSubmit?: () => void;
}

/**
 * Submit a game result to the leaderboard API.
 * Fire-and-forget: never throws, never blocks game flow.
 */
export async function submitGameResult(
  submission: import("../data/leaderboard-types").GameSubmission,
  options?: SubmitGameOptions,
): Promise<void> {
  try {
    const res = await fetch(`${API_BASE}/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submission),
    });
    if (res.ok && options?.onFirstSubmit) {
      const key = "xiangqi-clash-first-leaderboard-submit";
      try {
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, "1");
          options.onFirstSubmit();
        }
      } catch {
        // localStorage unavailable
      }
    }
  } catch {
    // Fire-and-forget: silent on failure (SC #11)
  }
}
