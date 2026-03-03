/**
 * Room manager — in-memory room-based pub/sub for Watch Party.
 *
 * Manages game rooms with host WebSocket + spectator connections.
 * Handles room creation, joining, move broadcast, chat, predictions,
 * host disconnect grace period, and auto-cleanup.
 *
 * Rooms are ephemeral — lost on server restart. No database persistence.
 *
 * Phase 14 — Watch Party.
 */

import type { WebSocket } from "ws";

// === Types ===

export interface BroadcastMove {
  ucci: string;
  fen: string;
  side: "red" | "black";
  evaluation?: number;
  quality?: string;
  commentary?: string;
  moveNumber: number;
  timestamp: number;
}

export interface RoomGameState {
  players: {
    red: { archetype: string; motto: string; displayName: string };
    black: { archetype: string; motto: string; displayName: string };
  };
  moves: BroadcastMove[];
  currentFen: string;
  status: "waiting" | "playing" | "game_over";
  result?: { winner: "red" | "black" | "draw"; reason: string };
  difficulty: string;
  timeControl: string;
  startedAt: number;
  /** Detected opening name (set by host client via GAME_STATE_UPDATE) */
  opening?: { name: string; nameCN: string; classification: string };
}

export interface SpectatorInfo {
  clientId: string;
  joinedAt: number;
  displayName: string;
}

export interface ChatMessage {
  id: string;
  clientId: string;
  displayName: string;
  text: string;
  timestamp: number;
}

export interface GameRoom {
  id: string;
  hostWs: WebSocket | null;
  spectators: Map<WebSocket, SpectatorInfo>;
  state: RoomGameState;
  chat: ChatMessage[];
  predictions: Map<string, "red" | "black" | "draw">;
  createdAt: number;
  lastActivityAt: number;
  nextSpectatorNumber: number;
  graceTimeout: ReturnType<typeof setTimeout> | null;
  chatLimits: Map<string, number>;
  emojiLimits: Map<string, number>;
}

export interface RoomSnapshot {
  room: RoomGameState;
  chat: ChatMessage[];
  predictions: Record<string, number>;
  spectatorCount: number;
}

// === Constants ===

/** No 0/O/1/I to avoid confusion */
const ROOM_ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_ID_LENGTH = 8;

/** Xiangqi starting position FEN */
const STARTING_FEN =
  "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";

// === Limits ===

export const MAX_ROOMS = 50;
export const MAX_SPECTATORS = 20;
export const MAX_CHAT_MESSAGES = 100;
export const CHAT_RATE_MS = 3_000;
export const EMOJI_RATE_MS = 1_000;
export const GRACE_PERIOD_GAME_OVER_MS = 5 * 60 * 1_000;
export const GRACE_PERIOD_EMPTY_MS = 2 * 60 * 1_000;
const CLEANUP_INTERVAL_MS = 60 * 1_000;

// === Helpers ===

function sendJSON(ws: WebSocket, data: Record<string, unknown>): void {
  try {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(data));
    }
  } catch {
    // Socket may have closed
  }
}

function generateChatId(): string {
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// === RoomManager ===

export class RoomManager {
  private rooms = new Map<string, GameRoom>();
  private hostRooms = new Map<WebSocket, string>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  /** Start periodic cleanup of stale rooms */
  startCleanup(): void {
    if (!this.cleanupInterval) {
      this.cleanupInterval = setInterval(() => this.cleanup(), CLEANUP_INTERVAL_MS);
      if (this.cleanupInterval.unref) this.cleanupInterval.unref();
    }
  }

  /** Stop cleanup timer (for tests / shutdown) */
  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /** Reset all rooms (for testing) */
  reset(): void {
    for (const room of this.rooms.values()) {
      if (room.graceTimeout) clearTimeout(room.graceTimeout);
    }
    this.rooms.clear();
    this.hostRooms.clear();
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  /** Generate a unique 8-char alphanumeric room ID */
  generateRoomId(): string {
    let id: string;
    let attempts = 0;
    do {
      id = Array.from({ length: ROOM_ID_LENGTH }, () =>
        ROOM_ID_CHARS[Math.floor(Math.random() * ROOM_ID_CHARS.length)],
      ).join("");
      attempts++;
      if (attempts > 100) throw new Error("Failed to generate unique room ID");
    } while (this.rooms.has(id));
    return id;
  }

  /** Create a new room. Returns room ID or null if limit reached / host already has a room. */
  createRoom(hostWs: WebSocket): string | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    if (this.hostRooms.has(hostWs)) return null;

    const id = this.generateRoomId();
    const room: GameRoom = {
      id,
      hostWs,
      spectators: new Map(),
      state: {
        players: {
          red: { archetype: "", motto: "", displayName: "" },
          black: { archetype: "", motto: "", displayName: "" },
        },
        moves: [],
        currentFen: STARTING_FEN,
        status: "waiting",
        difficulty: "standard",
        timeControl: "none",
        startedAt: Date.now(),
      },
      chat: [],
      predictions: new Map(),
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      nextSpectatorNumber: 1,
      graceTimeout: null,
      chatLimits: new Map(),
      emojiLimits: new Map(),
    };
    this.rooms.set(id, room);
    this.hostRooms.set(hostWs, id);
    return id;
  }

  /** Get a room by ID */
  getRoom(roomId: string): GameRoom | null {
    return this.rooms.get(roomId) || null;
  }

  /** Get room ID for a host WebSocket */
  getRoomIdForHost(hostWs: WebSocket): string | undefined {
    return this.hostRooms.get(hostWs);
  }

  /** Add a spectator to a room. Returns room state for sync, or null if failed. */
  joinRoom(
    roomId: string,
    ws: WebSocket,
    info: { clientId: string; displayName?: string },
  ): RoomGameState | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (room.spectators.size >= MAX_SPECTATORS) return null;

    // Auto-number display name for anonymous spectators
    let displayName = info.displayName || "";
    if (!displayName || displayName.toLowerCase() === "spectator") {
      displayName = `Spectator ${room.nextSpectatorNumber}`;
      room.nextSpectatorNumber++;
    }

    room.spectators.set(ws, {
      clientId: info.clientId,
      joinedAt: Date.now(),
      displayName,
    });
    room.lastActivityAt = Date.now();

    // Notify host
    sendJSON(room.hostWs!, {
      type: "SPECTATOR_JOINED",
      roomId,
      count: room.spectators.size,
      displayName,
    });

    // Notify all spectators of count update
    this.broadcastToSpectators(room, {
      type: "ROOM_SPECTATOR_COUNT",
      count: room.spectators.size,
    });

    return room.state;
  }

  /** Remove a spectator from a room */
  leaveRoom(roomId: string, ws: WebSocket): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const hadSpectator = room.spectators.delete(ws);
    if (!hadSpectator) return;

    room.lastActivityAt = Date.now();

    // Notify host
    if (room.hostWs) {
      sendJSON(room.hostWs, {
        type: "SPECTATOR_LEFT",
        roomId,
        count: room.spectators.size,
      });
    }

    // Notify spectators
    this.broadcastToSpectators(room, {
      type: "ROOM_SPECTATOR_COUNT",
      count: room.spectators.size,
    });
  }

  /** Destroy a room and notify all spectators */
  destroyRoom(roomId: string, reason = "Room closed"): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    if (room.graceTimeout) clearTimeout(room.graceTimeout);

    // Notify spectators before closing
    this.broadcastToSpectators(room, {
      type: "ROOM_CLOSED",
      reason,
    });

    // Clean up reverse lookup
    if (room.hostWs) {
      this.hostRooms.delete(room.hostWs);
    }

    this.rooms.delete(roomId);
  }

  /** Broadcast a move to all spectators in a room */
  broadcastMove(roomId: string, move: BroadcastMove): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    room.state.moves.push(move);
    room.state.currentFen = move.fen;
    room.lastActivityAt = Date.now();

    this.broadcastToSpectators(room, {
      type: "ROOM_MOVE",
      move,
    });
  }

  /** Broadcast an emoji reaction to all spectators in a room (rate limited: 1/sec per client) */
  broadcastEmoji(roomId: string, emoji: string, sender: string, clientId?: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;

    // Rate limit per client (SC #1)
    if (clientId) {
      const now = Date.now();
      const lastEmoji = room.emojiLimits.get(clientId) || 0;
      if (now - lastEmoji < EMOJI_RATE_MS) {
        return false;
      }
      room.emojiLimits.set(clientId, now);
    }

    room.lastActivityAt = Date.now();
    this.broadcastToSpectators(room, {
      type: "EMOJI_REACTION",
      emoji,
      sender,
    });
    return true;
  }

  /** Update game state and broadcast to spectators */
  updateGameState(roomId: string, state: Partial<RoomGameState>): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    Object.assign(room.state, state);
    room.lastActivityAt = Date.now();

    this.broadcastToSpectators(room, {
      type: "ROOM_GAME_UPDATE",
      state,
    });

    // If game over, broadcast prediction results
    if (state.status === "game_over" && state.result) {
      this.broadcastPredictionResults(room, state.result.winner);
    }
  }

  /** Add a chat message. Returns { sent: true, message } or { sent: false, reason }. */
  addChat(
    roomId: string,
    ws: WebSocket,
    text: string,
  ): { sent: true; message: ChatMessage } | { sent: false; reason: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { sent: false, reason: "Room not found" };

    const spectator = room.spectators.get(ws);
    if (!spectator) return { sent: false, reason: "Not in room" };

    // Rate limit
    const now = Date.now();
    const lastChat = room.chatLimits.get(spectator.clientId) || 0;
    if (now - lastChat < CHAT_RATE_MS) {
      return { sent: false, reason: "Too fast. Wait a moment." };
    }

    room.chatLimits.set(spectator.clientId, now);

    const message: ChatMessage = {
      id: generateChatId(),
      clientId: spectator.clientId,
      displayName: spectator.displayName,
      text,
      timestamp: now,
    };

    // Ring buffer: drop oldest if at max
    if (room.chat.length >= MAX_CHAT_MESSAGES) {
      room.chat.shift();
    }
    room.chat.push(message);
    room.lastActivityAt = now;

    // Broadcast to all spectators
    this.broadcastToSpectators(room, {
      type: "ROOM_CHAT",
      message,
    });

    return { sent: true, message };
  }

  /** Set or change a prediction */
  setPrediction(
    roomId: string,
    clientId: string,
    prediction: "red" | "black" | "draw",
  ): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;

    // Can't predict after game over
    if (room.state.status === "game_over") return false;

    room.predictions.set(clientId, prediction);
    room.lastActivityAt = Date.now();

    // Broadcast updated distribution
    this.broadcastToSpectators(room, {
      type: "ROOM_PREDICTION_UPDATE",
      predictions: this.getPredictionDistribution(roomId),
    });

    return true;
  }

  /** Get prediction distribution counts */
  getPredictionDistribution(roomId: string): Record<string, number> {
    const room = this.rooms.get(roomId);
    if (!room) return { red: 0, black: 0, draw: 0 };

    const dist: Record<string, number> = { red: 0, black: 0, draw: 0 };
    for (const prediction of room.predictions.values()) {
      dist[prediction]++;
    }
    return dist;
  }

  /** Get a full snapshot for syncing new spectators */
  getRoomSnapshot(roomId: string): RoomSnapshot | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    return {
      room: room.state,
      chat: room.chat,
      predictions: this.getPredictionDistribution(roomId),
      spectatorCount: room.spectators.size,
    };
  }

  /** Handle host WebSocket disconnection — enter grace period */
  handleHostDisconnect(ws: WebSocket): void {
    const roomId = this.hostRooms.get(ws);
    if (!roomId) return;

    const room = this.rooms.get(roomId);
    if (!room) return;

    room.hostWs = null;
    this.hostRooms.delete(ws);
    room.lastActivityAt = Date.now();

    // Notify spectators of host disconnect
    this.broadcastToSpectators(room, {
      type: "ROOM_GAME_UPDATE",
      state: { hostDisconnected: true },
    });

    // Start grace period (2 min for host disconnect)
    room.graceTimeout = setTimeout(() => {
      this.destroyRoom(roomId, "Host disconnected");
    }, GRACE_PERIOD_EMPTY_MS);
  }

  /** Clean up stale rooms */
  cleanup(): void {
    const now = Date.now();
    for (const [id, room] of this.rooms) {
      // Game over: destroy after 5 min
      if (
        room.state.status === "game_over" &&
        now - room.lastActivityAt > GRACE_PERIOD_GAME_OVER_MS
      ) {
        this.destroyRoom(id, "Game ended");
        continue;
      }
      // No host + no spectators: destroy after 2 min
      if (
        !room.hostWs &&
        room.spectators.size === 0 &&
        now - room.lastActivityAt > GRACE_PERIOD_EMPTY_MS
      ) {
        this.destroyRoom(id, "Room empty");
      }
    }
  }

  // === Private helpers ===

  private broadcastToSpectators(
    room: GameRoom,
    data: Record<string, unknown>,
  ): void {
    const json = JSON.stringify(data);
    for (const [ws] of room.spectators) {
      try {
        if (ws.readyState === 1) {
          ws.send(json);
        }
      } catch {
        // Ignore send errors
      }
    }
  }

  private broadcastPredictionResults(
    room: GameRoom,
    winner: "red" | "black" | "draw",
  ): void {
    const distribution = this.getPredictionDistribution(room.id);

    // Send personalized result to each spectator
    for (const [ws, info] of room.spectators) {
      const prediction = room.predictions.get(info.clientId);
      const correct = prediction === winner;

      sendJSON(ws, {
        type: "ROOM_PREDICTION_RESULT",
        winner,
        distribution,
        yourPrediction: prediction || null,
        correct: prediction ? correct : null,
      });
    }
  }
}

/** Singleton room manager instance */
export const roomManager = new RoomManager();
