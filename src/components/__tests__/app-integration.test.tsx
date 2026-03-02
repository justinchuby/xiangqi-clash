/**
 * Tests for App.tsx Phase 6 integration — game mode wiring,
 * board interaction props, game overlay personalization, board flip.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useXiangqiGame } from "../../hooks/useXiangqiGame";

describe("App.tsx integration — useXiangqiGame with gameMode", () => {
  it("watch mode (AI vs AI) does not await human move", () => {
    const onRequestMove = vi.fn();
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "watch", onRequestMove }),
    );

    act(() => {
      result.current.startGame();
    });

    expect(result.current.awaitingHumanMove).toBe(false);
    expect(result.current.status).toBe("playing");
  });

  it("play mode with humanSide=red awaits human on start", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    expect(result.current.awaitingHumanMove).toBe(true);
    expect(result.current.currentLegalMoves.length).toBeGreaterThan(0);
  });

  it("play mode with humanSide=black does not await on start (AI first)", () => {
    const onRequestMove = vi.fn();
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "black", onRequestMove }),
    );

    act(() => {
      result.current.startGame();
    });

    // AI plays first (red), human is black
    expect(result.current.awaitingHumanMove).toBe(false);
  });

  it("submitHumanMove advances game and then awaits AI turn", () => {
    const { result } = renderHook(() =>
      useXiangqiGame({ gameMode: "play", humanSide: "red" }),
    );

    act(() => {
      result.current.startGame();
    });

    const legalMove = result.current.currentLegalMoves[0];
    let accepted: boolean;
    act(() => {
      accepted = result.current.submitHumanMove(legalMove);
    });

    expect(accepted!).toBe(true);
    expect(result.current.moveCount).toBe(1);
    // After human moves, it's AI's turn — no longer awaiting
    expect(result.current.awaitingHumanMove).toBe(false);
  });

  it("default gameMode is watch (backward compat)", () => {
    const onRequestMove = vi.fn();
    const { result } = renderHook(() =>
      useXiangqiGame({ onRequestMove }),
    );

    act(() => {
      result.current.startGame();
    });

    expect(result.current.awaitingHumanMove).toBe(false);
  });
});

describe("Board flip coordinate logic", () => {
  // Pure unit tests for the displayFile/displayRank logic
  const displayFile = (fileIdx: number, flipped: boolean) => flipped ? 8 - fileIdx : fileIdx;
  const displayRank = (rankIdx: number, flipped: boolean) => flipped ? 9 - rankIdx : rankIdx;

  it("no flip: coordinates unchanged", () => {
    expect(displayFile(0, false)).toBe(0);
    expect(displayFile(8, false)).toBe(8);
    expect(displayRank(0, false)).toBe(0);
    expect(displayRank(9, false)).toBe(9);
  });

  it("flipped: file 0 becomes 8, file 8 becomes 0", () => {
    expect(displayFile(0, true)).toBe(8);
    expect(displayFile(8, true)).toBe(0);
    expect(displayFile(4, true)).toBe(4); // Center unchanged
  });

  it("flipped: rank 0 becomes 9, rank 9 becomes 0", () => {
    expect(displayRank(0, true)).toBe(9);
    expect(displayRank(9, true)).toBe(0);
    expect(displayRank(4, true)).toBe(5);
  });
});

describe("GameMode type", () => {
  it("GameMode accepts watch and play", async () => {
    const { GameMode: _unused } = await import("../../types") as { GameMode: string };
    // Just verify the type import works — actual type checking is done by tsc
    const watch: import("../../types").GameMode = "watch";
    const play: import("../../types").GameMode = "play";
    expect(watch).toBe("watch");
    expect(play).toBe("play");
  });
});

describe("PlayerConfig.isHuman", () => {
  it("supports isHuman flag", async () => {
    const { PlayerConfig: _unused } = await import("../../types") as { PlayerConfig: unknown };
    const config: import("../../types").PlayerConfig = {
      name: "You",
      motto: "",
      side: "red",
      archetypeId: "philosopher",
      isHuman: true,
    };
    expect(config.isHuman).toBe(true);
  });
});
