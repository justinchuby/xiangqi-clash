/**
 * useGameAnnouncer — builds screen reader announcements for game events.
 *
 * Tracks game state changes and generates human-readable announcements
 * for moves, captures, check, checkmate, and game phase changes.
 *
 * Phase 19: Accessibility.
 */

import { useEffect, useRef, useState } from "react";
import { PIECE_NAMES } from "./useBoardCursor";
import type { MoveRecord, Side } from "../types";

// === Public Types ===

export interface UseGameAnnouncerReturn {
  /** Current screen reader announcement */
  announcement: string;
}

// === Helpers ===

/** Build announcement for a move */
export function buildMoveAnnouncement(move: MoveRecord): string {
  const side = move.player === "red" ? "Red" : "Black";
  const from = move.ucci.slice(0, 2);
  const to = move.ucci.slice(2, 4);

  let text = `${side} moves ${from} to ${to}`;

  if (move.isCapture && move.capturedPiece) {
    const capturedName = PIECE_NAMES[move.capturedPiece];
    text += `, captures ${capturedName}`;
  }

  if (move.isCheck) {
    text += ". Check!";
  }

  if (move.quality === "brilliant") {
    text += " Brilliant move!";
  } else if (move.quality === "blunder") {
    text += " Blunder!";
  }

  return text;
}

/** Build announcement for game over */
export function buildGameOverAnnouncement(
  winner: Side | "draw",
  reason: string,
  moveCount: number,
): string {
  if (winner === "draw") {
    return `Game drawn by ${reason} after ${moveCount} moves.`;
  }
  const sideName = winner === "red" ? "Red" : "Black";
  return `${sideName} wins by ${reason} after ${moveCount} moves.`;
}

// === Hook ===

export function useGameAnnouncer(
  moveHistory: MoveRecord[],
  gameStatus: string,
  gameResult: { winner: Side | "draw"; reason: string } | null,
  moveCount: number,
): UseGameAnnouncerReturn {
  const [announcement, setAnnouncement] = useState("");
  const prevMoveCountRef = useRef(0);
  const prevStatusRef = useRef(gameStatus);

  // Announce new moves
  useEffect(() => {
    const mc = moveHistory.length;
    if (mc > prevMoveCountRef.current && mc > 0) {
      const lastMove = moveHistory[mc - 1];
      if (lastMove) {
        setAnnouncement(buildMoveAnnouncement(lastMove));
      }
    }
    prevMoveCountRef.current = mc;
  }, [moveHistory]);

  // Announce game status changes
  useEffect(() => {
    if (gameStatus !== prevStatusRef.current) {
      if (gameStatus === "playing" && prevStatusRef.current !== "playing") {
        setAnnouncement("Game started.");
      } else if (gameStatus === "paused") {
        setAnnouncement("Game paused.");
      } else if (gameStatus === "game_over" && gameResult) {
        setAnnouncement(
          buildGameOverAnnouncement(gameResult.winner, gameResult.reason, moveCount),
        );
      }
      prevStatusRef.current = gameStatus;
    }
  }, [gameStatus, gameResult, moveCount]);

  return { announcement };
}
