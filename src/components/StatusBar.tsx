/**
 * Status bar — game phase, move count, current turn.
 */

import type { Side, GameStatus } from "../types";

export interface StatusBarProps {
  status: GameStatus;
  moveCount: number;
  currentTurn: Side;
  acpAvailable: boolean;
}

const STATUS_LABELS: Record<GameStatus, string> = {
  landing: "Ready",
  configuring: "Configuring",
  ready: "Ready",
  playing: "Playing",
  paused: "Paused",
  game_over: "Game Over",
};

export function StatusBar({
  status,
  moveCount,
  currentTurn,
  acpAvailable,
}: StatusBarProps) {
  return (
    <div
      className="flex items-center justify-between px-4 py-1.5 text-xs text-[var(--text-tertiary)]"
      style={{
        background: "var(--bg-secondary)",
        borderTop: "1px solid var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-4">
        <span>
          {STATUS_LABELS[status]}
        </span>
        {status === "playing" && (
          <>
            <span>Move {moveCount}</span>
            <span>
              Turn:{" "}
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
