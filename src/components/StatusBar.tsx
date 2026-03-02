/**
 * Status bar — game phase, move count, current turn, game state indicator.
 *
 * Shows: turn indicator (Red/Black), move number, game state
 * (Waiting/Thinking.../Moving/Check!/Checkmate/Stalemate/Draw),
 * thinking pulse animation, ACP connection status.
 */

import type { Side, GameStatus, GameResult, ThinkingPhase } from "../types";

export interface StatusBarProps {
  status: GameStatus;
  moveCount: number;
  currentTurn: Side;
  acpAvailable: boolean;
  isCheck: boolean;
  thinking: { player: Side; phase: ThinkingPhase } | null;
  gameResult: GameResult | null;
}

/** Derive the human-readable game state label */
function getStateLabel(
  status: GameStatus,
  isCheck: boolean,
  thinking: StatusBarProps["thinking"],
  gameResult: GameResult | null,
): { text: string; color?: string; pulse?: boolean } {
  if (status === "game_over" && gameResult) {
    if (gameResult.winner === "draw") {
      const reasonLabel =
        gameResult.reason === "stalemate" ? "Stalemate"
        : gameResult.reason === "repetition" ? "Draw (Repetition)"
        : gameResult.reason === "insufficient_material" ? "Draw (Insufficient Material)"
        : "Draw";
      return { text: reasonLabel };
    }
    return {
      text: "Checkmate!",
      color: "var(--mood-desperate)",
    };
  }

  if (status === "paused") return { text: "⏸ Paused" };
  if (status !== "playing") return { text: "Waiting" };

  if (isCheck) {
    return { text: "Check!", color: "var(--mood-desperate)", pulse: true };
  }

  if (thinking) {
    const phaseText =
      thinking.phase === "deliberation" ? "Thinking..." :
      thinking.phase === "decision_glow" ? "Deciding..." :
      thinking.phase === "sacred_beat" ? "..." :
      "Moving...";
    return {
      text: phaseText,
      pulse: thinking.phase === "deliberation",
    };
  }

  return { text: "Playing" };
}

export function StatusBar({
  status,
  moveCount,
  currentTurn,
  acpAvailable,
  isCheck,
  thinking,
  gameResult,
}: StatusBarProps) {
  const state = getStateLabel(status, isCheck, thinking, gameResult);

  return (
    <div
      className="flex items-center justify-between px-4 py-1.5 text-xs text-[var(--text-tertiary)]"
      style={{
        background: "var(--bg-secondary)",
        borderTop: "1px solid var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-4">
        {/* Game state indicator */}
        <span
          className={state.pulse ? "animate-pulse" : ""}
          style={state.color ? { color: state.color, fontWeight: 600 } : undefined}
        >
          {state.text}
        </span>

        {status === "playing" && (
          <>
            <span className="tabular-nums">Move {moveCount}</span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{
                  background: `var(--player-${currentTurn}-primary)`,
                }}
              />
              <span
                style={{
                  color: `var(--player-${currentTurn}-primary)`,
                }}
              >
                {currentTurn === "red" ? "Red" : "Black"}
              </span>
            </span>
          </>
        )}

        {status === "game_over" && (
          <span className="tabular-nums">{moveCount} moves</span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{
            background: acpAvailable
              ? "var(--mood-confident)"
              : "var(--text-tertiary)",
          }}
        />
        <span>{acpAvailable ? "LLM Connected" : "Engine Only"}</span>
      </div>
    </div>
  );
}

