/**
 * useGameAnnouncer — builds screen reader announcements for game events.
 *
 * Tracks game state changes and generates human-readable announcements
 * for moves, captures, check, checkmate, and game phase changes.
 * All strings are i18n-aware via react-i18next.
 *
 * Phase 19: Accessibility.
 */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFn } from "./useBoardCursor";
import { getPieceName } from "./useBoardCursor";
import type { MoveRecord, Side } from "../types";

// === Public Types ===

export interface UseGameAnnouncerReturn {
  /** Current screen reader announcement */
  announcement: string;
}

// === Helpers ===

/** Build announcement for a move */
export function buildMoveAnnouncement(move: MoveRecord, t: TFn): string {
  const side: "red" | "black" = move.player === "red" ? "red" : "black";
  const sideName = t(`a11y.${side}`);
  const from = move.ucci.slice(0, 2);
  const to = move.ucci.slice(2, 4);

  let text = t("a11y.moveTo", { side: sideName, from, to });

  if (move.isCapture && move.capturedPiece) {
    const captureSide: "red" | "black" = side === "red" ? "black" : "red";
    const capturedName = getPieceName(t, move.capturedPiece, captureSide);
    text += ", " + t("a11y.moveCapture", { piece: capturedName });
  }

  if (move.isCheck) {
    text += ". " + t("a11y.check");
  }

  if (move.quality === "brilliant") {
    text += " " + t("a11y.brilliant");
  } else if (move.quality === "blunder") {
    text += " " + t("a11y.blunder");
  }

  return text;
}

/** Build announcement for game over */
export function buildGameOverAnnouncement(
  winner: Side | "draw",
  reason: string,
  moveCount: number,
  t: TFn,
): string {
  const reasonText = t(`a11y.reason.${reason}`, { defaultValue: reason });

  if (winner === "draw") {
    return t("a11y.drawAfter", { reason: reasonText, count: moveCount });
  }
  const side: "red" | "black" = winner === "red" ? "red" : "black";
  const sideName = t(`a11y.${side}`);
  return t("a11y.winAfter", { side: sideName, reason: reasonText, count: moveCount });
}

// === Hook ===

export function useGameAnnouncer(
  moveHistory: MoveRecord[],
  gameStatus: string,
  gameResult: { winner: Side | "draw"; reason: string } | null,
  moveCount: number,
): UseGameAnnouncerReturn {
  const { t } = useTranslation();
  const [announcement, setAnnouncement] = useState("");
  const prevMoveCountRef = useRef(0);
  const prevStatusRef = useRef(gameStatus);

  // Announce new moves
  useEffect(() => {
    const mc = moveHistory.length;
    if (mc > prevMoveCountRef.current && mc > 0) {
      const lastMove = moveHistory[mc - 1];
      if (lastMove) {
        setAnnouncement(buildMoveAnnouncement(lastMove, t));
      }
    }
    prevMoveCountRef.current = mc;
  }, [moveHistory, t]);

  // Announce game status changes
  useEffect(() => {
    if (gameStatus !== prevStatusRef.current) {
      if (gameStatus === "playing" && prevStatusRef.current !== "playing") {
        setAnnouncement(t("a11y.gameStarted"));
      } else if (gameStatus === "paused") {
        setAnnouncement(t("a11y.gamePaused"));
      } else if (gameStatus === "game_over" && gameResult) {
        setAnnouncement(
          buildGameOverAnnouncement(gameResult.winner, gameResult.reason, moveCount, t),
        );
      }
      prevStatusRef.current = gameStatus;
    }
  }, [gameStatus, gameResult, moveCount, t]);

  return { announcement };
}
