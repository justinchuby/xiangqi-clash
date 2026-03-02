/**
 * Lightweight heuristic evaluator for Xiangqi positions.
 *
 * Used ONLY for the advantage bar and momentum alerts — NOT for move selection.
 * Pure LLM handles all move selection via ACP. This provides a quick client-side
 * material count with minor positional bonuses for UI signals.
 */

import { type PieceType, type Side, FEN_TO_PIECE } from "../types";
import { parseFen } from "./uci-protocol";

/** Material values in centipawns (standard Xiangqi) */
const MATERIAL: Record<PieceType, number> = {
  k: 0, // General (infinite, not counted)
  a: 20, // Advisor
  b: 20, // Elephant
  n: 40, // Horse
  c: 45, // Cannon
  r: 90, // Chariot
  p: 10, // Soldier (before river crossing)
};

/** Soldier value after crossing the river */
const SOLDIER_CROSSED_RIVER = 20;

/** Central file bonus for pieces */
const CENTER_BONUS: Record<PieceType, number> = {
  k: 0,
  a: 0,
  b: 0,
  n: 5,
  c: 5,
  r: 3,
  p: 3,
};

/**
 * Evaluate a Xiangqi position from Red's perspective.
 *
 * Returns centipawns: positive = Red advantage, negative = Black advantage.
 */
export function evaluatePosition(fen: string): number {
  const { board, turn } = parseFen(fen);
  let score = 0;

  for (let row = 0; row < board.length; row++) {
    for (let col = 0; col < board[row].length; col++) {
      const fenChar = board[row][col];
      if (!fenChar) continue;

      const piece = FEN_TO_PIECE[fenChar];
      if (!piece) continue;

      const multiplier = piece.color === "red" ? 1 : -1;
      let value = MATERIAL[piece.type];

      // Soldier crossing bonus
      if (piece.type === "p") {
        const hasCrossedRiver = piece.color === "red"
          ? row <= 4 // Red soldiers cross to upper half (rows 0-4 in FEN)
          : row >= 5; // Black soldiers cross to lower half (rows 5-9 in FEN)
        if (hasCrossedRiver) {
          value = SOLDIER_CROSSED_RIVER;
        }
      }

      // Center file bonus (files 3-5 = d-f, 0-indexed)
      const centerDistance = Math.abs(col - 4);
      if (centerDistance <= 1) {
        value += CENTER_BONUS[piece.type];
      }

      score += value * multiplier;
    }
  }

  // Small tempo bonus for the side to move
  score += turn === "w" ? 5 : -5;

  return score;
}

/**
 * Count material for each side.
 */
export function countMaterial(fen: string): { red: number; black: number } {
  const { board } = parseFen(fen);
  let red = 0;
  let black = 0;

  for (const row of board) {
    for (const fenChar of row) {
      if (!fenChar) continue;
      const piece = FEN_TO_PIECE[fenChar];
      if (!piece || piece.type === "k") continue;

      const value = MATERIAL[piece.type];
      if (piece.color === "red") red += value;
      else black += value;
    }
  }

  return { red, black };
}

/**
 * Detect if a move is a capture by comparing two FEN positions.
 */
export function detectCapture(
  fenBefore: string,
  fenAfter: string,
): { isCapture: boolean; capturedPiece: PieceType | null; capturedSide: Side | null } {
  const before = parseFen(fenBefore);
  const after = parseFen(fenAfter);

  // Count pieces in each position
  const piecesBefore = new Map<string, number>();
  const piecesAfter = new Map<string, number>();

  for (const row of before.board) {
    for (const ch of row) {
      if (ch) piecesBefore.set(ch, (piecesBefore.get(ch) ?? 0) + 1);
    }
  }
  for (const row of after.board) {
    for (const ch of row) {
      if (ch) piecesAfter.set(ch, (piecesAfter.get(ch) ?? 0) + 1);
    }
  }

  // Find which piece disappeared
  for (const [ch, countBefore] of piecesBefore) {
    const countAfter = piecesAfter.get(ch) ?? 0;
    if (countAfter < countBefore) {
      const piece = FEN_TO_PIECE[ch];
      if (piece) {
        return { isCapture: true, capturedPiece: piece.type, capturedSide: piece.color };
      }
    }
  }

  return { isCapture: false, capturedPiece: null, capturedSide: null };
}

// === Move Quality Classification ===

/**
 * Move quality levels ordered from best to worst.
 * Only brilliant/great/mistake/blunder trigger MomentumAlert.
 */
export type MoveQuality =
  | "brilliant"
  | "great"
  | "good"
  | "neutral"
  | "inaccuracy"
  | "mistake"
  | "blunder";

/**
 * Classify a move based on eval delta (from the mover's perspective).
 *
 * Positive delta = good for the mover. Negative = bad.
 * A "brilliant" move is a sacrifice that improves the position significantly.
 *
 * Thresholds calibrated for Xiangqi centipawn scale (Chariot = 90cp).
 */
export function classifyMoveQuality(
  evalDelta: number,
  _isCapture: boolean,
  materialSacrifice: boolean,
): MoveQuality {
  // Brilliant: material sacrifice that STILL improved position by ≥50cp
  if (materialSacrifice && evalDelta >= 50) return "brilliant";

  // Great: strong improvement ≥80cp (no sacrifice needed)
  if (evalDelta >= 80) return "great";

  // Good: solid improvement 30-79cp
  if (evalDelta >= 30) return "good";

  // Neutral: small change -29 to +29cp
  if (evalDelta >= -29) return "neutral";

  // Inaccuracy: small loss -30 to -59cp
  if (evalDelta >= -60) return "inaccuracy";

  // Mistake: significant loss -60 to -119cp
  if (evalDelta >= -120) return "mistake";

  // Blunder: catastrophic loss ≥120cp
  return "blunder";
}

/**
 * Detect if a move was a material sacrifice by comparing piece counts.
 * A sacrifice = the mover LOST material (their piece was captured or they
 * traded down) but the position eval improved.
 */
export function isMaterialSacrifice(
  fenBefore: string,
  fenAfter: string,
  moverSide: Side,
): boolean {
  const before = countMaterial(fenBefore);
  const after = countMaterial(fenAfter);
  const moverBefore = moverSide === "red" ? before.red : before.black;
  const moverAfter = moverSide === "red" ? after.red : after.black;
  // Mover's material decreased (they lost a piece or traded down)
  return moverAfter < moverBefore;
}

/**
 * Compute the adaptive delay between turns based on eval delta.
 * Dramatic moves (big eval swings) get longer pauses for spectator absorption.
 *
 * Formula: baseDelay + |evalDelta| * 3ms, capped at 5000ms.
 */
export function computeAdaptiveDelay(
  baseDelay: number,
  evalDelta: number,
): number {
  return Math.min(baseDelay + Math.abs(evalDelta) * 3, 5000);
}
