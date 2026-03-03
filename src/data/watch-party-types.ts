/**
 * Watch Party types — Phase 14.
 *
 * Defines the contract for real-time spectator rooms:
 * - Room lifecycle (create, join, leave, close)
 * - Chat messages with moderation
 * - Binary prediction (Red/Black/Draw)
 * - Emoji reactions
 * - Spectator sync (full game state on join)
 */

import type { ArchetypeId } from "../archetypes";
import type { Side } from "../types";

// === Room ===

export interface RoomInfo {
  roomCode: string;
  hostName: string;
  spectatorCount: number;
  status: "waiting" | "playing" | "game_over";
  createdAt: number;
}

export interface RoomGameState {
  fen: string;
  moveCount: number;
  moveHistory: RoomMove[];
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  redName: string;
  blackName: string;
  difficulty?: string;
  evaluation: number;
  lastMove: string | null;
  isCheck: boolean;
  status: "waiting" | "playing" | "game_over";
  gameResult?: {
    winner: Side | "draw";
    reason: string;
  };
  /** Opening detected so far — sent for late-join spectator sync (SC#30, Phase 16) */
  openingName?: string;
  /** Chinese opening name for badge display */
  openingNameCN?: string;
  /** Opening classification for badge styling */
  openingClassification?: string;
}

export interface RoomMove {
  move: string;
  player: Side;
  evaluation: number;
  commentary?: string;
}

// === Chat ===

export type ChatMessageType = "chat" | "system" | "prediction";

export interface ChatMessage {
  id: string;
  type: ChatMessageType;
  sender: string;
  text: string;
  timestamp: number;
}

// === Prediction ===

export type PredictionChoice = "red" | "black" | "draw";

export interface PredictionState {
  /** User's prediction (null = not yet predicted) */
  choice: PredictionChoice | null;
  /** Whether predictions are locked (game ended) */
  locked: boolean;
  /** Distribution of all predictions */
  distribution: {
    red: number;
    black: number;
    draw: number;
    total: number;
  };
  /** Result after game ends */
  result?: {
    winner: Side | "draw";
    correct: boolean;
  };
}

// === Emoji Reactions ===

export type EmojiReaction = "🔥" | "👏" | "😲" | "😂" | "💀";

export const EMOJI_REACTIONS: EmojiReaction[] = ["🔥", "👏", "😲", "😂", "💀"];

export interface FloatingEmoji {
  id: string;
  emoji: EmojiReaction;
  x: number; // 0-100 percentage
  createdAt: number;
}

// === Connection ===

export type ConnectionState = "connecting" | "connected" | "reconnecting" | "disconnected";

// === Hook state ===

export interface WatchPartyState {
  room: RoomInfo | null;
  gameState: RoomGameState | null;
  chat: ChatMessage[];
  prediction: PredictionState;
  emojis: FloatingEmoji[];
  connectionState: ConnectionState;
  error: string | null;
}

// === Constants ===

export const CHAT_MAX_LENGTH = 200;
export const CHAT_RATE_LIMIT_MS = 2000;
export const EMOJI_FADE_DURATION = 2000;
export const CONTEXT_BANNER_DURATION = 5000;
export const SPECTATOR_SOUND_GAIN = 0.3;
