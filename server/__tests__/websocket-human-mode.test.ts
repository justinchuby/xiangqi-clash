/**
 * Tests for Phase 6 WebSocket game config and human move handling.
 *
 * Tests: SET_GAME_CONFIG message, HUMAN_MOVE message,
 * game mode validation, human side enforcement, board orientation.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleWSMessage } from "../websocket";

// Mock dependencies
vi.mock("../acp-bridge", () => ({
  isACPAvailable: vi.fn(() => false),
  requestMove: vi.fn(),
  requestCommentary: vi.fn(),
  generateRivalMotto: vi.fn(),
}));

vi.mock("../move-validator", () => ({
  analyzePosition: vi.fn(() => ({
    valid: true,
    isGameOver: false,
    legalMoves: ["h2e2", "b0c2", "a0a1"],
  })),
  crossValidateLegalMoves: vi.fn((_, moves: string[]) => ({
    match: true,
    serverMoves: [...moves, "h2e2", "b0c2", "a0a1"],
    extraMoves: [],
    missingMoves: [],
  })),
}));

/** Create a mock WebSocket that captures sent messages */
function createMockSocket() {
  const messages: Record<string, unknown>[] = [];
  return {
    socket: {
      send: vi.fn((data: string) => {
        messages.push(JSON.parse(data));
      }),
    } as unknown as import("ws").WebSocket,
    messages,
  };
}

describe("SET_GAME_CONFIG", () => {
  it("acknowledges valid human_vs_ai config", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "red",
      humanArchetypeId: "philosopher",
    }));

    expect(messages).toHaveLength(1);
    expect(messages[0].type).toBe("GAME_CONFIG_ACK");
    expect(messages[0].gameMode).toBe("human_vs_ai");
    expect(messages[0].humanSide).toBe("red");
    expect(messages[0].humanArchetypeId).toBe("philosopher");
    expect(messages[0].boardOrientation).toBe("red");
  });

  it("sets boardOrientation based on humanSide", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "black",
    }));

    expect(messages[0].boardOrientation).toBe("black");
  });

  it("defaults boardOrientation to red for ai_vs_ai", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "ai_vs_ai",
    }));

    expect(messages[0].type).toBe("GAME_CONFIG_ACK");
    expect(messages[0].boardOrientation).toBe("red");
  });

  it("rejects human_vs_ai without humanSide", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      // missing humanSide
    }));

    expect(messages[0].type).toBe("ERROR");
    expect(messages[0].message).toContain("humanSide");
  });

  it("defaults to ai_vs_ai for invalid gameMode", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "invalid_mode",
    }));

    expect(messages[0].type).toBe("GAME_CONFIG_ACK");
    expect(messages[0].gameMode).toBe("ai_vs_ai");
  });

  it("accepts valid archetype IDs", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "red",
      humanArchetypeId: "tactician",
    }));

    expect(messages[0].humanArchetypeId).toBe("tactician");
  });

  it("ignores invalid archetype IDs", async () => {
    const { socket, messages } = createMockSocket();
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "red",
      humanArchetypeId: "fake_archetype",
    }));

    expect(messages[0].humanArchetypeId).toBeUndefined();
  });
});

describe("HUMAN_MOVE", () => {
  let socket: import("ws").WebSocket;
  let messages: Record<string, unknown>[];

  beforeEach(async () => {
    const mock = createMockSocket();
    socket = mock.socket;
    messages = mock.messages;

    // Configure as human_vs_ai first
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "red",
      humanArchetypeId: "philosopher",
    }));
    messages.length = 0; // Clear config ACK
  });

  it("rejects HUMAN_MOVE without prior SET_GAME_CONFIG", async () => {
    const fresh = createMockSocket();
    await handleWSMessage(fresh.socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "a0",
      to: "a1",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(fresh.messages[0].type).toBe("ERROR");
    expect(fresh.messages[0].message).toContain("SET_GAME_CONFIG");
  });

  it("rejects HUMAN_MOVE from AI side", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "black", // human is red, so black is AI
      from: "a9",
      to: "a8",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b - - 0 1",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("ERROR");
    expect(messages[0].message).toContain("human side");
  });

  it("rejects invalid player field", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "blue",
      from: "a0",
      to: "a1",
      fen: "test",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("ERROR");
    expect(messages[0].message).toContain("player");
  });

  it("rejects invalid square format", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "z9",
      to: "a1",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("ERROR");
    expect(messages[0].message).toContain("square");
  });

  it("rejects FEN that is too long", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "a0",
      to: "a1",
      fen: "x".repeat(201),
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("ERROR");
    expect(messages[0].message).toContain("FEN too long");
  });

  it("returns HUMAN_MOVE_RESULT for valid move", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "a0",
      to: "a1",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("HUMAN_MOVE_RESULT");
    expect(messages[0].player).toBe("red");
    expect(messages[0].move).toBe("a0a1");
    expect(messages[0].moveNumber).toBe(1);
    expect(messages[0].commentaryPlayer).toBe("black"); // AI reacts
    expect(typeof messages[0].commentary).toBe("string");
    expect((messages[0].commentary as string).length).toBeGreaterThan(0);
  });

  it("returns AI-side as commentaryPlayer", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "a0",
      to: "a1",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveNumber: 3,
      gameHistory: ["h2e2", "h9g7"],
      isCapture: false,
      isCheck: false,
    }));

    // Red is human, so black is AI — commentary comes from black
    expect(messages[0].commentaryPlayer).toBe("black");
  });

  it("includes capture info in result", async () => {
    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "h2",
      to: "h9",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1",
      moveNumber: 5,
      gameHistory: [],
      isCapture: true,
      isCheck: false,
      capturedPiece: "Horse",
    }));

    expect(messages[0].type).toBe("HUMAN_MOVE_RESULT");
    expect(messages[0].isCapture).toBe(true);
    expect(messages[0].capturedPiece).toBe("Horse");
  });
});

describe("HUMAN_MOVE with black human side", () => {
  it("accepts moves from black when human plays black", async () => {
    const { socket, messages } = createMockSocket();

    // Configure as black human
    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "black",
      humanArchetypeId: "trickster",
    }));
    messages.length = 0;

    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "black",
      from: "a9",
      to: "a8",
      fen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b - - 0 1",
      moveNumber: 2,
      gameHistory: ["h2e2"],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("HUMAN_MOVE_RESULT");
    expect(messages[0].commentaryPlayer).toBe("red"); // AI is red
  });

  it("rejects red moves when human plays black", async () => {
    const { socket, messages } = createMockSocket();

    await handleWSMessage(socket, JSON.stringify({
      type: "SET_GAME_CONFIG",
      gameMode: "human_vs_ai",
      humanSide: "black",
    }));
    messages.length = 0;

    await handleWSMessage(socket, JSON.stringify({
      type: "HUMAN_MOVE",
      player: "red",
      from: "a0",
      to: "a1",
      fen: "test",
      moveNumber: 1,
      gameHistory: [],
      isCapture: false,
      isCheck: false,
    }));

    expect(messages[0].type).toBe("ERROR");
    expect(messages[0].message).toContain("human side");
  });
});
