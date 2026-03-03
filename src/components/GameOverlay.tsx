/**
 * Game overlay — covers the board for paused and game-over states.
 *
 * Phase 1: no mottos, no player cards. Shows winner (Red/Black wins by
 * checkmate) or Draw/Stalemate, with a "New Game" button that resets
 * to the GameSetup screen.
 */

import { useTranslation } from "react-i18next";
import type { GameResult } from "../types";
import { RED_CHARS, BLACK_CHARS } from "../types";
import type { PieceType } from "../types";
import type { DifficultyLevel } from "../difficulty";
import { ShareButton } from "./ShareButton";

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  casual: "🌱 Casual",
  standard: "⚔️ Standard",
  challenging: "🔥 Challenging",
  master: "👑 Master",
};

export interface GameOverlayProps {
  status: "paused" | "game_over";
  result: GameResult | null;
  capturedPieces: { red: string[]; black: string[] };
  gameDuration: number | null;
  moveCount: number;
  onResumeGame: () => void;
  onNewGame: () => void;
  /** Restart with same mottos */
  onQuickRematch?: () => void;
  /** Winning archetype's aura color for victory effect */
  winnerAuraColor?: string;
  /** Player configs for personalized game-over copy */
  players?: { red: { name: string; isHuman?: boolean }; black: { name: string; isHuman?: boolean } };
  /** Personalized "Next Challenge" line from match history */
  nextChallenge?: string | null;
  /** Open the stats overlay */
  onOpenStats?: () => void;
  /** Match highlights from the just-completed game */
  matchHighlights?: { brilliantMoves: number; blunders: number; captureCount: number } | null;
  /** Clock: human remaining time in ms (for game-over display) */
  clockHumanTimeMs?: number;
  /** Clock: AI final elapsed time in ms */
  clockAiElapsedMs?: number;
  /** Clock: whether time control was enabled */
  clockIsEnabled?: boolean;
  /** Difficulty level for the game (Phase 10) */
  difficulty?: import("../difficulty").DifficultyLevel;
  /** Replay URL for sharing (Phase 11) */
  replayUrl?: string;
  /** Opening name for game-over summary (SC#39, Phase 16) */
  openingName?: string;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

function getResultTitle(result: GameResult, t: (key: string) => string): string {
  if (result.winner === "draw") {
    switch (result.reason) {
      case "stalemate": return t("status.stalemate");
      case "repetition": return t("gameOver.drawByRepetition");
      case "insufficient_material": return t("gameOver.drawInsufficientMaterial");
      default: return t("status.draw");
    }
  }
  if (result.reason === "timeout") return t("status.timeout");
  return t("status.checkmate");
}

function getResultEmoji(result: GameResult): string {
  if (result.winner === "draw") return "🤝";
  if (result.reason === "timeout") return "⏰";
  return "👑";
}

export function GameOverlay({
  status,
  result,
  capturedPieces,
  gameDuration,
  moveCount,
  onResumeGame,
  onNewGame,
  onQuickRematch,
  winnerAuraColor,
  players,
  nextChallenge,
  onOpenStats,
  matchHighlights,
  clockHumanTimeMs,
  clockAiElapsedMs,
  clockIsEnabled,
  difficulty,
  replayUrl,
  openingName,
}: GameOverlayProps) {
  const { t } = useTranslation();

  // Paused overlay
  if (status === "paused") {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm z-30 rounded-xl">
        <div className="text-center">
          <p className="text-2xl font-bold text-[var(--text-primary)] mb-4">
            {t("gameOver.paused")}
          </p>
          <button
            onClick={onResumeGame}
            className="px-6 py-2 rounded-full text-white font-medium cursor-pointer"
            style={{
              background:
                "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
            }}
          >
            {t("controls.resume")}
          </button>
        </div>
      </div>
    );
  }

  // Game over overlay
  if (status === "game_over" && result) {
    const winnerSide = result.winner !== "draw" ? result.winner : null;

    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm z-30 rounded-xl">
        {/* Victory aura — winning archetype color consumes the board */}
        {winnerAuraColor && (
          <div
            className="absolute inset-0 rounded-xl pointer-events-none"
            style={{
              background: `radial-gradient(ellipse at center, ${winnerAuraColor}33, transparent 70%)`,
              animation: "victory-aura 2s ease-out forwards",
            }}
          />
        )}
        <div
          className="text-center max-w-sm"
          style={{ animation: "slide-up 400ms ease-out" }}
        >
          <p className="text-4xl mb-2">{getResultEmoji(result)}</p>
          <p className="text-2xl font-bold text-[var(--text-primary)] mb-1">
            {getResultTitle(result, t)}
          </p>

          {winnerSide && (
            <p
              className="text-lg font-semibold mb-1"
              style={{
                color: `var(--player-${winnerSide}-primary)`,
              }}
            >
              {players?.[winnerSide]?.isHuman
                ? t("gameOver.youWin")
                : players
                  ? t("gameOver.playerWins", { name: players[winnerSide].name })
                  : winnerSide === "red" ? t("gameOver.redWins") : t("gameOver.blackWins")}
            </p>
          )}

          {/* Difficulty context — SC #29 */}
          {difficulty && difficulty !== "standard" && winnerSide && players && (
            <p className="text-xs text-[var(--text-secondary)] mb-4" data-testid="difficulty-context">
              {players[winnerSide]?.isHuman
                ? `${t("gameOver.onDifficulty", { difficulty: DIFFICULTY_LABELS[difficulty] })}!`
                : t("gameOver.onDifficulty", { difficulty: DIFFICULTY_LABELS[difficulty] })}
            </p>
          )}
          {/* Spacer when no difficulty shown */}
          {(!difficulty || difficulty === "standard" || !winnerSide) && winnerSide && (
            <div className="mb-3" />
          )}

          {!winnerSide && result && players && (
            <p className="text-sm text-[var(--text-secondary)] mb-4">
              {t("gameOver.drawTitle")}
            </p>
          )}

          {/* Stats */}
          <div
            className="rounded-xl p-4 mb-6 text-left text-sm"
            style={{
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="flex justify-between mb-1">
              <span className="text-[var(--text-tertiary)]">{t("gameOver.moves")}</span>
              <span className="text-[var(--text-primary)] tabular-nums">{moveCount}</span>
            </div>
            {openingName && (
              <div className="flex justify-between mb-1" data-testid="opening-summary">
                <span className="text-[var(--text-tertiary)]">{t("gameOver.opening")}</span>
                <span className="text-[var(--text-primary)] text-xs truncate ml-2">{openingName}</span>
              </div>
            )}
            {gameDuration !== null && (
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-tertiary)]">{t("gameOver.duration")}</span>
                <span className="text-[var(--text-primary)]">
                  {formatDuration(gameDuration)}
                </span>
              </div>
            )}
            {clockIsEnabled && (
              <>
                <div className="flex justify-between mb-1">
                  <span className="text-[var(--text-tertiary)]">{t("gameOver.yourTime")}</span>
                  <span className={`text-[var(--text-primary)] tabular-nums font-mono ${(clockHumanTimeMs ?? 0) <= 0 ? "text-red-400" : ""}`}>
                    {formatDuration(Math.ceil((clockHumanTimeMs ?? 0) / 1000))}
                  </span>
                </div>
                <div className="flex justify-between mb-1">
                  <span className="text-[var(--text-tertiary)]">{t("gameOver.aiThinking")}</span>
                  <span className="text-[var(--text-secondary)] tabular-nums font-mono">
                    {((clockAiElapsedMs ?? 0) / 1000).toFixed(1)}s
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between mb-1">
              <span className="text-[var(--text-tertiary)]">{t("gameOver.redCaptured")}</span>
              <span className="text-[var(--text-primary)]">
                {capturedPieces.red
                  .map((p) => RED_CHARS[p as PieceType] ?? p)
                  .join(" ") || "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-tertiary)]">{t("gameOver.blackCaptured")}</span>
              <span className="text-[var(--text-primary)]">
                {capturedPieces.black
                  .map((p) => BLACK_CHARS[p as PieceType] ?? p)
                  .join(" ") || "—"}
              </span>
            </div>
          </div>

          {/* Match Recorded bridge card */}
          <div
            className="rounded-lg px-3 py-2 mb-4 flex items-center gap-2 text-xs"
            style={{
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-subtle)",
              animation: "fade-in 400ms ease-out 300ms both",
            }}
          >
            <span className="text-emerald-400">✅</span>
            <span className="text-[var(--text-secondary)]">
              {t("gameOver.matchRecorded")}
              {matchHighlights && (
                <span className="ml-1 text-[var(--text-tertiary)]">
                  — {moveCount} moves
                  {matchHighlights.brilliantMoves > 0 &&
                    `, ${matchHighlights.brilliantMoves} brilliant`}
                  {matchHighlights.captureCount > 0 &&
                    `, ${matchHighlights.captureCount} captures`}
                </span>
              )}
            </span>
          </div>

          {/* Action buttons */}
          <div className="flex gap-3 justify-center">
            {onQuickRematch && (
              <button
                onClick={onQuickRematch}
                className="px-6 py-3 rounded-full text-white font-bold cursor-pointer transition-transform hover:scale-105 active:scale-95"
                style={{
                  background:
                    "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
                  boxShadow: "0 4px 24px rgba(239, 68, 68, 0.3)",
                }}
              >
                {t("gameOver.quickRematch")}
              </button>
            )}
            <button
              onClick={onNewGame}
              className="px-6 py-3 rounded-full font-bold cursor-pointer transition-transform hover:scale-105 active:scale-95"
              style={{
                background: "var(--bg-tertiary)",
                color: "var(--text-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {t("gameOver.newChampions")}
            </button>
          </div>

          {/* Share Game button (Phase 11) */}
          {replayUrl && (
            <ShareButton url={replayUrl} className="mt-3" />
          )}

          {/* Next Challenge — personalized retention hook */}
          {nextChallenge && (
            <p className="text-sm text-[var(--text-secondary)] mt-4 italic text-center">
              {nextChallenge}
            </p>
          )}

          {/* View Stats link — fades in after 2s delay */}
          {onOpenStats && (
            <button
              onClick={onOpenStats}
              className="text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] mt-3 cursor-pointer underline"
              style={{
                animation: "fade-in 500ms ease-out 2s both",
              }}
            >
              {t("gameOver.viewStats")}
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}
