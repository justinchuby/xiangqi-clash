/**
 * useBoardCursor — virtual keyboard cursor for board navigation.
 *
 * Provides arrow-key navigation across the 9×10 Xiangqi board grid.
 * Only visible when keyboard is active (hidden on mouse/touch).
 *
 * Controls:
 * - Arrow keys: move cursor ±1 file/rank (no wrapping at edges)
 * - Enter / Space: select piece or confirm destination (delegates to click handler)
 * - Escape: deselect current piece
 *
 * The cursor starts at center intersection (file 4, rank 5) near the river.
 *
 * Phase 19: Accessibility.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PieceType } from "../types";
import { FEN_TO_PIECE } from "../types";
import { parseFen } from "../engine/uci-protocol";

// === Public Types ===

/** Translation function — accepts key + optional interpolation options */
export type TFn = (key: string, options?: Record<string, string | number>) => string;

export interface BoardCursorPosition {
  file: number; // 0-8
  rank: number; // 0-9 (rank 0 = bottom, rank 9 = top for Red perspective)
}

export interface UseBoardCursorReturn {
  /** Current cursor position (null if cursor not active) */
  cursor: BoardCursorPosition | null;
  /** Whether keyboard navigation is active (vs mouse/touch) */
  isKeyboardActive: boolean;
  /** Handle keydown on the board container */
  handleKeyDown: (e: React.KeyboardEvent) => void;
  /** Hide cursor on mouse/touch interaction */
  handlePointerDown: () => void;
  /** Screen reader announcement for current cursor position */
  announcement: string;
}

// === Constants ===

/** Initial cursor position: center of board near river */
const INITIAL_POSITION: BoardCursorPosition = { file: 4, rank: 5 };

/** Board boundaries */
const MAX_FILE = 8;
const MAX_RANK = 9;

/** File letters for announcements */
const FILE_LETTERS = "abcdefghi";

// === Helpers ===

/** Get translated piece name for a given side and type */
export function getPieceName(t: TFn, type: PieceType, side: "red" | "black"): string {
  return t(`pieces.${side}.${type}`);
}

/** Build screen-reader announcement for a board position */
export function buildAnnouncement(
  file: number,
  rank: number,
  fen: string,
  t: TFn,
): string {
  const { board } = parseFen(fen);
  // board[0] = rank 10 (top), board[9] = rank 1 (bottom)
  // rank parameter: 0 = rank 1, 9 = rank 10
  const fenChar = board[9 - rank]?.[file];
  const fileLetter = FILE_LETTERS[file];
  const rankNum = rank + 1; // Display as 1-10

  if (!fenChar || !FEN_TO_PIECE[fenChar]) {
    return t("a11y.emptyAt", { file: fileLetter, rank: rankNum });
  }

  const piece = FEN_TO_PIECE[fenChar];
  const side: "red" | "black" = piece.color === "red" ? "red" : "black";
  const sideName = t(`a11y.${side}`);
  const pieceName = getPieceName(t, piece.type, side);
  return t("a11y.pieceAt", { side: sideName, piece: pieceName, file: fileLetter, rank: rankNum });
}

// === Hook ===

export function useBoardCursor(
  fen: string,
  isInteractive: boolean,
  flipped: boolean,
  onSquareClick?: (file: number, rank: number) => void,
  onDeselect?: () => void,
): UseBoardCursorReturn {
  const { t } = useTranslation();
  const [cursor, setCursor] = useState<BoardCursorPosition | null>(null);
  const [isKeyboardActive, setIsKeyboardActive] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const cursorRef = useRef<BoardCursorPosition | null>(null);

  // Keep ref in sync
  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

  const moveCursor = useCallback(
    (deltaFile: number, deltaRank: number) => {
      setCursor((prev) => {
        const base = prev ?? INITIAL_POSITION;
        // When flipped, reverse arrow directions
        const df = flipped ? -deltaFile : deltaFile;
        const dr = flipped ? -deltaRank : deltaRank;
        const newFile = Math.max(0, Math.min(MAX_FILE, base.file + df));
        const newRank = Math.max(0, Math.min(MAX_RANK, base.rank + dr));
        return { file: newFile, rank: newRank };
      });
    },
    [flipped],
  );

  // Update announcement when cursor moves
  useEffect(() => {
    if (cursor) {
      setAnnouncement(buildAnnouncement(cursor.file, cursor.rank, fen, t));
    } else {
      setAnnouncement("");
    }
  }, [cursor, fen, t]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isInteractive) return;

      // Activate keyboard mode
      if (!isKeyboardActive) {
        setIsKeyboardActive(true);
      }

      switch (e.key) {
        case "ArrowUp":
          e.preventDefault();
          moveCursor(0, 1); // up = higher rank
          break;
        case "ArrowDown":
          e.preventDefault();
          moveCursor(0, -1); // down = lower rank
          break;
        case "ArrowLeft":
          e.preventDefault();
          moveCursor(-1, 0);
          break;
        case "ArrowRight":
          e.preventDefault();
          moveCursor(1, 0);
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          if (cursorRef.current && onSquareClick) {
            onSquareClick(cursorRef.current.file, cursorRef.current.rank);
          }
          break;
        case "Escape":
          e.preventDefault();
          onDeselect?.();
          break;
        default:
          break;
      }
    },
    [isInteractive, isKeyboardActive, moveCursor, onSquareClick, onDeselect],
  );

  const handlePointerDown = useCallback(() => {
    setIsKeyboardActive(false);
    setCursor(null);
  }, []);

  return {
    cursor,
    isKeyboardActive,
    handleKeyDown,
    handlePointerDown,
    announcement,
  };
}
