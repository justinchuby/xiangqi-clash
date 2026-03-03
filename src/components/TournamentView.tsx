/**
 * TournamentView — self-contained tournament page.
 *
 * Orchestrates: config → playing matches → between-match transitions →
 * coin flip (if double draw) → champion screen.
 *
 * Uses useTournament hook for state, useXiangqiGame + useWebSocket for live games.
 * 65/35 desktop split: game left, bracket right.
 */

import { useCallback, useEffect, useRef } from "react";
import { TournamentConfig as TournamentConfigComponent } from "./TournamentConfig";
import { TournamentBracket } from "./TournamentBracket";
import { TournamentHeader } from "./TournamentHeader";
import { TournamentResumePrompt } from "./TournamentResumePrompt";
import { AbandonTournamentDialog } from "./AbandonTournamentDialog";
import { BetweenMatchTransition } from "./BetweenMatchTransition";
import { CoinFlipAnimation } from "./CoinFlipAnimation";
import { ChampionScreen } from "./ChampionScreen";
import { XiangqiBoard } from "./XiangqiBoard";
import { AdvantageBar } from "./AdvantageBar";
import { ChineseSeal } from "./ChineseSeal";
import { getArchetype } from "../archetypes";
import { useTournament } from "../hooks/useTournament";
import { useXiangqiGame } from "../hooks/useXiangqiGame";
import { useWebSocket } from "../hooks/useWebSocket";
import { submitTournamentMatch } from "../hooks/submitTournamentMatch";
import type { WSServerMessage } from "../types";
import type { TournamentConfig, MatchId } from "../data/tournament-types";
import type { SoundEvent } from "../hooks/useSoundEngine";
import { useState } from "react";

interface TournamentViewProps {
  onBack: () => void;
  playSound?: (event: SoundEvent) => void;
  /** Called when hovering an archetype in config (voice preview) */
  onArchetypeHover?: (id: import("../types").ArchetypeId | null) => void;
}

export function TournamentView({ onBack, playSound, onArchetypeHover }: TournamentViewProps) {
  // === Tournament orchestration (useTournament is the single source of truth) ===
  const tournament = useTournament();
  const {
    state,
    hasSavedTournament,
    coinFlip,
    startTournament,
    resumeTournament,
    discardSavedTournament,
    reportMatchResult,
    skipTransition,
    cancelTournament,
    getCurrentMatchup,
  } = tournament;

  // === Abandon dialog state ===
  const [showAbandon, setShowAbandon] = useState(false);

  // === WebSocket — route game messages to useXiangqiGame ===
  const gameHandlerRef = useRef<((msg: WSServerMessage) => void) | null>(null);

  const ws = useWebSocket({
    onMessage: useCallback((msg: WSServerMessage) => {
      gameHandlerRef.current?.(msg);
    }, []),
    onConnectionChange: useCallback((connected: boolean) => {
      console.log(`Tournament WS ${connected ? "connected" : "disconnected"}`);
    }, []),
  });

  // === Game loop — plays each individual match ===
  const game = useXiangqiGame({
    speed: state?.config.speed ?? "medium",
    onRequestMove: useCallback(
      (params: Parameters<typeof ws.requestMove>[0]) => {
        ws.requestMove(params);
      },
      [ws.requestMove],
    ),
  });

  // Wire game message handler (ref pattern avoids stale closure)
  gameHandlerRef.current = game.handleServerMessage;

  // === Bridge: game over → tournament result ===
  const reportedMatchRef = useRef<string | null>(null);
  // CR-M3: ref for fresh state access inside setTimeout
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (
      game.status === "game_over" &&
      game.gameResult &&
      state?.phase === "playing" && // CR-B1: only report during playing phase
      state.currentMatch &&
      reportedMatchRef.current !== state.currentMatch
    ) {
      reportedMatchRef.current = state.currentMatch;
      const matchId = state.currentMatch;
      const difficulty = state.config.difficulty;
      const { winner, reason } = game.gameResult;
      reportMatchResult(winner, reason, game.moveCount);

      // Submit to leaderboard (H6) — use ref for fresh state after tournament advances
      if (winner !== "draw") {
        setTimeout(() => {
          const fresh = stateRef.current;
          const updatedMatch = fresh?.matches[matchId];
          if (updatedMatch?.result) {
            submitTournamentMatch(updatedMatch, difficulty);
          }
        }, 200);
      }
    }
  }, [game.status, game.gameResult, game.moveCount, state, reportMatchResult]);

  // === Bridge: tournament phase → start game ===
  const lastStartedMatchRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      state?.phase === "playing" &&
      state.currentMatch &&
      lastStartedMatchRef.current !== state.currentMatch
    ) {
      lastStartedMatchRef.current = state.currentMatch;
      game.resetGame();
      // Small delay so reset is applied before start
      setTimeout(() => {
        game.startGame();
      }, 50);
    }
  }, [state?.phase, state?.currentMatch, game.resetGame, game.startGame]);

  // === Play triumph sound on champion phase ===
  useEffect(() => {
    if (state?.phase === "champion" && playSound) {
      playSound("triumph");
    }
  }, [state?.phase, playSound]);

  // === Handlers ===

  const handleStart = useCallback((config: TournamentConfig) => {
    reportedMatchRef.current = null;
    lastStartedMatchRef.current = null;
    startTournament(config, []);
  }, [startTournament]);

  const handleResume = useCallback(() => {
    reportedMatchRef.current = null;
    lastStartedMatchRef.current = null;
    resumeTournament();
  }, [resumeTournament]);

  const handleDiscardResume = useCallback(() => {
    discardSavedTournament();
  }, [discardSavedTournament]);

  const handleAbandonConfirm = useCallback(() => {
    setShowAbandon(false);
    cancelTournament();
    game.resetGame();
    onBack();
  }, [cancelTournament, game.resetGame, onBack]);

  const handleNewTournament = useCallback(() => {
    reportedMatchRef.current = null;
    lastStartedMatchRef.current = null;
    cancelTournament();
    game.resetGame();
  }, [cancelTournament, game.resetGame]);

  const handleHome = useCallback(() => {
    cancelTournament();
    game.resetGame();
    onBack();
  }, [cancelTournament, game.resetGame, onBack]);

  const handleTransitionEnd = useCallback(() => {
    reportedMatchRef.current = null;
    skipTransition();
  }, [skipTransition]);

  // === Resume prompt ===
  if (hasSavedTournament && !state) {
    return (
      <TournamentResumePrompt
        onResume={handleResume}
        onStartNew={handleDiscardResume}
        onDismiss={handleDiscardResume}
      />
    );
  }

  // === Config phase ===
  if (!state) {
    return <TournamentConfigComponent onStart={handleStart} onBack={onBack} onArchetypeHover={onArchetypeHover} />;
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
  const matchup = getCurrentMatchup();
  const currentMatch = state.currentMatch ? state.matches[state.currentMatch] : null;
  const redArch = matchup ? getArchetype(matchup.red) : null;
  const blackArch = matchup ? getArchetype(matchup.black) : null;

  // Previous completed match for between-match transition
  const prevMatchId: MatchId | null = state.currentMatch === "semi2" ? "semi1" :
    state.currentMatch === "final" ? "semi2" : null;
  const prevMatch = prevMatchId ? state.matches[prevMatchId] : null;

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] flex flex-col" data-testid="tournament-view">
      {/* Tournament header (replaces inline header — H5) */}
      <TournamentHeader state={state} onAbandon={() => setShowAbandon(true)} />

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
                {game.thinking?.player === "black" && (
                  <span className="text-[10px] text-[var(--text-tertiary)] animate-pulse">thinking…</span>
                )}
              </div>

              {/* Board — live game via useXiangqiGame */}
              <XiangqiBoard
                fen={game.fen}
                isInteractive={false}
                redAuraColor={redArch.auraColor}
                blackAuraColor={blackArch.auraColor}
                lastMove={game.lastMove ?? undefined}
              />

              {/* Red player (bottom) */}
              <div className="flex items-center gap-2 mt-2">
                <ChineseSeal character={redArch.seal} color={redArch.auraColor} size={20} />
                <span className="text-xs text-[var(--text-secondary)]">{redArch.title}</span>
                {game.thinking?.player === "red" && (
                  <span className="text-[10px] text-[var(--text-tertiary)] animate-pulse">thinking…</span>
                )}
              </div>

              {/* Advantage bar */}
              <div className="w-full max-w-md mt-3">
                <AdvantageBar evaluation={game.evaluation} isGameOver={game.status === "game_over"} />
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
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Move {game.moveCount}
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

      {/* Abandon dialog (replaces inline cancel — H5, SC #43) */}
      <AbandonTournamentDialog
        isOpen={showAbandon}
        onConfirm={handleAbandonConfirm}
        onCancel={() => setShowAbandon(false)}
      />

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
      {state.phase === "coin_flip" && coinFlip && currentMatch && (
        <CoinFlipAnimation
          red={currentMatch.red}
          black={currentMatch.black}
          winner={coinFlip.winner ?? currentMatch.red}
          onComplete={() => {
            // Coin flip resolution is handled by useTournament hook's internal timer
          }}
        />
      )}
    </div>
  );
}
