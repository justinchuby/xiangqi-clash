/**
 * Tests for Phase 6 server types — GameConfig and HumanMoveMessage.
 *
 * Verifies type shape and validates that the types are structurally correct
 * by testing assignment compatibility.
 */

import { describe, it, expect } from "vitest";
import type {
  GameConfig,
  HumanMoveMessage,
  MoveRequest,
  CommentaryRequest,
  FallbackContext,
} from "../types";

describe("GameConfig type", () => {
  it("accepts ai_vs_ai mode", () => {
    const config: GameConfig = { gameMode: "ai_vs_ai" };
    expect(config.gameMode).toBe("ai_vs_ai");
    expect(config.humanSide).toBeUndefined();
    expect(config.humanArchetypeId).toBeUndefined();
  });

  it("accepts human_vs_ai mode with all fields", () => {
    const config: GameConfig = {
      gameMode: "human_vs_ai",
      humanSide: "red",
      humanArchetypeId: "philosopher",
    };
    expect(config.gameMode).toBe("human_vs_ai");
    expect(config.humanSide).toBe("red");
    expect(config.humanArchetypeId).toBe("philosopher");
  });

  it("accepts human_vs_ai with black side", () => {
    const config: GameConfig = {
      gameMode: "human_vs_ai",
      humanSide: "black",
      humanArchetypeId: "tactician",
    };
    expect(config.humanSide).toBe("black");
  });

  it("humanSide and humanArchetypeId are optional", () => {
    const config: GameConfig = { gameMode: "ai_vs_ai" };
    expect(config.humanSide).toBeUndefined();
    expect(config.humanArchetypeId).toBeUndefined();
  });
});

describe("HumanMoveMessage type", () => {
  it("has all required fields", () => {
    const msg: HumanMoveMessage = {
      from: "a0",
      to: "a1",
      player: "red",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    };
    expect(msg.from).toBe("a0");
    expect(msg.to).toBe("a1");
    expect(msg.player).toBe("red");
  });

  it("accepts optional capturedPiece", () => {
    const msg: HumanMoveMessage = {
      from: "h2",
      to: "h9",
      player: "red",
      fen: "test_fen",
      moveNumber: 5,
      gameHistory: ["h2e2", "h9g7"],
      isCapture: true,
      isCheck: false,
      capturedPiece: "Chariot",
    };
    expect(msg.capturedPiece).toBe("Chariot");
  });
});

describe("MoveRequest with gameConfig", () => {
  it("accepts gameConfig field", () => {
    const req: MoveRequest = {
      player: "red",
      fen: "test",
      legalMoves: ["h2e2"],
      moveNumber: 1,
      gameHistory: [],
      motto: "Attack!",
      gameConfig: {
        gameMode: "human_vs_ai",
        humanSide: "black",
        humanArchetypeId: "philosopher",
      },
    };
    expect(req.gameConfig?.gameMode).toBe("human_vs_ai");
    expect(req.gameConfig?.humanSide).toBe("black");
  });

  it("gameConfig is optional for backward compatibility", () => {
    const req: MoveRequest = {
      player: "red",
      fen: "test",
      legalMoves: ["h2e2"],
      moveNumber: 1,
      gameHistory: [],
      motto: "Attack!",
    };
    expect(req.gameConfig).toBeUndefined();
  });
});

describe("CommentaryRequest with gameConfig", () => {
  it("accepts gameConfig field", () => {
    const req: CommentaryRequest = {
      player: "black",
      fen: "test",
      move: "h2e2",
      moveNumber: 3,
      isCapture: false,
      isCheck: false,
      motto: "Patience.",
      gameConfig: {
        gameMode: "human_vs_ai",
        humanSide: "red",
      },
    };
    expect(req.gameConfig?.gameMode).toBe("human_vs_ai");
  });
});

describe("FallbackContext with isHumanMove", () => {
  it("accepts isHumanMove flag", () => {
    const ctx: FallbackContext = {
      moveType: "capture",
      player: "red",
      isHumanMove: true,
    };
    expect(ctx.isHumanMove).toBe(true);
  });

  it("isHumanMove is optional", () => {
    const ctx: FallbackContext = {
      moveType: "quiet",
      player: "black",
    };
    expect(ctx.isHumanMove).toBeUndefined();
  });
});
