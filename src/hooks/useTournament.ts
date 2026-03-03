/**
 * useTournament — orchestrates single-elimination tournament bracket.
 *
 * Manages the lifecycle: config → semi1 → transition → semi2 → transition → final → champion.
 * Delegates individual games to useXiangqiGame (not included here — wired by parent).
 * Handles draw resolution (rematch + coin flip with 2s animation).
 * Persists state to localStorage for resume. Remembers config prefs (SC #47).
 *
 * Phase 15.
 */

import { useState, useCallback, useRef, useEffect } from "react";
import type { ArchetypeId } from "../archetypes";
import type { LeaderboardEntry } from "../data/leaderboard-types";
import type { Side } from "../types";
import type {
  TournamentConfig,
  TournamentState,
  CoinFlipState,
  TournamentPrefs,
} from "../data/tournament-types";
import {
  TRANSITION_COUNTDOWN_MS,
  TRANSITION_COUNTDOWN_STEPS,
  COIN_FLIP_MIN_DURATION_MS,
} from "../data/tournament-types";
import {
  seedBracket,
  createTournamentState,
  resolveMatchResult,
  resolveCoinFlip,
  applyCoinFlipResult,
  advanceTournament,
  startCurrentMatch,
  saveTournamentState,
  loadTournamentState,
  clearTournamentState,
  saveTournamentPrefs,
  loadTournamentPrefs,
} from "../engine/tournament-engine";

// === Hook Interface ===

export interface UseTournamentOptions {
  /** Leaderboard rankings for seeding (empty = random fallback) */
  rankings?: LeaderboardEntry[];
}

export interface UseTournamentResult {
  /** Current tournament state (null if not started) */
  state: TournamentState | null;
  /** Whether a saved tournament exists for resume */
  hasSavedTournament: boolean;
  /** Saved preferences for config screen defaults */
  savedPrefs: TournamentPrefs | null;
  /** Active coin flip animation (null if none) */
  coinFlip: CoinFlipState | null;
  /** Transition countdown (seconds remaining, 0 when not in transition) */
  transitionCountdown: number;

  // === Actions ===

  /** Start a new tournament with the given config */
  startTournament: (config: TournamentConfig, rankings: LeaderboardEntry[]) => void;
  /** Resume a saved tournament */
  resumeTournament: () => void;
  /** Discard saved tournament and return to config */
  discardSavedTournament: () => void;
  /** Report a match result (called when a game ends) */
  reportMatchResult: (winner: Side | "draw", reason: string, moveCount: number) => void;
  /** Skip transition countdown and start next match immediately */
  skipTransition: () => void;
  /** Cancel the tournament (with confirmation handled by parent) */
  cancelTournament: () => void;
  /** Get the current match's archetype pair for game setup */
  getCurrentMatchup: () => { red: ArchetypeId; black: ArchetypeId } | null;
}

// === Hook ===

export function useTournament(
  options: UseTournamentOptions = {},
): UseTournamentResult {
  void options; // reserved for future use
  const [state, setState] = useState<TournamentState | null>(null);
  const [hasSavedTournament, setHasSavedTournament] = useState(false);
  const [savedPrefs, setSavedPrefs] = useState<TournamentPrefs | null>(null);
  const [coinFlip, setCoinFlip] = useState<CoinFlipState | null>(null);
  const [transitionCountdown, setTransitionCountdown] = useState(0);

  const transitionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const coinFlipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // === Init: check for saved state + prefs ===
  useEffect(() => {
    const saved = loadTournamentState();
    setHasSavedTournament(saved !== null && saved.phase !== "champion");
    setSavedPrefs(loadTournamentPrefs());
  }, []);

  // === Persist state on every change ===
  useEffect(() => {
    if (state) {
      saveTournamentState(state);
    }
  }, [state]);

  // === Cleanup timers ===
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearInterval(transitionTimerRef.current);
      if (coinFlipTimerRef.current) clearTimeout(coinFlipTimerRef.current);
    };
  }, []);

  // === Start transition countdown ===
  const startTransitionCountdown = useCallback((onComplete: () => void) => {
    let remaining = TRANSITION_COUNTDOWN_STEPS;
    setTransitionCountdown(remaining);

    const stepMs = TRANSITION_COUNTDOWN_MS / TRANSITION_COUNTDOWN_STEPS;
    transitionTimerRef.current = setInterval(() => {
      remaining--;
      setTransitionCountdown(remaining);
      if (remaining <= 0) {
        if (transitionTimerRef.current) clearInterval(transitionTimerRef.current);
        transitionTimerRef.current = null;
        onComplete();
      }
    }, stepMs);
  }, []);

  // === Auto-advance from transition to next match ===
  const advanceToNextMatch = useCallback(() => {
    setState((prev) => {
      if (!prev) return prev;
      return startCurrentMatch(prev);
    });
    setTransitionCountdown(0);
  }, []);

  // === Actions ===

  const startTournament = useCallback(
    (config: TournamentConfig, rankings: LeaderboardEntry[]) => {
      // Seed bracket by win rate
      const seeded = seedBracket([...config.archetypes], rankings);
      const seededConfig: TournamentConfig = { ...config, archetypes: seeded };

      // Save prefs for next time (SC #47)
      saveTournamentPrefs({ difficulty: config.difficulty, speed: config.speed });
      setSavedPrefs({ difficulty: config.difficulty, speed: config.speed });

      const newState = createTournamentState(seededConfig);
      setState(newState);
      setHasSavedTournament(false);
      setCoinFlip(null);
    },
    [],
  );

  const resumeTournament = useCallback(() => {
    const saved = loadTournamentState();
    if (saved) {
      setState(saved);
      setHasSavedTournament(false);

      // If resumed into a transition, start the countdown
      if (saved.phase === "between_matches") {
        startTransitionCountdown(advanceToNextMatch);
      }
    }
  }, [startTransitionCountdown, advanceToNextMatch]);

  const discardSavedTournament = useCallback(() => {
    clearTournamentState();
    setHasSavedTournament(false);
    setState(null);
  }, []);

  const reportMatchResult = useCallback(
    (winner: Side | "draw", reason: string, moveCount: number) => {
      setState((prev) => {
        if (!prev || !prev.currentMatch) return prev;

        const matchId = prev.currentMatch;
        const currentMatch = prev.matches[matchId];

        // Resolve the match (handles draw counting)
        const resolved = resolveMatchResult(currentMatch, winner, reason, moveCount);

        let newState: TournamentState = {
          ...prev,
          matches: {
            ...prev.matches,
            [matchId]: resolved,
          },
        };

        if (resolved.status === "coin_flip") {
          // Trigger coin flip animation
          const flip = resolveCoinFlip(resolved);
          // Set coin flip state — winner is determined but hidden until animation completes
          setCoinFlip(flip);
          newState.phase = "coin_flip";

          // After 2s animation, reveal result and complete match
          coinFlipTimerRef.current = setTimeout(() => {
            setCoinFlip((prev) => (prev ? { ...prev, winner: flip.winner } : null));

            setState((prevState) => {
              if (!prevState || !prevState.currentMatch) return prevState;
              const m = prevState.matches[prevState.currentMatch];
              const completed = applyCoinFlipResult(m, flip.winner!);
              const withResult: TournamentState = {
                ...prevState,
                matches: {
                  ...prevState.matches,
                  [prevState.currentMatch]: completed,
                },
              };
              const advanced = advanceTournament(withResult);

              if (advanced.phase === "between_matches") {
                startTransitionCountdown(advanceToNextMatch);
              }

              setCoinFlip(null);
              return advanced;
            });
          }, COIN_FLIP_MIN_DURATION_MS);

          return newState;
        }

        if (resolved.status === "draw_rematch") {
          // Rematch: reset match to playing, keep drawCount
          newState.matches = {
            ...newState.matches,
            [matchId]: {
              ...resolved,
              status: "playing",
            },
          };
          return newState;
        }

        if (resolved.status === "complete") {
          // Advance tournament bracket
          const advanced = advanceTournament(newState);

          if (advanced.phase === "between_matches") {
            startTransitionCountdown(advanceToNextMatch);
          }

          return advanced;
        }

        return newState;
      });
    },
    [startTransitionCountdown, advanceToNextMatch],
  );

  const skipTransition = useCallback(() => {
    if (transitionTimerRef.current) {
      clearInterval(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    advanceToNextMatch();
  }, [advanceToNextMatch]);

  const cancelTournament = useCallback(() => {
    if (transitionTimerRef.current) clearInterval(transitionTimerRef.current);
    if (coinFlipTimerRef.current) clearTimeout(coinFlipTimerRef.current);
    clearTournamentState();
    setState(null);
    setCoinFlip(null);
    setTransitionCountdown(0);
    setHasSavedTournament(false);
  }, []);

  const getCurrentMatchup = useCallback((): {
    red: ArchetypeId;
    black: ArchetypeId;
  } | null => {
    if (!state || !state.currentMatch) return null;
    const match = state.matches[state.currentMatch];
    return { red: match.red, black: match.black };
  }, [state]);

  return {
    state,
    hasSavedTournament,
    savedPrefs,
    coinFlip,
    transitionCountdown,
    startTournament,
    resumeTournament,
    discardSavedTournament,
    reportMatchResult,
    skipTransition,
    cancelTournament,
    getCurrentMatchup,
  };
}
