/**
 * Archetype matchup stats — W/L/D tracking per archetype pair.
 *
 * Persists to localStorage. Stats are keyed by sorted archetype pair
 * so "philosopher-vs-tactician" and "tactician-vs-philosopher" share
 * one record with per-side results.
 */

import { useState, useCallback } from "react";
import type { ArchetypeId } from "../archetypes";

export interface MatchupRecord {
  /** Wins for the first archetype (alphabetically) */
  winsA: number;
  /** Wins for the second archetype */
  winsB: number;
  draws: number;
}

export interface ArchetypeWLD {
  wins: number;
  losses: number;
  draws: number;
}

const STORAGE_KEY = "xiangqi-clash-archetype-stats";

function makeKey(a: ArchetypeId, b: ArchetypeId): string {
  return [a, b].sort().join("-vs-");
}

function loadStats(): Record<string, MatchupRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveStats(stats: Record<string, MatchupRecord>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // localStorage unavailable (SSR, incognito, test env) — stats are memory-only
  }
}

/** Get W/L/D for a specific archetype across all matchups. */
export function getArchetypeRecord(
  archetypeId: ArchetypeId,
  stats: Record<string, MatchupRecord>,
): ArchetypeWLD {
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const [key, record] of Object.entries(stats)) {
    const [a, b] = key.split("-vs-") as [ArchetypeId, ArchetypeId];
    if (a === archetypeId) {
      wins += record.winsA;
      losses += record.winsB;
      draws += record.draws;
    } else if (b === archetypeId) {
      wins += record.winsB;
      losses += record.winsA;
      draws += record.draws;
    }
  }

  return { wins, losses, draws };
}

export function useArchetypeStats() {
  const [stats, setStats] = useState<Record<string, MatchupRecord>>(loadStats);

  /** Record a game result. Winner is the archetype that won, or null for draw. */
  const recordResult = useCallback(
    (redArchetype: ArchetypeId, blackArchetype: ArchetypeId, winner: "red" | "black" | "draw") => {
      setStats((prev) => {
        const next = { ...prev };
        const key = makeKey(redArchetype, blackArchetype);
        const record = next[key] ?? { winsA: 0, winsB: 0, draws: 0 };
        const [sortedA] = [redArchetype, blackArchetype].sort();

        if (winner === "draw") {
          record.draws++;
        } else {
          // Map winner side to the archetype, then to sorted position
          const winnerArchetype = winner === "red" ? redArchetype : blackArchetype;
          if (winnerArchetype === sortedA) {
            record.winsA++;
          } else {
            record.winsB++;
          }
        }

        next[key] = record;
        saveStats(next);
        return next;
      });
    },
    [],
  );

  /** Get W/L/D for a specific archetype. */
  const getRecord = useCallback(
    (archetypeId: ArchetypeId): ArchetypeWLD => {
      return getArchetypeRecord(archetypeId, stats);
    },
    [stats],
  );

  return { stats, recordResult, getRecord };
}
