/**
 * Tests for heuristic position evaluator.
 */

import { describe, it, expect } from "vitest";
import {
  evaluatePosition,
  countMaterial,
  detectCapture,
} from "./heuristic-eval";
import { STARTING_FEN } from "../types";

describe("evaluatePosition", () => {
  it("returns near-zero for starting position", () => {
    const eval_ = evaluatePosition(STARTING_FEN);
    // Starting position is symmetrical; only tempo bonus differs
    expect(Math.abs(eval_)).toBeLessThan(20);
  });

  it("returns positive when Red has material advantage", () => {
    // Red has an extra chariot (R)
    const fen = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    const base = evaluatePosition(fen);
    // Remove a black chariot
    const fenMinusBlackR = "1nbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    const withAdvantage = evaluatePosition(fenMinusBlackR);
    expect(withAdvantage).toBeGreaterThan(base);
  });

  it("handles soldier river crossing bonus", () => {
    // Red soldier on rank 5 (row 4 in FEN) has crossed the river
    const fenSoldierCrossed = "rnbakabnr/9/1c5c1/p1p1p1p1p/4P4/9/P1P3P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    const fenSoldierHome = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    const crossed = evaluatePosition(fenSoldierCrossed);
    const home = evaluatePosition(fenSoldierHome);
    // Crossed soldier should give more value
    expect(crossed).toBeGreaterThan(home);
  });
});

describe("countMaterial", () => {
  it("counts equal material for starting position", () => {
    const { red, black } = countMaterial(STARTING_FEN);
    expect(red).toBe(black);
    // 2R(180) + 2N(80) + 2B(40) + 2A(40) + 2C(90) + 5P(50) = 480
    expect(red).toBe(480);
  });

  it("detects material imbalance", () => {
    // Remove black's a-file chariot
    const fen = "1nbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    const { red, black } = countMaterial(fen);
    expect(red).toBe(480);
    expect(black).toBe(390); // 480 - 90 (chariot)
  });
});

describe("detectCapture", () => {
  it("detects a capture", () => {
    const before = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    // Black's a-file chariot captured (removed from board)
    const after = "1nbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b - - 0 1";
    const result = detectCapture(before, after);
    expect(result.isCapture).toBe(true);
    expect(result.capturedPiece).toBe("r");
    expect(result.capturedSide).toBe("black");
  });

  it("detects no capture", () => {
    const before = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    // Move cannon, no capture
    const after = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/2C3C2/9/RNBAKABNR b - - 1 1";
    const result = detectCapture(before, after);
    expect(result.isCapture).toBe(false);
    expect(result.capturedPiece).toBeNull();
  });
});
