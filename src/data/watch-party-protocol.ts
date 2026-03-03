/**
 * Watch Party WebSocket Protocol — canonical message types and wire shapes.
 *
 * Single source of truth for all Watch Party WS communication.
 * Server (server/spectator-ws.ts, server/room-manager.ts) is authoritative.
 * Client (src/hooks/useWatchParty.ts) MUST use these type names.
 *
 * When adding new message types, update BOTH this file and the server handler.
 */

// === Client → Server Message Types ===

export const WP_CLIENT = {
  JOIN_ROOM: "JOIN_ROOM",
  CHAT_MESSAGE: "CHAT_MESSAGE",
  SET_PREDICTION: "SET_PREDICTION",
  EMOJI_REACTION: "EMOJI_REACTION",
} as const;

// === Server → Client Message Types ===

export const WP_SERVER = {
  /** Full state sync sent after JOIN_ROOM */
  ROOM_STATE: "ROOM_STATE",
  /** Single move broadcast */
  ROOM_MOVE: "ROOM_MOVE",
  /** Game state change (status, result, host disconnect) */
  ROOM_GAME_UPDATE: "ROOM_GAME_UPDATE",
  /** Chat message broadcast to all spectators */
  ROOM_CHAT: "ROOM_CHAT",
  /** Spectator count changed */
  ROOM_SPECTATOR_COUNT: "ROOM_SPECTATOR_COUNT",
  /** Prediction distribution updated */
  ROOM_PREDICTION_UPDATE: "ROOM_PREDICTION_UPDATE",
  /** Personalized prediction result at game end */
  ROOM_PREDICTION_RESULT: "ROOM_PREDICTION_RESULT",
  /** Room destroyed */
  ROOM_CLOSED: "ROOM_CLOSED",
  /** Error response */
  ROOM_ERROR: "ROOM_ERROR",
  /** Chat blocked by moderation (sent to sender only) */
  CHAT_BLOCKED: "CHAT_BLOCKED",
  /** Emoji reaction broadcast to all spectators */
  EMOJI_REACTION: "EMOJI_REACTION",
} as const;

// === Wire Shapes (as defined by server) ===

/** Server's BroadcastMove — single move in a game */
export interface WireBroadcastMove {
  ucci: string;
  fen: string;
  side: "red" | "black";
  evaluation?: number;
  quality?: string;
  commentary?: string;
  moveNumber: number;
  timestamp: number;
}

/** Server's RoomGameState — full game state in a room */
export interface WireRoomGameState {
  players: {
    red: { archetype: string; motto: string; displayName: string };
    black: { archetype: string; motto: string; displayName: string };
  };
  moves: WireBroadcastMove[];
  currentFen: string;
  status: "waiting" | "playing" | "game_over";
  result?: { winner: "red" | "black" | "draw"; reason: string };
  difficulty: string;
  timeControl: string;
  startedAt: number;
  /** Detected opening (set by host client, relayed to spectators) */
  opening?: { name: string; nameCN: string; classification: string };
}

/** Server's ChatMessage — chat as stored/broadcast by server */
export interface WireChatMessage {
  id: string;
  clientId: string;
  displayName: string;
  text: string;
  timestamp: number;
}

/** ROOM_STATE payload — full sync sent after JOIN_ROOM */
export interface WireRoomStatePayload {
  type: "ROOM_STATE";
  room: WireRoomGameState;
  chat: WireChatMessage[];
  predictions: Record<string, number>;
  spectatorCount: number;
}

/** ROOM_MOVE payload — single move broadcast */
export interface WireRoomMovePayload {
  type: "ROOM_MOVE";
  move: WireBroadcastMove;
}

/** ROOM_PREDICTION_RESULT payload — personalized result at game end */
export interface WirePredictionResultPayload {
  type: "ROOM_PREDICTION_RESULT";
  winner: "red" | "black" | "draw";
  distribution: Record<string, number>;
  yourPrediction: string | null;
  correct: boolean | null;
}
