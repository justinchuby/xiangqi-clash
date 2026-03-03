/**
 * Tests for useGameAnnouncer hook — screen reader game event announcements.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import i18n from "../../i18n";
import {
  useGameAnnouncer,
  buildMoveAnnouncement,
  buildGameOverAnnouncement,
} from "../useGameAnnouncer";
import type { MoveRecord, Side } from "../../types";

const t = i18n.t.bind(i18n);

// === buildMoveAnnouncement tests ===

function makeMoveRecord(overrides: Partial<MoveRecord> = {}): MoveRecord {
  return {
    moveNumber: 1,
    ucci: "h2e2",
    fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w",
    evaluation: 0,
    player: "red" as Side,
    isCapture: false,
    isCheck: false,
    commentary: null,
    reasoning: null,
    thinkingTime: 100,
    confidence: null,
    ...overrides,
  };
}

describe("buildMoveAnnouncement", () => {
  it("announces basic move", () => {
    const move = makeMoveRecord({ ucci: "h2e2", player: "red" });
    expect(buildMoveAnnouncement(move, t)).toBe("Red moves h2 to e2");
  });

  it("announces capture with piece name", () => {
    const move = makeMoveRecord({
      ucci: "e2e7",
      player: "red",
      isCapture: true,
      capturedPiece: "p",
    });
    expect(buildMoveAnnouncement(move, t)).toBe("Red moves e2 to e7, captures Soldier");
  });

  it("announces check", () => {
    const move = makeMoveRecord({
      ucci: "h2e2",
      player: "black",
      isCheck: true,
    });
    expect(buildMoveAnnouncement(move, t)).toBe("Black moves h2 to e2. Check!");
  });

  it("announces capture + check", () => {
    const move = makeMoveRecord({
      ucci: "c3c7",
      player: "red",
      isCapture: true,
      capturedPiece: "c",
      isCheck: true,
    });
    expect(buildMoveAnnouncement(move, t)).toBe("Red moves c3 to c7, captures Cannon. Check!");
  });

  it("announces brilliant move", () => {
    const move = makeMoveRecord({ ucci: "h2e2", quality: "brilliant" });
    expect(buildMoveAnnouncement(move, t)).toContain("Brilliant move!");
  });

  it("announces blunder", () => {
    const move = makeMoveRecord({ ucci: "h2e2", quality: "blunder" });
    expect(buildMoveAnnouncement(move, t)).toContain("Blunder!");
  });

  it("does not add quality text for normal moves", () => {
    const move = makeMoveRecord({ ucci: "h2e2", quality: "great" });
    expect(buildMoveAnnouncement(move, t)).toBe("Red moves h2 to e2");
  });
});

// === buildGameOverAnnouncement tests ===

describe("buildGameOverAnnouncement", () => {
  it("announces checkmate win", () => {
    expect(buildGameOverAnnouncement("red", "checkmate", 42, t)).toBe(
      "Red wins by checkmate after 42 moves.",
    );
  });

  it("announces black win", () => {
    expect(buildGameOverAnnouncement("black", "checkmate", 30, t)).toBe(
      "Black wins by checkmate after 30 moves.",
    );
  });

  it("announces draw", () => {
    expect(buildGameOverAnnouncement("draw", "stalemate", 50, t)).toBe(
      "Game drawn by stalemate after 50 moves.",
    );
  });

  it("announces timeout", () => {
    expect(buildGameOverAnnouncement("red", "timeout", 25, t)).toBe(
      "Red wins by timeout after 25 moves.",
    );
  });
});

// === useGameAnnouncer hook tests ===

describe("useGameAnnouncer", () => {
  it("starts with empty announcement", () => {
    const { result } = renderHook(() =>
      useGameAnnouncer([], "idle", null, 0),
    );
    expect(result.current.announcement).toBe("");
  });

  it("announces game started", () => {
    const { result, rerender } = renderHook(
      ({ status }) => useGameAnnouncer([], status, null, 0),
      { initialProps: { status: "idle" } },
    );

    rerender({ status: "playing" });
    expect(result.current.announcement).toBe("Game started.");
  });

  it("announces game paused", () => {
    const { result, rerender } = renderHook(
      ({ status }) => useGameAnnouncer([], status, null, 0),
      { initialProps: { status: "playing" } },
    );

    rerender({ status: "paused" });
    expect(result.current.announcement).toBe("Game paused.");
  });

  it("announces new move", () => {
    const move1 = makeMoveRecord({ ucci: "h2e2", player: "red" });
    const { result, rerender } = renderHook(
      ({ moves }) => useGameAnnouncer(moves, "playing", null, moves.length),
      { initialProps: { moves: [] as MoveRecord[] } },
    );

    rerender({ moves: [move1] });
    expect(result.current.announcement).toBe("Red moves h2 to e2");
  });

  it("announces game over", () => {
    const move1 = makeMoveRecord();
    const gameResult = { winner: "red" as const, reason: "checkmate" };

    const { result, rerender } = renderHook(
      ({ status, gr }) => useGameAnnouncer([move1], status, gr, 1),
      { initialProps: { status: "playing", gr: null as typeof gameResult | null } },
    );

    rerender({ status: "game_over", gr: gameResult });
    expect(result.current.announcement).toBe("Red wins by checkmate after 1 moves.");
  });
});
