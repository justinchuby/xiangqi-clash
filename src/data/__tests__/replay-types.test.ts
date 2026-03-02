/**
 * Tests for replay-types — ReplayData types, REPLAY_VERSION, buildReplayData.
 */

import { describe, it, expect } from "vitest";
import {
  REPLAY_VERSION,
  buildReplayData,
} from "../replay-types";

describe("REPLAY_VERSION", () => {
  it("is a positive integer", () => {
    expect(Number.isInteger(REPLAY_VERSION)).toBe(true);
    expect(REPLAY_VERSION).toBeGreaterThan(0);
  });
});

describe("buildReplayData", () => {
  const baseParams = {
    redArchetype: "philosopher" as const,
    blackArchetype: "tactician" as const,
    winner: "red" as const,
    reason: "checkmate",
    moves: [
      { ucci: "h2e2", evaluation: 12, isCapture: false, isCheck: false },
      { ucci: "b9c7", evaluation: -8, quality: "great" as const, isCapture: false, isCheck: false },
    ],
    startTime: 1700000000000,
    endTime: 1700000300000,
  };

  it("sets version to REPLAY_VERSION", () => {
    const result = buildReplayData(baseParams);
    expect(result.version).toBe(REPLAY_VERSION);
  });

  it("copies archetype IDs", () => {
    const result = buildReplayData(baseParams);
    expect(result.redArchetype).toBe("philosopher");
    expect(result.blackArchetype).toBe("tactician");
  });

  it("copies winner and reason", () => {
    const result = buildReplayData(baseParams);
    expect(result.winner).toBe("red");
    expect(result.reason).toBe("checkmate");
  });

  it("sets moveCount from moves length", () => {
    const result = buildReplayData(baseParams);
    expect(result.moveCount).toBe(2);
  });

  it("maps move ucci and eval", () => {
    const result = buildReplayData(baseParams);
    expect(result.moves[0].ucci).toBe("h2e2");
    expect(result.moves[0].eval).toBe(12);
    expect(result.moves[1].ucci).toBe("b9c7");
    expect(result.moves[1].eval).toBe(-8);
  });

  it("omits neutral quality", () => {
    const params = {
      ...baseParams,
      moves: [
        { ucci: "a0a1", evaluation: 0, quality: "neutral" as const, isCapture: false, isCheck: false },
      ],
    };
    const result = buildReplayData(params);
    expect(result.moves[0].quality).toBeUndefined();
  });

  it("preserves non-neutral quality", () => {
    const result = buildReplayData(baseParams);
    expect(result.moves[1].quality).toBe("great");
  });

  it("omits zero evalDelta", () => {
    const params = {
      ...baseParams,
      moves: [
        { ucci: "a0a1", evaluation: 0, evalDelta: 0, isCapture: false, isCheck: false },
      ],
    };
    const result = buildReplayData(params);
    expect(result.moves[0].evalDelta).toBeUndefined();
  });

  it("preserves non-zero evalDelta", () => {
    const params = {
      ...baseParams,
      moves: [
        { ucci: "a0a1", evaluation: 50, evalDelta: 45, isCapture: false, isCheck: false },
      ],
    };
    const result = buildReplayData(params);
    expect(result.moves[0].evalDelta).toBe(45);
  });

  it("includes isCapture only when true", () => {
    const params = {
      ...baseParams,
      moves: [
        { ucci: "a0a1", evaluation: 0, isCapture: true, isCheck: false, capturedPiece: "r" as const },
        { ucci: "a1a2", evaluation: 0, isCapture: false, isCheck: false },
      ],
    };
    const result = buildReplayData(params);
    expect(result.moves[0].isCapture).toBe(true);
    expect(result.moves[0].capturedPiece).toBe("r");
    expect(result.moves[1].isCapture).toBeUndefined();
  });

  it("includes isCheck only when true", () => {
    const params = {
      ...baseParams,
      moves: [
        { ucci: "a0a1", evaluation: 0, isCapture: false, isCheck: true },
        { ucci: "a1a2", evaluation: 0, isCapture: false, isCheck: false },
      ],
    };
    const result = buildReplayData(params);
    expect(result.moves[0].isCheck).toBe(true);
    expect(result.moves[1].isCheck).toBeUndefined();
  });

  it("copies timestamps", () => {
    const result = buildReplayData(baseParams);
    expect(result.startTime).toBe(1700000000000);
    expect(result.endTime).toBe(1700000300000);
  });

  it("includes optional difficulty", () => {
    const result = buildReplayData({ ...baseParams, difficulty: "master" });
    expect(result.difficulty).toBe("master");
  });

  it("includes optional time control fields", () => {
    const result = buildReplayData({
      ...baseParams,
      timePreset: "blitz",
      timeInitial: 180,
      timeIncrement: 2,
    });
    expect(result.timePreset).toBe("blitz");
    expect(result.timeInitial).toBe(180);
    expect(result.timeIncrement).toBe(2);
  });

  it("includes optional humanSide and humanTimeRemainingMs", () => {
    const result = buildReplayData({
      ...baseParams,
      humanSide: "red",
      humanTimeRemainingMs: 45000,
    });
    expect(result.humanSide).toBe("red");
    expect(result.humanTimeRemainingMs).toBe(45000);
  });

  it("handles empty moves array", () => {
    const result = buildReplayData({ ...baseParams, moves: [] });
    expect(result.moveCount).toBe(0);
    expect(result.moves).toEqual([]);
  });

  it("handles draw winner", () => {
    const result = buildReplayData({ ...baseParams, winner: "draw", reason: "stalemate" });
    expect(result.winner).toBe("draw");
    expect(result.reason).toBe("stalemate");
  });

  it("omits undefined optional fields", () => {
    const result = buildReplayData(baseParams);
    expect(result.difficulty).toBeUndefined();
    expect(result.timePreset).toBeUndefined();
    expect(result.humanSide).toBeUndefined();
  });
});
