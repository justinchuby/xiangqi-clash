/**
 * Game overlay — covers the board for landing, config, paused, and game-over states.
 *
 * Delegates to MottoEditor for the config flow. Handles pause and game-over screens.
 */

import type { GameResult, PlayerConfig } from "../types";
import { RED_CHARS, BLACK_CHARS } from "../types";

export interface GameOverlayProps {
  status: "landing" | "configuring" | "ready" | "paused" | "game_over";
  result: GameResult | null;
  players: { red: PlayerConfig; black: PlayerConfig };
  capturedPieces: { red: string[]; black: string[] };
  gameDuration: number | null;
  moveCount: number;
  onStartGame: () => void;
  onResetGame: () => void;
  onNewChampions: () => void;
  onTogglePause: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

function getResultText(result: GameResult): string {
  if (result.winner === "draw") {
    switch (result.reason) {
      case "stalemate": return "Draw by Stalemate";
      case "repetition": return "Draw by Repetition";
      case "insufficient_material": return "Draw — Insufficient Material";
      default: return "Draw";
    }
  }
  return "Checkmate!";
}

export function GameOverlay({
  status,
  result,
  players,
  capturedPieces,
  gameDuration,
  moveCount,
  onStartGame,
  onNewChampions,
  onTogglePause,
}: Omit<GameOverlayProps, "onResetGame">) {
  // Paused overlay
  if (status === "paused") {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm z-30 rounded-xl">
        <div className="text-center">
          <p className="text-2xl font-bold text-[var(--text-primary)] mb-4">
            ⏸ PAUSED
          </p>
          <button
            onClick={onTogglePause}
            className="px-6 py-2 rounded-full text-white font-medium cursor-pointer"
            style={{
              background:
                "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
            }}
          >
            ▶ Resume
          </button>
        </div>
      </div>
    );
  }

  // Game over overlay
  if (status === "game_over" && result) {
    const winner =
      result.winner !== "draw" ? players[result.winner] : null;
    const winnerSide = result.winner !== "draw" ? result.winner : null;
    // Winner chars are used in the captured pieces stats below

    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm z-30 rounded-xl">
        <div
          className="text-center max-w-sm"
          style={{ animation: "slide-up 400ms ease-out" }}
        >
          <p className="text-4xl mb-2">👑</p>
          <p className="text-2xl font-bold text-[var(--text-primary)] mb-1">
            {result.winner === "draw" ? "DRAW" : "CHECKMATE!"}
          </p>

          {winner && (
            <>
              <p
                className="text-lg font-semibold mb-1"
                style={{
                  color: `var(--player-${winnerSide}-primary)`,
                }}
              >
                {winner.name} Wins
              </p>
              <p
                className="text-sm italic mb-4"
                style={{
                  color: `var(--player-${winnerSide}-primary)`,
                  opacity: 0.8,
                }}
              >
                "{winner.motto}"
              </p>
            </>
          )}

          {!winner && (
            <p className="text-sm text-[var(--text-secondary)] mb-4">
              {getResultText(result)}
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
              <span className="text-[var(--text-tertiary)]">Moves:</span>
              <span className="text-[var(--text-primary)]">{moveCount}</span>
            </div>
            {gameDuration !== null && (
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-tertiary)]">Duration:</span>
                <span className="text-[var(--text-primary)]">
                  {formatDuration(gameDuration)}
                </span>
              </div>
            )}
            <div className="flex justify-between mb-1">
              <span className="text-[var(--text-tertiary)]">Red captured:</span>
              <span className="text-[var(--text-primary)]">
                {capturedPieces.red
                  .map((p) => RED_CHARS[p as keyof typeof RED_CHARS] ?? p)
                  .join(" ") || "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-tertiary)]">Black captured:</span>
              <span className="text-[var(--text-primary)]">
                {capturedPieces.black
                  .map((p) => BLACK_CHARS[p as keyof typeof BLACK_CHARS] ?? p)
                  .join(" ") || "—"}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2">
            <button
              onClick={onStartGame}
              className="px-6 py-2.5 rounded-full text-white font-medium cursor-pointer"
              style={{
                background:
                  "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
              }}
            >
              ▶ Play Again
            </button>
            <button
              onClick={onNewChampions}
              className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              ✏️ New Champions
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
