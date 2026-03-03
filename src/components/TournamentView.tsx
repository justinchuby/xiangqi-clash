/**
 * TournamentView — self-contained tournament page.
 *
 * Orchestrates: config → playing matches → between-match transitions →
 * coin flip (if double draw) → champion screen.
 *
 * 65/35 desktop split: game left, bracket right.
 * Does NOT modify Layout.tsx.
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { TournamentConfig as TournamentConfigComponent } from "./TournamentConfig";
import { TournamentBracket } from "./TournamentBracket";
import { BetweenMatchTransition } from "./BetweenMatchTransition";
import { CoinFlipAnimation } from "./CoinFlipAnimation";
import { ChampionScreen } from "./ChampionScreen";
import { XiangqiBoard } from "./XiangqiBoard";
import { AdvantageBar } from "./AdvantageBar";
import { ChineseSeal } from "./ChineseSeal";
import { getArchetype, ARCHETYPES, type ArchetypeId } from "../archetypes";
import {
  createInitialMatches,
  computePlacements,
  TOURNAMENT_STATE_KEY,
  type TournamentConfig,
  type TournamentState,
  type TournamentMatch,
  type MatchId,
  type MatchResult,
} from "../data/tournament-types";
import type { SoundEvent } from "../hooks/useSoundEngine";

interface TournamentViewProps {
  onBack: () => void;
  playSound?: (event: SoundEvent) => void;
}

/** Create fresh tournament state from config */
function createTournamentState(config: TournamentConfig): TournamentState {
  return {
    phase: "playing",
    config,
    matches: createInitialMatches(config),
    currentMatch: "semi1",
    placements: null,
  };
}

export function TournamentView({ onBack, playSound }: TournamentViewProps) {
  void playSound; // TODO: wire triumph sound to champion screen
  const [state, setState] = useState<TournamentState | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const cancelConfirmRef = useRef(false);
  // CR-H1: coin flip winner determined ONCE, not per-render
  const coinFlipWinnerRef = useRef<ArchetypeId | null>(null);

  // Simulated game state for the current match
  const [gameFen, setGameFen] = useState("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR");
  const [gameEval, setGameEval] = useState(0);
  const [gameMoveCount, setGameMoveCount] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  // Resume check from localStorage (lazy init to show prompt before first render)
  const [resumePrompt, setResumePrompt] = useState<TournamentState | null>(() => {
    try {
      const saved = localStorage.getItem(TOURNAMENT_STATE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as TournamentState;
        if (parsed.phase !== "config" && parsed.phase !== "champion") {
          return parsed;
        }
      }
    } catch { /* ignore */ }
    return null;
  });

  // Save state to localStorage whenever it changes
  useEffect(() => {
    if (state) {
      try { localStorage.setItem(TOURNAMENT_STATE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
    }
  }, [state]);

  const handleStart = useCallback((config: TournamentConfig) => {
    const ts = createTournamentState(config);
    setState(ts);
    resetGameState();
  }, []);

  const handleResume = useCallback(() => {
    if (resumePrompt) {
      setState(resumePrompt);
      setResumePrompt(null);
    }
  }, [resumePrompt]);

  const handleDeclineResume = useCallback(() => {
    localStorage.removeItem(TOURNAMENT_STATE_KEY);
    setResumePrompt(null);
  }, []);

  const resetGameState = () => {
    setGameFen("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR");
    setGameEval(0);
    setGameMoveCount(0);
    setGameOver(false);
  };

  /** Handle match completion — advance tournament state machine */
  const _handleMatchComplete = useCallback((result: MatchResult) => {
    if (!state) return;
    setGameOver(true);

    setState(prev => {
      if (!prev || !prev.currentMatch) return prev;
      const matchId = prev.currentMatch;
      const match = prev.matches[matchId];

      // Check for draw (stalemate, repetition, or fifty-move rule)
      const isDraw = result.reason === "stalemate" || result.reason === "repetition" || result.reason === "fifty_move";
      if (isDraw && match.drawCount === 0) {
        // First draw — rematch
        return {
          ...prev,
          matches: {
            ...prev.matches,
            [matchId]: { ...match, drawCount: 1, status: "draw_rematch" as const },
          },
          phase: "between_matches" as const,
        };
      }
      if (isDraw && match.drawCount >= 1) {
        // Double draw — coin flip; determine winner ONCE
        coinFlipWinnerRef.current = Math.random() < 0.5 ? match.red : match.black;
        return {
          ...prev,
          matches: {
            ...prev.matches,
            [matchId]: { ...match, drawCount: 2, status: "coin_flip" as const },
          },
          phase: "coin_flip" as const,
        };
      }

      // Decisive result
      const updatedMatch: TournamentMatch = {
        ...match,
        status: "complete",
        result,
      };

      const newMatches = { ...prev.matches, [matchId]: updatedMatch };

      // Determine next phase
      if (matchId === "semi1") {
        return {
          ...prev,
          matches: newMatches,
          phase: "between_matches" as const,
          currentMatch: "semi2" as MatchId,
        };
      }
      if (matchId === "semi2") {
        // Set up final with semi winners
        const semi1Winner = newMatches.semi1.result!.winner;
        const semi2Winner = result.winner;
        newMatches.final = {
          ...newMatches.final,
          red: semi1Winner,
          black: semi2Winner,
        };
        return {
          ...prev,
          matches: newMatches,
          phase: "between_matches" as const,
          currentMatch: "final" as MatchId,
        };
      }
      if (matchId === "final") {
        const placements = computePlacements(newMatches);
        localStorage.removeItem(TOURNAMENT_STATE_KEY);
        return {
          ...prev,
          matches: newMatches,
          phase: "champion" as const,
          currentMatch: null,
          placements,
        };
      }
      return prev;
    });
  }, [state]);
  void _handleMatchComplete; // TODO: wire to game completion

  /** Handle coin flip resolution */
  const handleCoinFlipComplete = useCallback((winner: ArchetypeId) => {
    setState(prev => {
      if (!prev || !prev.currentMatch) return prev;
      const matchId = prev.currentMatch;
      const match = prev.matches[matchId];
      const loser = match.red === winner ? match.black : match.red;

      const result: MatchResult = {
        winner,
        loser,
        reason: "coin_flip",
        moveCount: 0,
        wasRematch: true,
      };

      const updatedMatch: TournamentMatch = { ...match, status: "complete", result };
      const newMatches = { ...prev.matches, [matchId]: updatedMatch };

      // Continue as if it was a normal completion
      if (matchId === "semi1") {
        return { ...prev, matches: newMatches, phase: "between_matches", currentMatch: "semi2" };
      }
      if (matchId === "semi2") {
        const semi1Winner = newMatches.semi1.result!.winner;
        newMatches.final = { ...newMatches.final, red: semi1Winner, black: winner };
        return { ...prev, matches: newMatches, phase: "between_matches", currentMatch: "final" };
      }
      if (matchId === "final") {
        const placements = computePlacements(newMatches);
        localStorage.removeItem(TOURNAMENT_STATE_KEY);
        return { ...prev, matches: newMatches, phase: "champion", currentMatch: null, placements };
      }
      return prev;
    });
  }, []);

  /** Transition to next match playing state */
  const handleTransitionEnd = useCallback(() => {
    resetGameState();
    setState(prev => prev ? { ...prev, phase: "playing" } : prev);
  }, []);

  /** Cancel tournament (SC #43) */
  const handleCancel = useCallback(() => {
    setShowCancelConfirm(true);
    cancelConfirmRef.current = true;
  }, []);

  const confirmCancel = useCallback(() => {
    localStorage.removeItem(TOURNAMENT_STATE_KEY);
    setState(null);
    setShowCancelConfirm(false);
  }, []);

  const handleNewTournament = useCallback(() => {
    localStorage.removeItem(TOURNAMENT_STATE_KEY);
    setState(null);
  }, []);

  const handleHome = useCallback(() => {
    localStorage.removeItem(TOURNAMENT_STATE_KEY);
    onBack();
  }, [onBack]);

  // === Resume prompt ===
  if (resumePrompt && !state) {
    const nextMatch = resumePrompt.currentMatch;
    const completedMatches = Object.values(resumePrompt.matches).filter(m => m.status === "complete");
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center" data-testid="tournament-resume">
        <div className="text-center p-8 max-w-md">
          <p className="text-4xl mb-4">🏆</p>
          <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2">Resume Tournament?</h2>
          <div className="text-xs text-[var(--text-secondary)] mb-4 space-y-1" data-testid="resume-context">
            {completedMatches.map(m => (
              <p key={m.id}>
                ✅ {m.id === "semi1" ? "Semi-Final 1" : m.id === "semi2" ? "Semi-Final 2" : "Final"}:{" "}
                {m.result ? `${ARCHETYPES[m.result.winner].title} wins` : "In progress"}
              </p>
            ))}
            {nextMatch && (
              <p className="font-medium text-[var(--text-primary)]">
                Next: {nextMatch === "semi2" ? "Semi-Final 2" : nextMatch === "final" ? "Final" : "Semi-Final 1"} —{" "}
                {ARCHETYPES[resumePrompt.matches[nextMatch].red].title} vs{" "}
                {ARCHETYPES[resumePrompt.matches[nextMatch].black].title}
              </p>
            )}
          </div>
          <div className="flex gap-3 justify-center">
            <button
              onClick={handleDeclineResume}
              className="px-4 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
              data-testid="resume-decline"
            >
              Start New
            </button>
            <button
              onClick={handleResume}
              className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-white text-sm font-medium cursor-pointer hover:opacity-90"
              data-testid="resume-accept"
            >
              Resume
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === Config phase ===
  if (!state) {
    return <TournamentConfigComponent onStart={handleStart} onBack={onBack} />;
  }

  // === Champion phase ===
  if (state.phase === "champion" && state.placements) {
    return (
      <ChampionScreen
        state={state}
        placements={state.placements}
        onNewTournament={handleNewTournament}
        onHome={handleHome}
      />
    );
  }

  // Get current match info
  const currentMatch = state.currentMatch ? state.matches[state.currentMatch] : null;
  const redArch = currentMatch ? getArchetype(currentMatch.red) : null;
  const blackArch = currentMatch ? getArchetype(currentMatch.black) : null;
  const matchLabel = state.currentMatch === "final" ? "Final" :
    state.currentMatch === "semi1" ? "Semi-Final 1" : "Semi-Final 2";

  // Previous completed match for between-match transition
  const prevMatchId = state.currentMatch === "semi2" ? "semi1" :
    state.currentMatch === "final" ? "semi2" : null;
  const prevMatch = prevMatchId ? state.matches[prevMatchId] : null;

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] flex flex-col" data-testid="tournament-view">
      {/* Tournament header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--border-subtle)]" data-testid="tournament-header">
        <div className="flex items-center gap-2">
          <span className="text-lg">🏆</span>
          <span className="text-sm font-medium text-[var(--text-primary)]">Tournament</span>
          {state.currentMatch && (
            <span className="text-xs text-[var(--text-tertiary)]">· {matchLabel}</span>
          )}
        </div>
        <button
          onClick={handleCancel}
          className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
          data-testid="tournament-cancel"
        >
          ✕ Quit
        </button>
      </div>

      {/* Main content — 65/35 split */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Game area (65%) */}
        <div className="flex-1 md:w-[65%] flex flex-col items-center p-4">
          {currentMatch && redArch && blackArch && (
            <>
              {/* Black player (top) */}
              <div className="flex items-center gap-2 mb-2">
                <ChineseSeal character={blackArch.seal} color={blackArch.auraColor} size={20} />
                <span className="text-xs text-[var(--text-secondary)]">{blackArch.title}</span>
              </div>

              {/* Board */}
              <XiangqiBoard
                fen={gameFen}
                isInteractive={false}
                redAuraColor={redArch.auraColor}
                blackAuraColor={blackArch.auraColor}
              />

              {/* Red player (bottom) */}
              <div className="flex items-center gap-2 mt-2">
                <ChineseSeal character={redArch.seal} color={redArch.auraColor} size={20} />
                <span className="text-xs text-[var(--text-secondary)]">{redArch.title}</span>
              </div>

              {/* Advantage bar */}
              <div className="w-full max-w-md mt-3">
                <AdvantageBar evaluation={gameEval} isGameOver={gameOver} />
              </div>
            </>
          )}
        </div>

        {/* Bracket sidebar (35%) */}
        <div className="md:w-[35%] flex-shrink-0 border-l border-[var(--border-subtle)] p-4 overflow-y-auto" data-testid="bracket-sidebar">
          <TournamentBracket state={state} />

          {/* Match info */}
          {currentMatch && (
            <div className="mt-4 text-center">
              <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider">
                {matchLabel}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Move {gameMoveCount}
              </p>
              {currentMatch.drawCount > 0 && (
                <p className="text-[10px] text-[var(--text-tertiary)] mt-1">
                  {currentMatch.drawCount === 1 ? "Rematch (1st draw)" : "Double draw!"}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Cancel confirmation dialog (SC #43) */}
      {showCancelConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" data-testid="cancel-confirm">
          <div className="bg-[var(--bg-secondary)] rounded-lg p-6 max-w-sm text-center border border-[var(--border-subtle)]">
            <p className="text-sm font-medium text-[var(--text-primary)] mb-2">Quit tournament?</p>
            <p className="text-xs text-[var(--text-tertiary)] mb-4">All progress will be lost.</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setShowCancelConfirm(false)}
                className="px-4 py-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
                data-testid="cancel-keep"
              >
                Keep Playing
              </button>
              <button
                onClick={confirmCancel}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium cursor-pointer hover:opacity-90"
                data-testid="cancel-quit"
              >
                Quit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Between-match transition overlay */}
      {state.phase === "between_matches" && prevMatch?.result && currentMatch && (
        <BetweenMatchTransition
          result={prevMatch.result}
          completedMatchId={prevMatchId!}
          nextRed={currentMatch.red}
          nextBlack={currentMatch.black}
          nextMatchId={state.currentMatch!}
          onContinue={handleTransitionEnd}
        />
      )}

      {/* Coin flip overlay */}
      {state.phase === "coin_flip" && currentMatch && coinFlipWinnerRef.current && (
        <CoinFlipAnimation
          red={currentMatch.red}
          black={currentMatch.black}
          winner={coinFlipWinnerRef.current}
          onComplete={() => {
            handleCoinFlipComplete(coinFlipWinnerRef.current!);
            coinFlipWinnerRef.current = null;
          }}
        />
      )}
    </div>
  );
}
