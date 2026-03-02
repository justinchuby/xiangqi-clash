/**
 * Server-side types for Xiangqi Clash backend.
 *
 * Types used by the Fastify server, ACP bridge, and WebSocket handler.
 * Frontend types are in src/types.ts — these are backend-only.
 */

/** ACP session state for a single player */
export interface ACPSession {
  side: "red" | "black";
  motto: string;
  archetypeId?: string;
  conversationHistory: ACPMessage[];
}

/** A message in the ACP conversation */
export interface ACPMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Parsed LLM move response after validation */
export interface ValidatedMoveResult {
  move: string;
  reasoning: string;
  confidence: number;
  commentary: string;
  wasRetry: boolean;
  wasFallback: boolean;
  retryCount: number;
}

/** ACP bridge configuration */
export interface ACPBridgeConfig {
  timeoutMs: number;
  maxRetries: number;
}

/** ACP bridge state */
export interface ACPBridgeState {
  available: boolean;
  process: import("child_process").ChildProcess | null;
}

/** Move request passed to the ACP bridge */
export interface MoveRequest {
  player: "red" | "black";
  fen: string;
  legalMoves: string[];
  moveNumber: number;
  gameHistory: string[];
  motto: string;
  archetypeId?: string;
  /** True for the first move of the game — triggers Opening Statement prompt */
  isFirstMove?: boolean;
  /** Name of a high-value piece the opponent captured last turn */
  lastCapturedPiece?: string;
  /** Side that captured (the opponent's side) */
  lastCapturedBy?: "red" | "black";
  /** Opponent's last move quality classification (heuristic assessment) */
  opponentMoveQuality?: string;
  /** Opponent's last move eval delta in centipawns */
  opponentEvalDelta?: number;
  /** Game config for human-awareness (passed through to prompt builder) */
  gameConfig?: GameConfig;
}

/** Commentary request passed to the ACP bridge */
export interface CommentaryRequest {
  player: "red" | "black";
  fen: string;
  move: string;
  moveNumber: number;
  isCapture: boolean;
  isCheck: boolean;
  capturedPiece?: string;
  motto: string;
  archetypeId?: string;
  /** Move quality classification (heuristic assessment) */
  moveQuality?: string;
  /** Eval delta from mover's perspective in centipawns */
  evalDelta?: number;
  /** Game config for human-awareness (passed through to prompt builder) */
  gameConfig?: GameConfig;
}

/** Rival motto request passed to the ACP bridge */
export interface RivalMottoRequest {
  userMotto: string;
  userSide: "red" | "black";
}

/** Fallback commentary context */
export interface FallbackContext {
  moveType: "capture" | "check" | "advance" | "retreat" | "quiet" | "cannon_capture";
  player: "red" | "black";
  motto?: string;
  archetypeId?: string;
  capturedPiece?: string;
  /** Move quality classification — triggers quality-aware voice lines when notable */
  moveQuality?: string;
  /** Whether this is a human player's move (for AI reaction commentary) */
  isHumanMove?: boolean;
}

/** Game configuration per connection — set once before game starts */
export interface GameConfig {
  /** 'ai_vs_ai' (spectator) or 'human_vs_ai' (play mode) */
  gameMode: "ai_vs_ai" | "human_vs_ai";
  /** Which side the human plays (only set in human_vs_ai mode) */
  humanSide?: "red" | "black";
  /** Human's chosen archetype (for visual identity + AI narrative) */
  humanArchetypeId?: string;
  /** Difficulty level — locked at game start (SC #32) */
  difficulty?: import("./difficulty.js").DifficultyLevel;
}

/** Human move message from client */
export interface HumanMoveMessage {
  from: string; // UCCI square e.g. "a0"
  to: string;   // UCCI square e.g. "a1"
  player: "red" | "black";
  fen: string;
  moveNumber: number;
  gameHistory: string[];
  isCapture: boolean;
  isCheck: boolean;
  capturedPiece?: string;
}
