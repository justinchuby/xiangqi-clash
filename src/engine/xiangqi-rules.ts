/**
 * Xiangqi rules wrapper — clean TypeScript API over xiangqi.js.
 *
 * Isolates xiangqi.js as an implementation detail. All game logic
 * should import from this module, not from xiangqi.js directly.
 */

import { Xiangqi } from "xiangqi.js";
import type { Side, PieceType, GameResult } from "../types";

// Re-export the Xiangqi class for direct usage when needed
export { Xiangqi };

/** Map xiangqi.js color ('r'/'b') to our Side type */
function colorToSide(color: "r" | "b"): Side {
  return color === "r" ? "red" : "black";
}



/**
 * Get all legal moves from a position in UCCI format (e.g. "h2e2").
 * This is THE critical function — every LLM prompt needs this list.
 */
export function getLegalMoves(fen: string): string[] {
  const xq = new Xiangqi(fen);
  return xq.moves();
}

/**
 * Validate that a move is legal in the given position.
 * Returns the resulting FEN if legal, null if illegal.
 */
export function validateMove(
  fen: string,
  move: string,
): { fen: string; isCapture: boolean; capturedPiece: PieceType | null } | null {
  const xq = new Xiangqi(fen);
  const result = xq.move(move);
  if (!result) return null;
  return {
    fen: xq.fen(),
    isCapture: result.flags === "c",
    capturedPiece: result.captured
      ? (result.captured as PieceType)
      : null,
  };
}

/**
 * Make a move and return the new game instance.
 * Throws if the move is illegal.
 */
export function makeMove(fen: string, move: string): {
  fen: string;
  isCapture: boolean;
  capturedPiece: PieceType | null;
  isCheck: boolean;
  isCheckmate: boolean;
  isGameOver: boolean;
} {
  const xq = new Xiangqi(fen);
  const result = xq.move(move);
  if (!result) {
    throw new Error(`Illegal move: ${move} in position ${fen}`);
  }
  return {
    fen: xq.fen(),
    isCapture: result.flags === "c",
    capturedPiece: result.captured
      ? (result.captured as PieceType)
      : null,
    isCheck: xq.in_check(),
    isCheckmate: xq.in_checkmate(),
    isGameOver: xq.game_over(),
  };
}

/** Check if the game is over in the given position. */
export function isGameOver(fen: string): boolean {
  const xq = new Xiangqi(fen);
  return xq.game_over();
}

/** Get the game result for a terminal position. Returns null if game is not over. */
export function getGameResult(fen: string): GameResult | null {
  const xq = new Xiangqi(fen);
  if (!xq.game_over()) return null;

  const turn = colorToSide(xq.turn());
  const loser = turn; // side to move is the one in trouble

  if (xq.in_checkmate()) {
    return {
      winner: loser === "red" ? "black" : "red",
      reason: "checkmate",
    };
  }
  if (xq.in_stalemate()) {
    return { winner: "draw", reason: "stalemate" };
  }
  if (xq.in_threefold_repetition()) {
    return { winner: "draw", reason: "repetition" };
  }
  if (xq.insufficient_material()) {
    return { winner: "draw", reason: "insufficient_material" };
  }
  if (xq.in_draw()) {
    return { winner: "draw", reason: "stalemate" }; // generic draw
  }

  // Shouldn't reach here, but default to draw
  return { winner: "draw", reason: "stalemate" };
}

/** Get the side to move from a FEN string. */
export function getTurn(fen: string): Side {
  const xq = new Xiangqi(fen);
  return colorToSide(xq.turn());
}

/** Check if the side to move is in check. */
export function isInCheck(fen: string): boolean {
  const xq = new Xiangqi(fen);
  return xq.in_check();
}

/**
 * Parse a FEN string into a 10×9 board representation.
 * Returns pieces with our type system (Side + PieceType).
 */
export function fenToBoard(
  fen: string,
): ({ type: PieceType; color: Side } | null)[][] {
  const xq = new Xiangqi(fen);
  return xq.board().map((row: ({ type: string; color: "r" | "b" } | null)[]) =>
    row.map((cell: { type: string; color: "r" | "b" } | null) => {
      if (!cell) return null;
      return {
        type: cell.type as PieceType,
        color: colorToSide(cell.color),
      };
    }),
  );
}

/**
 * Validate a FEN string. Returns true if xiangqi.js can load it.
 */
export function isValidFen(fen: string): boolean {
  const xq = new Xiangqi();
  return xq.load(fen);
}
