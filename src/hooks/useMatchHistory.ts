/**
 * Match history — 50-game ring buffer persisted in localStorage.
 *
 * Records game results for both Watch and Play modes.
 * Provides computed stats: streaks, best game, nemesis archetype.
 * Does NOT modify existing archetype-stats storage (P0-D: no migration).
 */

import { useState, useCallback } from "react";
import type { ArchetypeId } from "../archetypes";
import type { GameMode, Side } from "../types";

export interface MatchEntryHighlights {
  brilliantMoves: number;
  blunders: number;
  captureCount: number;
  /** Captures made by the opponent (for Minimal Losses milestone) */
  opponentCaptureCount: number;
  biggestSwing: number;
  longestCombo: number;
  averageMoveQuality: string;
}

export interface MatchEntry {
  id: string;
  timestamp: number;
  mode: GameMode;
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  humanSide?: Side;
  winner: Side | "draw";
  moveCount: number;
  /** Move quality heuristic (reserved for Phase 8) */
  avgMoveQuality?: string;
  /** Game duration in seconds */
  duration?: number;
  /** Computed match highlights from move history */
  highlights?: MatchEntryHighlights;
  /** Time control used for this game (Phase 9) */
  timeControl?: { preset: string; initialMs: number; incrementMs: number };
  /** Human's remaining time in ms at game end */
  humanTimeRemainingMs?: number;
  /** Whether game ended by timeout */
  isTimeout?: boolean;
  /** Difficulty level used for this game (Phase 10) */
  difficulty?: import("../difficulty").DifficultyLevel;
  /** Whether this game has replay data available (Phase 11) */
  hasReplay?: boolean;
  /** Encoded replay data string (Phase 11, only in localStorage entries) */
  replayData?: string;
}

const STORAGE_KEY = "xiangqi-clash-match-history";
const MAX_ENTRIES = 50;

function loadHistory(): MatchEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(entries: MatchEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // localStorage unavailable — memory-only
  }
}

/** Generate a simple unique ID from timestamp + random suffix */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Compute current win streak (consecutive wins, most recent first) */
export function getWinStreak(entries: MatchEntry[], humanSide?: Side): number {
  let streak = 0;
  for (const entry of entries) {
    if (entry.mode === "play" && entry.humanSide && entry.winner === entry.humanSide) {
      streak++;
    } else if (entry.mode === "watch") {
      // Watch mode doesn't count toward personal streaks
      continue;
    } else {
      break;
    }
  }
  // If no play-mode entries, count watch mode wins for the specified side
  if (streak === 0 && humanSide) {
    for (const entry of entries) {
      if (entry.winner === humanSide) streak++;
      else break;
    }
  }
  return streak;
}

/** Find the archetype with most wins against the player */
export function getNemesis(
  entries: MatchEntry[],
): { archetype: ArchetypeId; losses: number } | null {
  const lossCount: Partial<Record<ArchetypeId, number>> = {};

  for (const entry of entries) {
    if (entry.mode !== "play" || !entry.humanSide) continue;
    if (entry.winner === "draw" || entry.winner === entry.humanSide) continue;

    const aiArchetype = entry.humanSide === "red" ? entry.blackArchetype : entry.redArchetype;
    lossCount[aiArchetype] = (lossCount[aiArchetype] ?? 0) + 1;
  }

  let maxArch: ArchetypeId | null = null;
  let maxLosses = 0;
  for (const [arch, count] of Object.entries(lossCount)) {
    if (count! > maxLosses) {
      maxLosses = count!;
      maxArch = arch as ArchetypeId;
    }
  }

  return maxArch ? { archetype: maxArch, losses: maxLosses } : null;
}

/** Find the best game (highest move count win, as proxy for quality) */
export function getBestGame(entries: MatchEntry[]): MatchEntry | null {
  let best: MatchEntry | null = null;
  for (const entry of entries) {
    if (entry.winner === "draw") continue;
    if (!best || entry.moveCount > best.moveCount) {
      best = entry;
    }
  }
  return best;
}

/** Get loss streak against a specific archetype */
export function getLossStreakAgainst(
  entries: MatchEntry[],
  archetype: ArchetypeId,
): number {
  let streak = 0;
  for (const entry of entries) {
    if (entry.mode !== "play" || !entry.humanSide) continue;
    const aiArch = entry.humanSide === "red" ? entry.blackArchetype : entry.redArchetype;
    if (aiArch !== archetype) continue;
    if (entry.winner !== entry.humanSide && entry.winner !== "draw") {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function useMatchHistory() {
  const [entries, setEntries] = useState<MatchEntry[]>(loadHistory);

  const recordMatch = useCallback(
    (match: Omit<MatchEntry, "id" | "timestamp">) => {
      setEntries((prev) => {
        const entry: MatchEntry = {
          ...match,
          id: generateId(),
          timestamp: Date.now(),
        };
        // Ring buffer: prepend new entry, cap at MAX_ENTRIES
        const next = [entry, ...prev].slice(0, MAX_ENTRIES);
        saveHistory(next);
        return next;
      });
    },
    [],
  );

  const clearHistory = useCallback(() => {
    setEntries([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return { entries, recordMatch, clearHistory };
}
