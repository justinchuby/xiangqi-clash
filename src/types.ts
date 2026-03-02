/**
 * Shared types for Xiangqi Clash.
 *
 * All TypeScript interfaces used across frontend, backend, and engine.
 * This file is the single source of truth for the project's type system.
 */

// === Mode ===

export type AppMode = "full" | "engine-only";

// === Player Config ===

export interface PlayerConfig {
  name: string;
  motto: string; // max 80 chars
  side: Side;
}

// === Pikafish Engine ===

export interface PikafishCandidate {
  move: string; // UCCI notation, e.g. "h2e2"
  eval: number; // centipawns (positive = Red advantage)
  pv: string[]; // principal variation
  depth: number;
}

export type PikafishStatus =
  | "idle"
  | "loading"
  | "ready"
  | "analyzing"
  | "error";

export interface PikafishProgress {
  phase: "wasm" | "nnue" | "init";
  percent: number; // 0-100
}

// === Pikafish Worker Messages ===

export interface PikafishInitRequest {
  type: "INIT";
}

export interface PikafishAnalyzeRequest {
  type: "ANALYZE";
  fen: string;
  movetime: number; // milliseconds (default 500)
  multipv: number; // number of candidate moves (default 3)
}

export type PikafishWorkerRequest = PikafishInitRequest | PikafishAnalyzeRequest;

export interface PikafishInitProgress {
  type: "INIT_PROGRESS";
  phase: "wasm" | "nnue" | "init";
  percent: number;
}

export interface PikafishInitComplete {
  type: "INIT_COMPLETE";
}

export interface PikafishInitError {
  type: "INIT_ERROR";
  error: string;
}

export interface PikafishAnalyzeResult {
  type: "ANALYZE_RESULT";
  candidates: PikafishCandidate[];
  bestMove: string;
  thinkingTime: number;
}

export interface PikafishAnalyzeError {
  type: "ANALYZE_ERROR";
  error: string;
}

export type PikafishWorkerResponse =
  | PikafishInitProgress
  | PikafishInitComplete
  | PikafishInitError
  | PikafishAnalyzeResult
  | PikafishAnalyzeError;

// === WebSocket Messages (Client → Server) ===

export interface WSHello {
  type: "HELLO";
}

export interface WSRequestPick {
  type: "REQUEST_PICK";
  player: Side;
  fen: string;
  candidates: PikafishCandidate[];
  moveNumber: number;
  gameHistory: string[];
}

export interface WSGenerateRival {
  type: "GENERATE_RIVAL";
  userMotto: string;
  userSide: Side;
}

export type WSClientMessage = WSHello | WSRequestPick | WSGenerateRival;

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

export interface WSPickResult {
  type: "PICK_RESULT";
  player: Side;
  choice: number; // 1-3 (index into candidates)
  move: string; // UCCI notation
  eval: number; // centipawns
  commentary: string; // post-move comment in character
  thinkingTime: number;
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

export type WSServerMessage =
  | WSHelloAck
  | WSPreMoveCommentary
  | WSPickResult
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
}

// === Mood System ===

export type Mood =
  | "confident"
  | "focused"
  | "nervous"
  | "desperate"
  | "dominant"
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
    | "fifty_moves"
    | "timeout"
    | "resignation";
}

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
  thinking: { player: Side; phase: "engine" | "deliberation" } | null;
  deliberation: string; // current streamed reasoning text
  players: { red: PlayerConfig; black: PlayerConfig };
  gameDuration: number | null;
}

export type SpeedSetting = "slow" | "medium" | "fast";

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
