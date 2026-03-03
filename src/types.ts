/**
 * Shared types for Xiangqi Clash.
 *
 * All TypeScript interfaces used across frontend, backend, and engine.
 * This file is the single source of truth for the project's type system.
 */

// === Mode ===

export type AppMode = "full" | "engine-only";

/** Game play mode */
export type GameMode = "watch" | "play";

// Difficulty types — canonical source is src/difficulty.ts
export type { DifficultyLevel as Difficulty } from "./difficulty";
export { DIFFICULTY_KEYS as DIFFICULTY_LEVELS, DIFFICULTY_META } from "./difficulty";

// === Player Config ===

export interface PlayerConfig {
  name: string;
  motto: string; // max 80 chars
  side: Side;
  archetypeId?: import("./archetypes").ArchetypeId;
  /** True when this player is a human (not AI) */
  isHuman?: boolean;
}

// === LLM Response Schemas ===

/** Structured output schema for LLM move selection */
export interface LLMMoveResponse {
  move: string; // UCCI notation, e.g. "h2e2"
  reasoning: string; // deliberation text (shown to spectators)
  confidence: number; // 0.0-1.0
  commentary: string; // post-move comment in character
}

/** Structured output schema for LLM commentary generation */
export interface LLMCommentaryResponse {
  commentary: string; // post-move comment in character
  confidence: number; // 0.0-1.0
}

/** Structured output schema for rival motto generation */
export interface LLMRivalMottoResponse {
  motto: string; // max 80 chars, philosophical opposite
  name: string; // rival AI name
}

// === WebSocket Messages (Client → Server) ===

export interface WSHello {
  type: "HELLO";
}

export interface WSRequestMove {
  type: "REQUEST_MOVE";
  player: Side;
  fen: string;
  legalMoves: string[]; // UCCI notation, e.g. ["h2e2", "b0c2"]
  moveNumber: number;
  gameHistory: string[];
  /** True for the very first move of the game (Opening Statement prompt) */
  isFirstMove?: boolean;
  /** High-value piece captured by opponent last turn (Grudge Memory prompt) */
  lastCapturedPiece?: string;
  /** Side that captured (opponent's side) */
  lastCapturedBy?: Side;
  /** Opponent's last move quality (for dialogue between archetypes) */
  opponentMoveQuality?: string;
  /** Opponent's last move eval delta in centipawns */
  opponentEvalDelta?: number;
}

export interface WSRequestCommentary {
  type: "REQUEST_COMMENTARY";
  player: Side;
  fen: string;
  move: string; // UCCI notation of the move just made
  moveNumber: number;
  isCapture: boolean;
  isCheck: boolean;
  capturedPiece?: PieceType;
}

export interface WSGenerateRival {
  type: "GENERATE_RIVAL";
  userMotto: string;
  userSide: Side;
}

export interface WSSetMottos {
  type: "SET_MOTTOS";
  red: string;
  black: string;
  redArchetype?: string;
  blackArchetype?: string;
}

export type WSClientMessage = WSHello | WSRequestMove | WSRequestCommentary | WSGenerateRival | WSSetMottos;

// === WebSocket Messages (Server → Client) ===

export interface WSHelloAck {
  type: "HELLO_ACK";
  acpAvailable: boolean;
}

export interface WSPreMoveCommentary {
  type: "PRE_MOVE_COMMENTARY";
  player: Side;
  reasoning: string; // streamed deliberation text
  confidence: number; // 0.0-1.0
}

export interface WSMoveResult {
  type: "MOVE_RESULT";
  player: Side;
  move: string; // UCCI notation
  evaluation: number; // material eval (centipawns)
  commentary: string; // post-move comment in character
  confidence: number; // 0.0-1.0
  thinkingTime: number;
  wasRetry: boolean; // true if the move required retries
  wasFallback: boolean; // always false — random fallback has been removed
}

export interface WSRivalMottoToken {
  type: "RIVAL_MOTTO_TOKEN";
  token: string;
  done: false;
}

export interface WSRivalMottoComplete {
  type: "RIVAL_MOTTO_COMPLETE";
  rivalMotto: string;
  rivalName: string;
  done: true;
}

export interface WSStatus {
  type: "STATUS";
  message: string;
  acpAvailable: boolean;
}

export interface WSError {
  type: "ERROR";
  message: string;
}

export interface WSCommentaryResult {
  type: "COMMENTARY_RESULT";
  player: Side;
  commentary: string;
  confidence: number;
}

export type WSServerMessage =
  | WSHelloAck
  | WSPreMoveCommentary
  | WSMoveResult
  | WSCommentaryResult
  | WSRivalMottoToken
  | WSRivalMottoComplete
  | WSStatus
  | WSError;

// === Xiangqi Types ===

export type PieceType = "k" | "a" | "b" | "n" | "r" | "c" | "p";
export type Side = "red" | "black";

export interface Piece {
  type: PieceType;
  color: Side;
}

/** Board position: file (0-8 = a-i), rank (0-9 = rank 1-10) */
export interface Position {
  file: number;
  rank: number;
}

// === Move Record ===

export interface MoveRecord {
  moveNumber: number;
  ucci: string; // "h2e2"
  fen: string; // position after move
  evaluation: number; // heuristic eval (centipawns)
  player: Side;
  isCapture: boolean;
  isCheck: boolean;
  capturedPiece?: PieceType;
  commentary: string | null;
  reasoning: string | null; // LLM deliberation text
  thinkingTime: number;
  confidence: number | null; // LLM confidence (0-1), null in engine-only mode
  /** Move quality classification from heuristic eval delta */
  quality?: import("./engine/heuristic-eval").MoveQuality;
  /** Eval delta from mover's perspective (positive = improvement) */
  evalDelta?: number;
}

// === Mood System ===

export type Mood =
  | "confident"
  | "focused"
  | "neutral"
  | "nervous"
  | "desperate"
  | "overconfident";

export interface MoodInfo {
  mood: Mood;
  emoji: string;
  label: string;
  cssColor: string;
  barPercent: number;
}

// === Game State ===

export type GameStatus =
  | "landing"
  | "configuring"
  | "ready"
  | "playing"
  | "paused"
  | "game_over";

export interface GameResult {
  winner: Side | "draw";
  reason:
    | "checkmate"
    | "stalemate"
    | "repetition"
    | "insufficient_material"
    | "timeout"
    | "resignation";
}

/** Phases of the three-phase turn sequence */
export type ThinkingPhase =
  | "deliberation"   // Phase 1: text streams in
  | "decision_glow"  // Phase 2a: mood-colored glow (300ms)
  | "sacred_beat"    // Phase 2b: 200ms of silence — NO animation
  | "revealing";     // Phase 3: piece moves + reaction commentary

export interface XiangqiGameState {
  mode: AppMode;
  fen: string;
  status: GameStatus;
  currentTurn: Side;
  moveHistory: MoveRecord[];
  evaluation: number;
  evalHistory: number[];
  capturedPieces: { red: string[]; black: string[] };
  lastMove: { from: string; to: string } | null;
  moveCount: number;
  isCheck: boolean;
  momentumAlert: {
    type: "brilliant" | "great" | "blunder" | "mistake";
    player: Side;
  } | null;
  mood: { red: Mood; black: Mood };
  speed: SpeedSetting;
  isPaused: boolean;
  thinking: { player: Side; phase: ThinkingPhase } | null;
  deliberation: string; // current streamed reasoning text
  players: { red: PlayerConfig; black: PlayerConfig };
  gameDuration: number | null;
}

export type SpeedSetting = "slow" | "medium" | "fast";

/** Board square coordinates (file 0-8, rank 0-9) */
export interface BoardSquare {
  file: number;
  rank: number;
}

// === Piece Character Mappings ===

/** Chinese characters for Red pieces */
export const RED_CHARS: Record<PieceType, string> = {
  k: "帥",
  a: "仕",
  b: "相",
  n: "馬",
  r: "車",
  c: "炮",
  p: "兵",
};

/** Chinese characters for Black pieces */
export const BLACK_CHARS: Record<PieceType, string> = {
  k: "將",
  a: "士",
  b: "象",
  n: "馬",
  r: "車",
  c: "砲",
  p: "卒",
};

/** FEN letter to piece type mapping */
export const FEN_TO_PIECE: Record<string, Piece> = {
  K: { type: "k", color: "red" },
  A: { type: "a", color: "red" },
  B: { type: "b", color: "red" },
  N: { type: "n", color: "red" },
  R: { type: "r", color: "red" },
  C: { type: "c", color: "red" },
  P: { type: "p", color: "red" },
  k: { type: "k", color: "black" },
  a: { type: "a", color: "black" },
  b: { type: "b", color: "black" },
  n: { type: "n", color: "black" },
  r: { type: "r", color: "black" },
  c: { type: "c", color: "black" },
  p: { type: "p", color: "black" },
};

/** Starting position FEN */
export const STARTING_FEN =
  "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
