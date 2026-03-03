/**
 * Tests for RoomManager — room-based pub/sub for Watch Party.
 *
 * Uses mock WebSocket objects for testing without real connections.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { WebSocket } from "ws";
import {
  RoomManager,
  MAX_ROOMS,
  MAX_SPECTATORS,
  MAX_CHAT_MESSAGES,
  CHAT_RATE_MS,
  EMOJI_RATE_MS,
} from "../room-manager";

/** Create a mock WebSocket with send/close tracking */
function createMockWs(): WebSocket & { _messages: string[]; _closed: boolean } {
  const messages: string[] = [];
  let closed = false;
  return {
    send: vi.fn((data: string) => messages.push(data)),
    close: vi.fn(() => { closed = true; }),
    readyState: 1, // OPEN
    get _messages() { return messages; },
    get _closed() { return closed; },
  } as unknown as WebSocket & { _messages: string[]; _closed: boolean };
}

function getMessages(ws: WebSocket & { _messages: string[] }): Record<string, unknown>[] {
  return ws._messages.map((m) => JSON.parse(m));
}

let rm: RoomManager;

beforeEach(() => {
  rm = new RoomManager();
  vi.useFakeTimers();
});

afterEach(() => {
  rm.stopCleanup();
  rm.reset();
  vi.useRealTimers();
});

// === Room ID Generation ===

describe("generateRoomId", () => {
  it("returns 8-char alphanumeric string", () => {
    const id = rm.generateRoomId();
    expect(id).toHaveLength(8);
    expect(id).toMatch(/^[A-Z2-9]+$/);
  });

  it("does not contain confusing characters (0/O/1/I)", () => {
    // Generate many IDs and check none contain 0, O, 1, I
    for (let i = 0; i < 50; i++) {
      const id = rm.generateRoomId();
      expect(id).not.toMatch(/[01OI]/);
    }
  });

  it("generates unique IDs", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      // Create rooms so IDs are tracked (collision check)
      const ws = createMockWs();
      const id = rm.createRoom(ws);
      if (id) ids.add(id);
    }
    // All generated IDs should be unique (up to MAX_ROOMS)
    expect(ids.size).toBe(MAX_ROOMS);
  });
});

// === Create Room ===

describe("createRoom", () => {
  it("creates a room and returns ID", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs);
    expect(roomId).toBeTruthy();
    expect(roomId).toHaveLength(8);
    expect(rm.getRoomCount()).toBe(1);
  });

  it("stores host WebSocket reference", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const room = rm.getRoom(roomId);
    expect(room?.hostWs).toBe(hostWs);
  });

  it("initializes with starting FEN and waiting status", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const room = rm.getRoom(roomId);
    expect(room?.state.currentFen).toContain("rnbakabnr");
    expect(room?.state.status).toBe("waiting");
    expect(room?.state.moves).toEqual([]);
  });

  it("rejects when host already has a room", () => {
    const hostWs = createMockWs();
    rm.createRoom(hostWs);
    const second = rm.createRoom(hostWs);
    expect(second).toBeNull();
    expect(rm.getRoomCount()).toBe(1);
  });

  it("enforces max rooms limit", () => {
    for (let i = 0; i < MAX_ROOMS; i++) {
      const ws = createMockWs();
      expect(rm.createRoom(ws)).toBeTruthy();
    }
    const ws = createMockWs();
    expect(rm.createRoom(ws)).toBeNull();
    expect(rm.getRoomCount()).toBe(MAX_ROOMS);
  });
});

// === Join Room ===

describe("joinRoom", () => {
  it("adds spectator and returns game state", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();

    const state = rm.joinRoom(roomId, specWs, { clientId: "client-1" });
    expect(state).not.toBeNull();
    expect(state?.status).toBe("waiting");
  });

  it("auto-numbers anonymous spectators", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    const spec1 = createMockWs();
    const spec2 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    rm.joinRoom(roomId, spec2, { clientId: "c2" });

    const room = rm.getRoom(roomId)!;
    const infos = [...room.spectators.values()];
    expect(infos[0].displayName).toBe("Spectator 1");
    expect(infos[1].displayName).toBe("Spectator 2");
  });

  it("uses provided display name if not empty/default", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();

    rm.joinRoom(roomId, specWs, { clientId: "c1", displayName: "Alice" });
    const room = rm.getRoom(roomId)!;
    const info = room.spectators.get(specWs);
    expect(info?.displayName).toBe("Alice");
  });

  it("notifies host of spectator join", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();

    rm.joinRoom(roomId, specWs, { clientId: "c1" });
    const msgs = getMessages(hostWs);
    const joinMsg = msgs.find((m) => m.type === "SPECTATOR_JOINED");
    expect(joinMsg).toBeDefined();
    expect(joinMsg?.count).toBe(1);
  });

  it("returns null for non-existent room", () => {
    const specWs = createMockWs();
    expect(rm.joinRoom("FAKE1234", specWs, { clientId: "c1" })).toBeNull();
  });

  it("enforces max spectators limit", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    for (let i = 0; i < MAX_SPECTATORS; i++) {
      const ws = createMockWs();
      expect(rm.joinRoom(roomId, ws, { clientId: `c${i}` })).not.toBeNull();
    }

    const ws = createMockWs();
    expect(rm.joinRoom(roomId, ws, { clientId: "overflow" })).toBeNull();
  });
});

// === Leave Room ===

describe("leaveRoom", () => {
  it("removes spectator from room", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    rm.leaveRoom(roomId, specWs);
    expect(rm.getRoom(roomId)?.spectators.size).toBe(0);
  });

  it("notifies host of spectator leave", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    hostWs._messages.length = 0; // Clear join messages
    rm.leaveRoom(roomId, specWs);
    const msgs = getMessages(hostWs);
    const leaveMsg = msgs.find((m) => m.type === "SPECTATOR_LEFT");
    expect(leaveMsg).toBeDefined();
    expect(leaveMsg?.count).toBe(0);
  });

  it("is no-op for non-existent room", () => {
    const ws = createMockWs();
    expect(() => rm.leaveRoom("FAKE1234", ws)).not.toThrow();
  });
});

// === Destroy Room ===

describe("destroyRoom", () => {
  it("removes room and notifies spectators", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    rm.destroyRoom(roomId, "Test close");
    expect(rm.getRoom(roomId)).toBeNull();
    expect(rm.getRoomCount()).toBe(0);

    const msgs = getMessages(specWs);
    const closeMsg = msgs.find((m) => m.type === "ROOM_CLOSED");
    expect(closeMsg).toBeDefined();
    expect(closeMsg?.reason).toBe("Test close");
  });

  it("clears host room mapping", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    rm.destroyRoom(roomId);

    // Host can create a new room
    const newId = rm.createRoom(hostWs);
    expect(newId).toBeTruthy();
  });
});

// === Broadcast Move ===

describe("broadcastMove", () => {
  it("sends ROOM_MOVE to all spectators", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    const spec2 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    rm.joinRoom(roomId, spec2, { clientId: "c2" });

    const move = {
      ucci: "b2e2",
      fen: "test-fen",
      side: "red" as const,
      moveNumber: 1,
      timestamp: Date.now(),
    };

    spec1._messages.length = 0;
    spec2._messages.length = 0;
    rm.broadcastMove(roomId, move);

    const msgs1 = getMessages(spec1);
    const msgs2 = getMessages(spec2);
    expect(msgs1.some((m) => m.type === "ROOM_MOVE")).toBe(true);
    expect(msgs2.some((m) => m.type === "ROOM_MOVE")).toBe(true);
  });

  it("appends move to room state", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    const move = {
      ucci: "b2e2",
      fen: "test-fen",
      side: "red" as const,
      moveNumber: 1,
      timestamp: Date.now(),
    };

    rm.broadcastMove(roomId, move);
    const room = rm.getRoom(roomId)!;
    expect(room.state.moves).toHaveLength(1);
    expect(room.state.currentFen).toBe("test-fen");
  });

  it("is no-op for non-existent room", () => {
    expect(() => rm.broadcastMove("FAKE1234", {
      ucci: "b2e2",
      fen: "f",
      side: "red",
      moveNumber: 1,
      timestamp: Date.now(),
    })).not.toThrow();
  });
});

// === Game State Update ===

describe("updateGameState", () => {
  it("updates room state and broadcasts", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    specWs._messages.length = 0;
    rm.updateGameState(roomId, { status: "playing" });

    const room = rm.getRoom(roomId)!;
    expect(room.state.status).toBe("playing");

    const msgs = getMessages(specWs);
    expect(msgs.some((m) => m.type === "ROOM_GAME_UPDATE")).toBe(true);
  });

  it("broadcasts prediction results at game over", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    rm.setPrediction(roomId, "c1", "red");

    specWs._messages.length = 0;
    rm.updateGameState(roomId, {
      status: "game_over",
      result: { winner: "red", reason: "checkmate" },
    });

    const msgs = getMessages(specWs);
    const result = msgs.find((m) => m.type === "ROOM_PREDICTION_RESULT");
    expect(result).toBeDefined();
    expect(result?.winner).toBe("red");
    expect(result?.correct).toBe(true);
  });

  it("sends incorrect prediction result", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    rm.setPrediction(roomId, "c1", "black");

    specWs._messages.length = 0;
    rm.updateGameState(roomId, {
      status: "game_over",
      result: { winner: "red", reason: "checkmate" },
    });

    const msgs = getMessages(specWs);
    const result = msgs.find((m) => m.type === "ROOM_PREDICTION_RESULT");
    expect(result?.correct).toBe(false);
  });
});

// === Chat ===

describe("addChat", () => {
  it("adds message and broadcasts to spectators", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    const spec2 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    rm.joinRoom(roomId, spec2, { clientId: "c2" });

    spec1._messages.length = 0;
    spec2._messages.length = 0;
    const result = rm.addChat(roomId, spec1, "Great move!");
    expect(result.sent).toBe(true);

    const msgs2 = getMessages(spec2);
    expect(msgs2.some((m) => m.type === "ROOM_CHAT")).toBe(true);
  });

  it("enforces rate limit (3s per client)", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    const r1 = rm.addChat(roomId, specWs, "First");
    expect(r1.sent).toBe(true);

    const r2 = rm.addChat(roomId, specWs, "Second");
    expect(r2.sent).toBe(false);
    expect(r2).toHaveProperty("reason");
  });

  it("allows message after rate limit expires", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    rm.addChat(roomId, specWs, "First");
    vi.advanceTimersByTime(CHAT_RATE_MS + 1);
    const r2 = rm.addChat(roomId, specWs, "Second");
    expect(r2.sent).toBe(true);
  });

  it("rejects non-spectator", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const outsider = createMockWs();

    const result = rm.addChat(roomId, outsider, "Hello");
    expect(result.sent).toBe(false);
  });

  it("maintains ring buffer (max 100 messages)", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    // Send 105 messages (bypass rate limit with time advances)
    for (let i = 0; i < MAX_CHAT_MESSAGES + 5; i++) {
      vi.advanceTimersByTime(CHAT_RATE_MS + 1);
      rm.addChat(roomId, specWs, `Message ${i}`);
    }

    const room = rm.getRoom(roomId)!;
    expect(room.chat.length).toBe(MAX_CHAT_MESSAGES);
    // Oldest messages dropped
    expect(room.chat[0].text).toBe("Message 5");
  });
});

// === Predictions ===

describe("predictions", () => {
  it("sets prediction for a client", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    const result = rm.setPrediction(roomId, "c1", "red");
    expect(result).toBe(true);

    const dist = rm.getPredictionDistribution(roomId);
    expect(dist.red).toBe(1);
    expect(dist.black).toBe(0);
    expect(dist.draw).toBe(0);
  });

  it("allows changing prediction", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    rm.setPrediction(roomId, "c1", "red");
    rm.setPrediction(roomId, "c1", "black");

    const dist = rm.getPredictionDistribution(roomId);
    expect(dist.red).toBe(0);
    expect(dist.black).toBe(1);
  });

  it("tracks multiple clients independently", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    rm.setPrediction(roomId, "c1", "red");
    rm.setPrediction(roomId, "c2", "black");
    rm.setPrediction(roomId, "c3", "red");

    const dist = rm.getPredictionDistribution(roomId);
    expect(dist.red).toBe(2);
    expect(dist.black).toBe(1);
    expect(dist.draw).toBe(0);
  });

  it("locks predictions after game over", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    rm.updateGameState(roomId, {
      status: "game_over",
      result: { winner: "red", reason: "checkmate" },
    });

    const result = rm.setPrediction(roomId, "c1", "red");
    expect(result).toBe(false);
  });

  it("broadcasts distribution update on prediction", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    specWs._messages.length = 0;
    rm.setPrediction(roomId, "c1", "draw");

    const msgs = getMessages(specWs);
    const update = msgs.find((m) => m.type === "ROOM_PREDICTION_UPDATE");
    expect(update).toBeDefined();
    expect((update?.predictions as Record<string, number>)?.draw).toBe(1);
  });
});

// === Host Disconnect ===

describe("handleHostDisconnect", () => {
  it("sets hostWs to null", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    rm.handleHostDisconnect(hostWs);
    const room = rm.getRoom(roomId);
    expect(room?.hostWs).toBeNull();
  });

  it("notifies spectators of host disconnect", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    specWs._messages.length = 0;
    rm.handleHostDisconnect(hostWs);

    const msgs = getMessages(specWs);
    expect(msgs.some((m) => m.type === "ROOM_GAME_UPDATE")).toBe(true);
  });

  it("destroys room after grace period (2 min)", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    rm.handleHostDisconnect(hostWs);
    expect(rm.getRoom(roomId)).not.toBeNull();

    vi.advanceTimersByTime(2 * 60 * 1000 + 1);
    expect(rm.getRoom(roomId)).toBeNull();
  });

  it("is no-op for non-host socket", () => {
    const hostWs = createMockWs();
    rm.createRoom(hostWs);
    const randomWs = createMockWs();

    expect(() => rm.handleHostDisconnect(randomWs)).not.toThrow();
    expect(rm.getRoomCount()).toBe(1);
  });
});

// === Cleanup ===

describe("cleanup", () => {
  it("destroys game-over rooms after 5 min", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    rm.updateGameState(roomId, {
      status: "game_over",
      result: { winner: "red", reason: "checkmate" },
    });

    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    rm.cleanup();
    expect(rm.getRoom(roomId)).toBeNull();
  });

  it("keeps active rooms", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    rm.updateGameState(roomId, { status: "playing" });

    vi.advanceTimersByTime(10 * 60 * 1000); // 10 min
    rm.cleanup();
    expect(rm.getRoom(roomId)).not.toBeNull();
  });

  it("destroys empty rooms (no host + no spectators) after 2 min", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    rm.handleHostDisconnect(hostWs);

    // Grace timeout already handles this, but cleanup is a backup
    vi.advanceTimersByTime(2 * 60 * 1000 + 1);
    rm.cleanup();
    expect(rm.getRoom(roomId)).toBeNull();
  });
});

// === Room Snapshot ===

describe("getRoomSnapshot", () => {
  it("returns full state for sync", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const specWs = createMockWs();
    rm.joinRoom(roomId, specWs, { clientId: "c1" });

    const snapshot = rm.getRoomSnapshot(roomId);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.room.status).toBe("waiting");
    expect(snapshot?.chat).toEqual([]);
    expect(snapshot?.predictions).toEqual({ red: 0, black: 0, draw: 0 });
    expect(snapshot?.spectatorCount).toBe(1);
  });

  it("returns null for non-existent room", () => {
    expect(rm.getRoomSnapshot("FAKE1234")).toBeNull();
  });

  it("includes move history for late joiners", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;

    rm.broadcastMove(roomId, {
      ucci: "b2e2",
      fen: "fen1",
      side: "red",
      moveNumber: 1,
      timestamp: Date.now(),
    });
    rm.broadcastMove(roomId, {
      ucci: "h9g7",
      fen: "fen2",
      side: "black",
      moveNumber: 2,
      timestamp: Date.now(),
    });

    const snapshot = rm.getRoomSnapshot(roomId);
    expect(snapshot?.room.moves).toHaveLength(2);
    expect(snapshot?.room.currentFen).toBe("fen2");
  });
});

// === Emoji Broadcast ===

describe("broadcastEmoji", () => {
  it("broadcasts EMOJI_REACTION to all spectators", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    const spec2 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    rm.joinRoom(roomId, spec2, { clientId: "c2" });

    spec1._messages.length = 0;
    spec2._messages.length = 0;
    rm.broadcastEmoji(roomId, "🔥", "Spectator 1");

    const msgs1 = getMessages(spec1);
    const msgs2 = getMessages(spec2);
    expect(msgs1.some((m) => m.type === "EMOJI_REACTION")).toBe(true);
    expect(msgs2.some((m) => m.type === "EMOJI_REACTION")).toBe(true);
    const emojiMsg = msgs1.find((m) => m.type === "EMOJI_REACTION");
    expect(emojiMsg?.emoji).toBe("🔥");
    expect(emojiMsg?.sender).toBe("Spectator 1");
  });

  it("is no-op for non-existent room", () => {
    expect(() => rm.broadcastEmoji("FAKE1234", "🔥", "test")).not.toThrow();
  });

  it("rate limits emoji per client (SC #1)", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    spec1._messages.length = 0;

    // First emoji should succeed
    const result1 = rm.broadcastEmoji(roomId, "🔥", "Spectator 1", "c1");
    expect(result1).toBe(true);
    expect(getMessages(spec1).some((m) => m.type === "EMOJI_REACTION")).toBe(true);

    spec1._messages.length = 0;

    // Second emoji immediately should be rate limited
    const result2 = rm.broadcastEmoji(roomId, "👏", "Spectator 1", "c1");
    expect(result2).toBe(false);
    expect(spec1._messages.length).toBe(0);
  });

  it("allows emoji after rate limit window expires", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    spec1._messages.length = 0;

    rm.broadcastEmoji(roomId, "🔥", "Spectator 1", "c1");
    spec1._messages.length = 0;

    // Advance past rate limit
    vi.advanceTimersByTime(EMOJI_RATE_MS + 100);

    const result = rm.broadcastEmoji(roomId, "👏", "Spectator 1", "c1");
    expect(result).toBe(true);
    expect(getMessages(spec1).some((m) => m.emoji === "👏")).toBe(true);
  });

  it("rate limits each client independently", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    const spec2 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    rm.joinRoom(roomId, spec2, { clientId: "c2" });
    spec1._messages.length = 0;
    spec2._messages.length = 0;

    // c1 sends emoji
    rm.broadcastEmoji(roomId, "🔥", "Spectator 1", "c1");
    spec1._messages.length = 0;
    spec2._messages.length = 0;

    // c2 can still send (independent limit)
    const result = rm.broadcastEmoji(roomId, "😲", "Spectator 2", "c2");
    expect(result).toBe(true);
  });

  it("allows emoji without clientId (backwards compat)", () => {
    const hostWs = createMockWs();
    const roomId = rm.createRoom(hostWs)!;
    const spec1 = createMockWs();
    rm.joinRoom(roomId, spec1, { clientId: "c1" });
    spec1._messages.length = 0;

    // Without clientId — no rate limiting (host relay)
    const result1 = rm.broadcastEmoji(roomId, "🔥", "Host");
    expect(result1).toBe(true);
    const result2 = rm.broadcastEmoji(roomId, "👏", "Host");
    expect(result2).toBe(true);
  });
});
