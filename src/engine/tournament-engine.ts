/**
 * Tournament engine — pure logic for single-elimination 4-player tournaments.
 *
 * Stateless functions for:
 * - Bracket seeding (leaderboard win-rate or random fallback)
 * - State machine transitions (config → semi1 → semi2 → final → champion)
 * - Draw resolution (rematch + coin flip after 2nd draw)
 * - Placement computation
 * - localStorage persistence (save/restore/prefs)
 *
 * No React dependency — all pure functions. Tested independently.
 *
 * Phase 15.
 */

import type { ArchetypeId } from "../archetypes";
import type { LeaderboardEntry } from "../data/leaderboard-types";
import type {
  TournamentConfig,
  TournamentState,
  TournamentMatch,
  MatchResult,
  MatchId,
  TournamentPhase,
  CoinFlipState,
  TournamentPrefs,
} from "../data/tournament-types";
import {
  createInitialMatches,
  computePlacements,
  TOURNAMENT_STATE_KEY,
  TOURNAMENT_PREFS_KEY,
  TOURNAMENT_STALE_MS,
} from "../data/tournament-types";

// === Bracket Seeding ===

/**
 * Seed 4 selected archetypes by leaderboard win rate (descending).
 * Returns [seed1, seed2, seed3, seed4] where seed1 has highest win rate.
 * Falls back to random order when no leaderboard data exists.
 */
export function seedBracket(
  selected: ArchetypeId[],
  rankings: LeaderboardEntry[],
): [ArchetypeId, ArchetypeId, ArchetypeId, ArchetypeId] {
  if (selected.length !== 4) {
    throw new Error(`seedBracket requires exactly 4 archetypes, got ${selected.length}`);
  }

  // Build lookup: archetype → winRate
  const winRateMap = new Map<ArchetypeId, number>();
  for (const entry of rankings) {
    winRateMap.set(entry.id, entry.winRate);
  }

  // Check if we have meaningful data (at least one entry with games played)
  const hasData = selected.some(
    (id) => winRateMap.has(id) && rankings.find((r) => r.id === id)?.totalGames,
  );

  if (!hasData) {
    // Random fallback for fresh installs
    return shuffleArray([...selected]) as [ArchetypeId, ArchetypeId, ArchetypeId, ArchetypeId];
  }

  // Sort by win rate descending (ties broken by alphabetical for determinism)
  const sorted = [...selected].sort((a, b) => {
    const rateA = winRateMap.get(a) ?? 0;
    const rateB = winRateMap.get(b) ?? 0;
    if (rateB !== rateA) return rateB - rateA;
    return a.localeCompare(b);
  });

  return sorted as [ArchetypeId, ArchetypeId, ArchetypeId, ArchetypeId];
}

/** Fisher-Yates shuffle (returns new array) */
function shuffleArray<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// === State Machine ===

/**
 * Create initial tournament state from config.
 * Bracket seeding must be done BEFORE calling this (config.archetypes already seeded).
 */
export function createTournamentState(config: TournamentConfig): TournamentState {
  return {
    phase: "playing",
    config,
    matches: createInitialMatches(config),
    currentMatch: "semi1",
    placements: null,
  };
}

/**
 * Get the next round after completing a match.
 * Returns the next matchId or null if tournament is over.
 */
export function getNextMatchId(completedMatchId: MatchId): MatchId | null {
  switch (completedMatchId) {
    case "semi1": return "semi2";
    case "semi2": return "final";
    case "final": return null;
  }
}

/**
 * Determine what phase to transition to after a match completes.
 */
export function getNextPhase(completedMatchId: MatchId): TournamentPhase {
  const next = getNextMatchId(completedMatchId);
  return next ? "between_matches" : "champion";
}

/**
 * Resolve a match result. Handles draw detection and rematch/coin-flip logic.
 *
 * Returns the updated match (mutates nothing — returns new object).
 *
 * If winner is "draw":
 * - drawCount 0 → status becomes "draw_rematch" (play again)
 * - drawCount 1 → status becomes "coin_flip" (trigger coin flip animation)
 *
 * If winner is red/black: match is complete.
 */
export function resolveMatchResult(
  match: TournamentMatch,
  winner: "red" | "black" | "draw",
  reason: string,
  moveCount: number,
): TournamentMatch {
  if (winner === "draw") {
    const newDrawCount = match.drawCount + 1;
    if (newDrawCount >= 2) {
      // Double draw → coin flip needed
      return {
        ...match,
        drawCount: newDrawCount,
        status: "coin_flip",
      };
    }
    // First draw → rematch
    return {
      ...match,
      drawCount: newDrawCount,
      status: "draw_rematch",
    };
  }

  // Decisive result
  const winnerArchetype = winner === "red" ? match.red : match.black;
  const loserArchetype = winner === "red" ? match.black : match.red;

  return {
    ...match,
    status: "complete",
    result: {
      winner: winnerArchetype,
      loser: loserArchetype,
      reason: reason as MatchResult["reason"],
      moveCount,
      wasRematch: match.drawCount > 0,
    },
  };
}

/**
 * Resolve a coin flip for a double-draw match.
 * Randomly picks one of the two archetypes.
 */
export function resolveCoinFlip(match: TournamentMatch): CoinFlipState {
  const winner = Math.random() < 0.5 ? match.red : match.black;
  return {
    matchId: match.id,
    red: match.red,
    black: match.black,
    winner, // null initially — set after animation
  };
}

/**
 * Apply coin flip result to complete the match.
 */
export function applyCoinFlipResult(
  match: TournamentMatch,
  winner: ArchetypeId,
): TournamentMatch {
  const loser = winner === match.red ? match.black : match.red;
  return {
    ...match,
    status: "complete",
    result: {
      winner,
      loser,
      reason: "coin_flip",
      moveCount: 0,
      wasRematch: true,
    },
  };
}

/**
 * Advance tournament state after a match completes.
 * Updates the bracket with semi-final winners flowing into the final.
 */
export function advanceTournament(state: TournamentState): TournamentState {
  const { matches, currentMatch } = state;
  if (!currentMatch) return state;

  const completedMatch = matches[currentMatch];
  if (completedMatch.status !== "complete" || !completedMatch.result) return state;

  const nextMatchId = getNextMatchId(currentMatch);
  const nextPhase = getNextPhase(currentMatch);

  // If advancing to final, populate final match with semi-final winners
  let updatedMatches = { ...matches };
  if (nextMatchId === "final" && currentMatch === "semi2") {
    const semi1Winner = matches.semi1.result?.winner;
    const semi2Winner = completedMatch.result.winner;
    if (semi1Winner && semi2Winner) {
      updatedMatches = {
        ...updatedMatches,
        final: {
          ...updatedMatches.final,
          red: semi1Winner,
          black: semi2Winner,
        },
      };
    }
  }

  const newState: TournamentState = {
    ...state,
    phase: nextPhase,
    matches: updatedMatches,
    currentMatch: nextMatchId,
  };

  // Compute placements if tournament is complete
  if (nextPhase === "champion") {
    newState.placements = computePlacements(updatedMatches);
    newState.currentMatch = null;
  }

  return newState;
}

/**
 * Start playing the current match (transition from between_matches → playing).
 */
export function startCurrentMatch(state: TournamentState): TournamentState {
  if (!state.currentMatch) return state;

  const match = state.matches[state.currentMatch];
  return {
    ...state,
    phase: "playing",
    matches: {
      ...state.matches,
      [state.currentMatch]: {
        ...match,
        status: "playing",
      },
    },
  };
}

// === localStorage Persistence ===

/** Save tournament state for resume */
export function saveTournamentState(state: TournamentState): void {
  try {
    const stamped = { ...state, savedAt: Date.now() };
    localStorage.setItem(TOURNAMENT_STATE_KEY, JSON.stringify(stamped));
  } catch {
    // localStorage may be full or unavailable
  }
}

/** Load saved tournament state (null if none, invalid, or stale >24h) */
export function loadTournamentState(): TournamentState | null {
  try {
    const raw = localStorage.getItem(TOURNAMENT_STATE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as TournamentState;
    // CR-M1: Validate key fields beyond shallow existence check
    if (
      !state.config ||
      !state.matches ||
      !state.phase ||
      !Array.isArray(state.config.archetypes) ||
      state.config.archetypes.length !== 4 ||
      typeof state.phase !== "string" ||
      !["config", "playing", "between_matches", "coin_flip", "champion"].includes(state.phase) ||
      !state.matches.semi1 ||
      !state.matches.semi2 ||
      !state.matches.final ||
      (state.currentMatch !== null && !["semi1", "semi2", "final"].includes(state.currentMatch))
    ) {
      return null;
    }
    // SC 35: Reject stale tournaments (>24h)
    if (state.savedAt && Date.now() - state.savedAt > TOURNAMENT_STALE_MS) {
      clearTournamentState();
      return null;
    }
    return state;
  } catch {
    return null;
  }
}

/** Clear saved tournament state */
export function clearTournamentState(): void {
  try {
    localStorage.removeItem(TOURNAMENT_STATE_KEY);
  } catch {
    // ignore
  }
}

/** Save tournament config preferences for SC #47 */
export function saveTournamentPrefs(prefs: TournamentPrefs): void {
  try {
    localStorage.setItem(TOURNAMENT_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

/** Load tournament config preferences (null if none) */
export function loadTournamentPrefs(): TournamentPrefs | null {
  try {
    const raw = localStorage.getItem(TOURNAMENT_PREFS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as TournamentPrefs;
  } catch {
    return null;
  }
}
