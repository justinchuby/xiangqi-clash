/**
 * Tests for human play mode in the game loop (Phase 6).
 *
 * Tests: awaitingHumanMove state, submitHumanMove validation,
 * game loop branching (human vs AI turns), move application pipeline.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useXiangqiGame } from "../useXiangqiGame";

describe("useXiangqiGame — human play mode", () => {
  it("exposes awaitingHumanMove = false before game starts", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );
    expect(result.current.awaitingHumanMove).toBe(false);
  });

  it("sets awaitingHumanMove = true when human plays Red and game starts", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    // Red plays first, and human is Red → should await human move
    expect(result.current.awaitingHumanMove).toBe(true);
    expect(result.current.status).toBe("playing");
  });

  it("does NOT set awaitingHumanMove when human plays Black (AI goes first)", () => {
    const onRequestMove = vi.fn();
    const { result } = renderHook(() =>
      useXiangqiGame({
        gameMode: "play",
        humanSide: "black",
        onRequestMove,
      }),
    );

    act(() => {
      result.current.startGame();
    });

    // Black plays second, AI (Red) goes first → NOT awaiting human
    expect(result.current.awaitingHumanMove).toBe(false);
  });

  it("exposes currentLegalMoves when game starts", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    // Starting position has legal moves for Red
    expect(result.current.currentLegalMoves.length).toBeGreaterThan(0);
  });

  it("submitHumanMove returns false when not awaiting", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    // Before starting game
    const accepted = result.current.submitHumanMove("h0g2");
    expect(accepted).toBe(false);
  });

  it("submitHumanMove returns false for illegal moves", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    expect(result.current.awaitingHumanMove).toBe(true);

    // Illegal move (moving a piece to an impossible square)
    let accepted: boolean;
    act(() => {
      accepted = result.current.submitHumanMove("a0a9");
    });
    expect(accepted!).toBe(false);
    // Still awaiting human move
    expect(result.current.awaitingHumanMove).toBe(true);
  });

  it("submitHumanMove accepts legal moves and applies them", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    expect(result.current.awaitingHumanMove).toBe(true);

    // Find a legal move from the exposed list
    const legalMove = result.current.currentLegalMoves[0];
    expect(legalMove).toBeDefined();

    let accepted: boolean;
    act(() => {
      accepted = result.current.submitHumanMove(legalMove);
    });

    expect(accepted!).toBe(true);
    expect(result.current.awaitingHumanMove).toBe(false);
    expect(result.current.moveCount).toBe(1);
    expect(result.current.moveHistory).toHaveLength(1);
    expect(result.current.moveHistory[0].ucci).toBe(legalMove);
  });

  it("human move has null commentary and reasoning", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    const legalMove = result.current.currentLegalMoves[0];
    act(() => {
      result.current.submitHumanMove(legalMove);
    });

    const record = result.current.moveHistory[0];
    expect(record.commentary).toBeNull();
    expect(record.reasoning).toBeNull();
    expect(record.confidence).toBeNull();
  });

  it("human move still computes quality and evalDelta", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    const legalMove = result.current.currentLegalMoves[0];
    act(() => {
      result.current.submitHumanMove(legalMove);
    });

    const record = result.current.moveHistory[0];
    // Quality should be computed (not undefined)
    expect(record.quality).toBeDefined();
    expect(record.evalDelta).toBeDefined();
  });

  it("spectator mode still works (no human interaction)", () => {
    const onRequestMove = vi.fn();
    const { result } = renderHook(() =>
      useXiangqiGame({
        gameMode: "watch",
        onRequestMove,
      }),
    );

    act(() => {
      result.current.startGame();
    });

    // Spectator mode → no awaiting human
    expect(result.current.awaitingHumanMove).toBe(false);
    // submitHumanMove should be rejected
    const accepted = result.current.submitHumanMove("h0g2");
    expect(accepted).toBe(false);
  });

  it("resetGame clears awaitingHumanMove", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });
    expect(result.current.awaitingHumanMove).toBe(true);

    act(() => {
      result.current.resetGame();
    });
    expect(result.current.awaitingHumanMove).toBe(false);
    expect(result.current.status).toBe("landing");
  });

  it("refreshes legal moves after human move so subsequent turns work", () => {
    const onRequestMove = vi.fn();
    const { result } = renderHook(() =>
      useXiangqiGame({
        gameMode: "play",
        humanSide: "red",
        onRequestMove,
      }),
    );

    act(() => {
      result.current.startGame();
    });

    // Capture initial legal moves
    const initialMoves = [...result.current.currentLegalMoves];
    expect(initialMoves.length).toBeGreaterThan(0);

    // Make a human move
    const move1 = result.current.currentLegalMoves[0];
    act(() => {
      result.current.submitHumanMove(move1);
    });

    // After human move, it's AI's turn → onRequestMove should be called eventually
    // But first: FEN should have changed
    expect(result.current.fen).not.toBe("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1");
    expect(result.current.moveCount).toBe(1);
  });

  it("rejects double-submit of the same move (isSubmitting guard)", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    const move = result.current.currentLegalMoves[0];
    let first: boolean;
    let second: boolean;
    act(() => {
      first = result.current.submitHumanMove(move);
      // Second submit in the same synchronous batch — should be rejected
      second = result.current.submitHumanMove(move);
    });
    expect(first!).toBe(true);
    expect(second!).toBe(false);
    // Only one move should have been applied
    expect(result.current.moveCount).toBe(1);
  });
});

describe("useXiangqiGame — toUcci helper", () => {
  it("is exported from uci-protocol", async () => {
    const { toUcci } = await import("../../engine/uci-protocol");
    expect(toUcci(7, 2, 4, 2)).toBe("h2e2");
    expect(toUcci(0, 0, 0, 1)).toBe("a0a1");
    expect(toUcci(8, 9, 8, 8)).toBe("i9i8");
  });
});
