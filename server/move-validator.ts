/**
 * Server-side move validator.
 *
 * Validates moves independently of the client — the server computes its own
 * legal moves from the FEN rather than trusting the client's list. This is
 * the security-critical validation layer.
 *
 * Flow: FEN → validate position → compute legal moves → validate move → apply
 */

import {
  getLegalMoves,
  validateMove,
  isGameOver,
  getGameResult,
  isInCheck,
  isValidFen,
  getTurn,
} from "../src/engine/xiangqi-rules.js";
import type { Side, GameResult, PieceType } from "../src/types.js";

export interface MoveValidationResult {
  valid: boolean;
  error?: string;
  newFen?: string;
  isCapture?: boolean;
  capturedPiece?: PieceType | null;
  isCheck?: boolean;
  isGameOver?: boolean;
  gameResult?: GameResult | null;
}

export interface PositionInfo {
  valid: boolean;
  error?: string;
  turn?: Side;
  legalMoves?: string[];
  isCheck?: boolean;
  isGameOver?: boolean;
  gameResult?: GameResult | null;
}

/**
 * Analyze a position from FEN — compute turn, legal moves, check/game-over status.
 * This is the server's independent view of the position.
 */
export function analyzePosition(fen: string): PositionInfo {
  if (!isValidFen(fen)) {
    return { valid: false, error: "Invalid FEN string" };
  }

  const turn = getTurn(fen);
  const legalMoves = getLegalMoves(fen);
  const check = isInCheck(fen);
  const gameOver = isGameOver(fen);
  const result = gameOver ? getGameResult(fen) : null;

  return {
    valid: true,
    turn,
    legalMoves,
    isCheck: check,
    isGameOver: gameOver,
    gameResult: result,
  };
}

/**
 * Validate and apply a move server-side.
 *
 * 1. Checks FEN is valid
 * 2. Computes legal moves independently (doesn't trust client)
 * 3. Validates the proposed move is legal
 * 4. Applies the move and returns the new game state
 */
export function validateAndApplyMove(
  fen: string,
  move: string,
): MoveValidationResult {
  if (!isValidFen(fen)) {
    return { valid: false, error: "Invalid FEN position" };
  }

  // Validate move format (UCCI: 4 chars, e.g. "h2e2")
  if (!/^[a-i]\d[a-i]\d$/.test(move)) {
    return { valid: false, error: `Invalid move format: "${move}"` };
  }

  // Server-side legal move computation — don't trust client
  const serverLegalMoves = getLegalMoves(fen);
  if (!serverLegalMoves.includes(move)) {
    return {
      valid: false,
      error: `Illegal move: "${move}" not in legal moves for this position`,
    };
  }

  // Apply the move through xiangqi-rules
  const result = validateMove(fen, move);
  if (!result) {
    return { valid: false, error: `Move validation failed: "${move}"` };
  }

  const gameOver = isGameOver(result.fen);
  const gameResult = gameOver ? getGameResult(result.fen) : null;
  const check = isInCheck(result.fen);

  return {
    valid: true,
    newFen: result.fen,
    isCapture: result.isCapture,
    capturedPiece: result.capturedPiece,
    isCheck: check,
    isGameOver: gameOver,
    gameResult: gameResult,
  };
}

/**
 * Validate that client-supplied legal moves match server computation.
 * Returns the server-computed legal moves if they differ (for logging).
 */
export function crossValidateLegalMoves(
  fen: string,
  clientLegalMoves: string[],
): { match: boolean; serverMoves: string[]; extraMoves: string[]; missingMoves: string[] } {
  if (!isValidFen(fen)) {
    return { match: false, serverMoves: [], extraMoves: [], missingMoves: [] };
  }

  const serverMoves = getLegalMoves(fen);
  const serverSet = new Set(serverMoves);
  const clientSet = new Set(clientLegalMoves);

  const extraMoves = clientLegalMoves.filter((m) => !serverSet.has(m));
  const missingMoves = serverMoves.filter((m) => !clientSet.has(m));

  return {
    match: extraMoves.length === 0 && missingMoves.length === 0,
    serverMoves,
    extraMoves,
    missingMoves,
  };
}
