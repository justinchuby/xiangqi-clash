/**
 * Xiangqi rules wrapper — clean TypeScript API over elephantops.
 *
 * Isolates elephantops as an implementation detail. All game logic
 * should import from this module, not from elephantops directly.
 *
 * Move format: standard UCCI (4-char, 0-indexed ranks a0-i9).
 * Internally converts to/from elephantops' 1-indexed format.
 */

import {
  Xiangqi,
  squareFile,
  squareRank,
  FILE_NAMES,
} from "elephantops";
import { parseFen as epParseFen, makeFen as epMakeFen } from "elephantops/fen";
import type { Side, PieceType, GameResult } from "../types";

// ---------------------------------------------------------------------------
// Square conversion: UCCI (0-indexed) <-> elephantops (internal square number)
//
// elephantops squares: 0 = a1 (rank 1), 9 = a2, 89 = i10
// squareFile/squareRank return 0-indexed values, so rank 0 = bottom (red).
// UCCI uses 0-indexed ranks directly: a0 = bottom-left.
// ---------------------------------------------------------------------------

/** Convert a UCCI square string (e.g. "a0") to an elephantops square number. */
function ucciToSquare(ucci: string): number {
  const file = ucci.charCodeAt(0) - "a".charCodeAt(0);
  const rank = parseInt(ucci[1], 10);
  return file + rank * 9;
}

/** Convert an elephantops square number to a UCCI square string. */
function squareToUcci(sq: number): string {
  return `${FILE_NAMES[squareFile(sq)]}${squareRank(sq)}`;
}

/** Convert elephantops from/to squares to a UCCI string. */
function moveToUcci(from: number, to: number): string {
  return squareToUcci(from) + squareToUcci(to);
}

/** Convert a UCCI move string to elephantops from/to squares. */
function ucciToMove(ucci: string): { from: number; to: number } {
  return {
    from: ucciToSquare(ucci.slice(0, 2)),
    to: ucciToSquare(ucci.slice(2, 4)),
  };
}

// ---------------------------------------------------------------------------
// Position helpers
// ---------------------------------------------------------------------------

/** Create an elephantops Position from a FEN string. Returns null on invalid FEN. */
function positionFromFen(fen: string) {
  const setup = epParseFen(fen);
  if (!setup.isOk) return null;
  const pos = Xiangqi.fromSetup(setup.value);
  if (!pos.isOk) return null;
  return pos.value;
}

/** Create a position, throwing on invalid FEN. */
function positionFromFenStrict(fen: string) {
  const pos = positionFromFen(fen);
  if (!pos) throw new Error(`Invalid FEN: ${fen}`);
  return pos;
}

/** Map elephantops piece role to our PieceType. */
const ROLE_TO_PIECE: Record<string, PieceType> = {
  king: "k",
  advisor: "a",
  elephant: "b",
  horse: "n",
  chariot: "r",
  cannon: "c",
  pawn: "p",
};

/** Map elephantops color to our Side. */
function colorToSide(color: string): Side {
  return color === "red" ? "red" : "black";
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Get all legal moves from a position in UCCI format (e.g. "h2e2").
 * This is THE critical function -- every LLM prompt needs this list.
 * Returns empty array for invalid FEN (never throws).
 */
export function getLegalMoves(fen: string): string[] {
  const pos = positionFromFen(fen);
  if (!pos) return [];
  const dests = pos.allDests();
  const moves: string[] = [];
  for (const [from, toSet] of dests) {
    for (const to of toSet) {
      moves.push(moveToUcci(from, to));
    }
  }
  return moves;
}

/**
 * Validate that a move is legal in the given position.
 * Returns the resulting FEN if legal, null if illegal.
 */
export function validateMove(
  fen: string,
  move: string,
): { fen: string; isCapture: boolean; capturedPiece: PieceType | null } | null {
  if (!/^[a-i]\d[a-i]\d$/.test(move)) return null;
  const pos = positionFromFen(fen);
  if (!pos) return null;

  const { from, to } = ucciToMove(move);

  // Check if this move is in the legal move set
  const dests = pos.allDests();
  const fromDests = dests.get(from);
  if (!fromDests) return null;
  let isLegal = false;
  for (const dest of fromDests) {
    if (dest === to) { isLegal = true; break; }
  }
  if (!isLegal) return null;

  // Detect capture before applying — ensure isCapture and capturedPiece are consistent
  const targetPiece = pos.board.get(to);
  const capturedPiece = targetPiece
    ? (ROLE_TO_PIECE[targetPiece.role] ?? null)
    : null;
  const isCapture = capturedPiece !== null;

  // Apply move
  pos.play({ from, to });
  const newFen = epMakeFen(pos.toSetup());

  return { fen: newFen, isCapture, capturedPiece };
}

/**
 * Make a move and return the new game state.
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
  const result = validateMove(fen, move);
  if (!result) {
    throw new Error(`Illegal move: ${move} in position ${fen}`);
  }

  const newPos = positionFromFenStrict(result.fen);
  return {
    ...result,
    isCheck: newPos.isCheck(),
    isCheckmate: newPos.isCheckmate(),
    isGameOver: newPos.isEnd(),
  };
}

/** Check if the game is over in the given position. */
export function isGameOver(fen: string): boolean {
  const pos = positionFromFen(fen);
  if (!pos) return false;
  return pos.isEnd();
}

/** Get the game result for a terminal position. Returns null if game is not over. */
export function getGameResult(fen: string): GameResult | null {
  const pos = positionFromFen(fen);
  if (!pos || !pos.isEnd()) return null;

  const loser = colorToSide(pos.turn);

  if (pos.isCheckmate()) {
    return {
      winner: loser === "red" ? "black" : "red",
      reason: "checkmate",
    };
  }
  if (pos.isStalemate()) {
    // In Xiangqi, stalemate = loss for the side with no moves
    return {
      winner: loser === "red" ? "black" : "red",
      reason: "stalemate",
    };
  }
  if (pos.isInsufficientMaterial()) {
    return { winner: "draw", reason: "insufficient_material" };
  }
  // is50Moves or any other draw — use repetition as closest match
  return { winner: "draw", reason: "repetition" };
}

/** Get the side to move from a FEN string. */
export function getTurn(fen: string): Side {
  const pos = positionFromFenStrict(fen);
  return colorToSide(pos.turn);
}

/** Check if the side to move is in check. */
export function isInCheck(fen: string): boolean {
  const pos = positionFromFen(fen);
  if (!pos) return false;
  return pos.isCheck();
}

/**
 * Parse a FEN string into a 10x9 board representation.
 * Row 0 = rank 9 (top, black side), row 9 = rank 0 (bottom, red side).
 */
export function fenToBoard(
  fen: string,
): ({ type: PieceType; color: Side } | null)[][] {
  const pos = positionFromFenStrict(fen);
  const board: ({ type: PieceType; color: Side } | null)[][] = [];

  // Build 10 rows x 9 cols, top to bottom (rank 9 -> rank 0)
  for (let rank = 9; rank >= 0; rank--) {
    const row: ({ type: PieceType; color: Side } | null)[] = [];
    for (let file = 0; file < 9; file++) {
      const sq = file + rank * 9;
      const piece = pos.board.get(sq);
      if (piece) {
        row.push({
          type: ROLE_TO_PIECE[piece.role] ?? "p",
          color: colorToSide(piece.color),
        });
      } else {
        row.push(null);
      }
    }
    board.push(row);
  }
  return board;
}

/** Validate a FEN string. Returns true if elephantops can load it. */
export function isValidFen(fen: string): boolean {
  return positionFromFen(fen) !== null;
}

/**
 * Pick a random legal move from the given position.
 * Returns null if there are no legal moves (game over).
 */
export function getRandomLegalMove(fen: string): string | null {
  const moves = getLegalMoves(fen);
  if (moves.length === 0) return null;
  return moves[Math.floor(Math.random() * moves.length)];
}

/**
 * Apply a UCCI move to a FEN and return the resulting FEN.
 * Throws if the move is illegal.
 */
export function applyMove(fen: string, ucciMove: string): string {
  const result = validateMove(fen, ucciMove);
  if (!result) {
    throw new Error(`Illegal move: ${ucciMove} in position ${fen}`);
  }
  return result.fen;
}