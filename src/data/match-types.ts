/**
 * Phase 7 — Match highlights extraction.
 *
 * MatchHighlights: computed stats from a completed game's move history.
 * extractMatchHighlights(): builds highlights from MoveRecord[].
 */

import type { MoveRecord, Side } from "../types";
import type { MoveQuality } from "../engine/heuristic-eval";

// === Match Highlights ===

export interface MatchHighlights {
  moveCount: number;
  duration: number; // seconds
  brilliantMoves: number;
  blunders: number;
  captureCount: number;
  /** Captures made by the opponent (for Minimal Losses milestone) */
  opponentCaptureCount: number;
  biggestSwing: number; // largest absolute eval delta in cp
  longestCombo: number; // longest streak of good+ moves by one player
  averageMoveQuality: MoveQuality;
}

// === Quality scoring for averages ===

const QUALITY_SCORE: Record<MoveQuality, number> = {
  brilliant: 6,
  great: 5,
  good: 4,
  neutral: 3,
  inaccuracy: 2,
  mistake: 1,
  blunder: 0,
};

const SCORE_TO_QUALITY: [number, MoveQuality][] = [
  [5.5, "brilliant"],
  [4.5, "great"],
  [3.5, "good"],
  [2.5, "neutral"],
  [1.5, "inaccuracy"],
  [0.5, "mistake"],
  [0, "blunder"],
];

function scoreToQuality(score: number): MoveQuality {
  for (const [threshold, quality] of SCORE_TO_QUALITY) {
    if (score >= threshold) return quality;
  }
  return "blunder";
}

// === Highlight Extraction ===

/**
 * Extract match highlights from completed game state.
 * All data comes from the move history that's already computed during the game.
 */
export function extractMatchHighlights(
  moveHistory: MoveRecord[],
  startTime: number,
  endTime: number,
  humanSide?: Side,
): MatchHighlights {
  let brilliantMoves = 0;
  let blunders = 0;
  let captureCount = 0;
  let opponentCaptureCount = 0;
  let biggestSwing = 0;
  let totalQualityScore = 0;
  let qualityCount = 0;

  // Longest combo: streak of good+ quality moves by one player
  let longestCombo = 0;
  let currentCombo = 0;
  let comboPlayer: Side | null = null;

  for (const move of moveHistory) {
    if (move.isCapture) {
      captureCount++;
      // Track opponent captures (captures where the mover is NOT the human)
      if (humanSide && move.player !== humanSide) {
        opponentCaptureCount++;
      }
    }

    if (move.evalDelta !== undefined) {
      const absSwing = Math.abs(move.evalDelta);
      if (absSwing > biggestSwing) biggestSwing = absSwing;
    }

    if (move.quality) {
      const score = QUALITY_SCORE[move.quality] ?? 3;
      totalQualityScore += score;
      qualityCount++;

      if (move.quality === "brilliant") brilliantMoves++;
      if (move.quality === "blunder") blunders++;

      // Combo tracking: good, great, or brilliant
      const isGoodPlus = score >= QUALITY_SCORE.good;
      if (isGoodPlus && move.player === comboPlayer) {
        currentCombo++;
      } else if (isGoodPlus) {
        currentCombo = 1;
        comboPlayer = move.player;
      } else {
        if (currentCombo > longestCombo) longestCombo = currentCombo;
        currentCombo = 0;
        comboPlayer = null;
      }
    }
  }

  if (currentCombo > longestCombo) longestCombo = currentCombo;

  const avgScore = qualityCount > 0 ? totalQualityScore / qualityCount : 3;

  return {
    moveCount: moveHistory.length,
    duration: Math.max(0, Math.round((endTime - startTime) / 1000)),
    brilliantMoves,
    blunders,
    captureCount,
    opponentCaptureCount,
    biggestSwing,
    longestCombo,
    averageMoveQuality: scoreToQuality(avgScore),
  };
}
