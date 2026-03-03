/**
 * Status bar — game phase, move count, current turn, game state indicator.
 *
 * Shows: turn indicator (Red/Black), move number, game state
 * (Waiting/Thinking.../Moving/Check!/Checkmate/Stalemate/Draw),
 * thinking pulse animation, ACP connection status.
 */

import { useTranslation } from "react-i18next";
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
  t: (key: string) => string,
): { text: string; color?: string; pulse?: boolean } {
  if (status === "game_over" && gameResult) {
    if (gameResult.winner === "draw") {
      const reasonLabel =
        gameResult.reason === "stalemate" ? t("status.stalemate")
        : gameResult.reason === "repetition" ? t("status.drawRepetition")
        : gameResult.reason === "insufficient_material" ? t("status.drawInsufficient")
        : t("status.draw");
      return { text: reasonLabel };
    }
    return {
      text: t("status.checkmate"),
      color: "var(--mood-desperate)",
    };
  }

  if (status === "paused") return { text: t("status.paused") };
  if (status !== "playing") return { text: t("status.waiting") };

  if (isCheck) {
    return { text: t("status.check"), color: "var(--mood-desperate)", pulse: true };
  }

  if (thinking) {
    const phaseText =
      thinking.phase === "deliberation" ? t("status.thinking") :
      thinking.phase === "decision_glow" ? t("status.deciding") :
      thinking.phase === "sacred_beat" ? "..." :
      "Moving...";
    return {
      text: phaseText,
      pulse: thinking.phase === "deliberation",
    };
  }

  return { text: t("status.playing") };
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
  const { t } = useTranslation();
  const state = getStateLabel(status, isCheck, thinking, gameResult, t);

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
            <span className="tabular-nums">{t("status.moveCount", { count: moveCount })}</span>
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
                {currentTurn === "red" ? t("status.red") : t("status.black")}
              </span>
            </span>
          </>
        )}

        {status === "game_over" && (
          <span className="tabular-nums">{t("status.moveCountSummary", { count: moveCount })}</span>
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
        <span>{acpAvailable ? t("status.llmConnected") : t("status.engineOnlyStatus")}</span>
      </div>
    </div>
  );
}

