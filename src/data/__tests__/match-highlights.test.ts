// @vitest-environment jsdom
/**
 * Tests for extractMatchHighlights — Phase 7 data extraction.
 *
 * Validates highlight computation from MoveRecord[] arrays
 * covering quality scoring, combo tracking, captures, and edge cases.
 */

import { describe, it, expect } from "vitest";
import { extractMatchHighlights } from "../match-types";
import type { MoveRecord } from "../../types";
import type { MoveQuality } from "../../engine/heuristic-eval";

/** Helper to create a minimal MoveRecord with overrides */
function makeMoveRecord(overrides: Partial<MoveRecord> = {}): MoveRecord {
  return {
    moveNumber: 1,
    ucci: "h2e2",
    fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR",
    evaluation: 0,
    player: "red",
    isCapture: false,
    isCheck: false,
    commentary: null,
    reasoning: null,
    thinkingTime: 500,
    confidence: null,
    ...overrides,
  };
}

describe("extractMatchHighlights", () => {
  it("returns defaults for empty move history", () => {
    const now = Date.now();
    const hl = extractMatchHighlights([], now - 10000, now);
    expect(hl.moveCount).toBe(0);
    expect(hl.brilliantMoves).toBe(0);
    expect(hl.blunders).toBe(0);
    expect(hl.captureCount).toBe(0);
    expect(hl.biggestSwing).toBe(0);
    expect(hl.longestCombo).toBe(0);
    expect(hl.averageMoveQuality).toBe("neutral"); // default avg=3
    expect(hl.duration).toBe(10);
  });

  it("counts brilliant moves and blunders", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({ quality: "brilliant" as MoveQuality }),
      makeMoveRecord({ quality: "great" as MoveQuality }),
      makeMoveRecord({ quality: "blunder" as MoveQuality }),
      makeMoveRecord({ quality: "brilliant" as MoveQuality }),
      makeMoveRecord({ quality: "blunder" as MoveQuality }),
    ];
    const hl = extractMatchHighlights(moves, 0, 5000);
    expect(hl.brilliantMoves).toBe(2);
    expect(hl.blunders).toBe(2);
    expect(hl.moveCount).toBe(5);
  });

  it("counts captures", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({ isCapture: true, capturedPiece: "rook" as any }),
      makeMoveRecord({ isCapture: false }),
      makeMoveRecord({ isCapture: true, capturedPiece: "pawn" as any }),
      makeMoveRecord({ isCapture: true, capturedPiece: "knight" as any }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.captureCount).toBe(3);
  });

  it("tracks biggest eval swing", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({ evalDelta: 50 }),
      makeMoveRecord({ evalDelta: -200 }),
      makeMoveRecord({ evalDelta: 150 }),
      makeMoveRecord({ evalDelta: -30 }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.biggestSwing).toBe(200);
  });

  it("computes longest combo of good+ moves by same player", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({ player: "red", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "red", quality: "great" as MoveQuality }),
      makeMoveRecord({ player: "red", quality: "brilliant" as MoveQuality }),
      // Red has 3-combo
      makeMoveRecord({ player: "red", quality: "blunder" as MoveQuality }),
      // Combo breaks
      makeMoveRecord({ player: "black", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "black", quality: "good" as MoveQuality }),
      // Black has 2-combo
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.longestCombo).toBe(3);
  });

  it("resets combo when player switches", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({ player: "red", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "black", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "red", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "black", quality: "good" as MoveQuality }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    // Each player switch resets to 1
    expect(hl.longestCombo).toBe(1);
  });

  it("computes average move quality", () => {
    // All brilliant (score 6) → average quality = "brilliant"
    const moves: MoveRecord[] = [
      makeMoveRecord({ quality: "brilliant" as MoveQuality }),
      makeMoveRecord({ quality: "brilliant" as MoveQuality }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.averageMoveQuality).toBe("brilliant");
  });

  it("computes mixed average quality correctly", () => {
    // good=4, neutral=3, blunder=0 → avg = 7/3 ≈ 2.33 → "inaccuracy"
    const moves: MoveRecord[] = [
      makeMoveRecord({ quality: "good" as MoveQuality }),
      makeMoveRecord({ quality: "neutral" as MoveQuality }),
      makeMoveRecord({ quality: "blunder" as MoveQuality }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.averageMoveQuality).toBe("inaccuracy");
  });

  it("computes duration from timestamps", () => {
    const start = 1000000;
    const end = start + 65432; // 65.432 seconds
    const hl = extractMatchHighlights([], start, end);
    expect(hl.duration).toBe(65);
  });

  it("handles zero duration (start === end)", () => {
    const hl = extractMatchHighlights([], 1000, 1000);
    expect(hl.duration).toBe(0);
  });

  it("does not go negative for duration", () => {
    const hl = extractMatchHighlights([], 5000, 1000);
    expect(hl.duration).toBe(0);
  });

  it("ignores moves without quality for quality stats", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({ quality: "good" as MoveQuality }),
      makeMoveRecord({}), // no quality
      makeMoveRecord({}), // no quality
      makeMoveRecord({ quality: "great" as MoveQuality }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    // avg = (4+5)/2 = 4.5 → "great"
    expect(hl.averageMoveQuality).toBe("great");
    expect(hl.brilliantMoves).toBe(0);
    expect(hl.blunders).toBe(0);
  });

  it("handles moves without evalDelta for swing calculation", () => {
    const moves: MoveRecord[] = [
      makeMoveRecord({}), // no evalDelta
      makeMoveRecord({ evalDelta: 100 }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.biggestSwing).toBe(100);
  });

  it("combo tracks correctly across a full game scenario", () => {
    const moves: MoveRecord[] = [
      // Red opening: good good great (3)
      makeMoveRecord({ player: "red", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "red", quality: "good" as MoveQuality }),
      makeMoveRecord({ player: "red", quality: "great" as MoveQuality }),
      // Black counter: brilliant brilliant brilliant brilliant (4) — longest
      makeMoveRecord({ player: "black", quality: "brilliant" as MoveQuality }),
      makeMoveRecord({ player: "black", quality: "brilliant" as MoveQuality }),
      makeMoveRecord({ player: "black", quality: "brilliant" as MoveQuality }),
      makeMoveRecord({ player: "black", quality: "brilliant" as MoveQuality }),
      // Red blunders
      makeMoveRecord({ player: "red", quality: "blunder" as MoveQuality }),
    ];
    const hl = extractMatchHighlights(moves, 0, 1000);
    expect(hl.longestCombo).toBe(4);
  });
});
