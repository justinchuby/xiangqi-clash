/**
 * WebSocket handler for Xiangqi Clash.
 *
 * Handles all WebSocket message types:
 * - HELLO: mode detection handshake
 * - REQUEST_MOVE: LLM move selection with deliberation streaming
 * - REQUEST_COMMENTARY: post-move commentary from LLM
 * - GENERATE_RIVAL: rival motto generation with token streaming
 * - CREATE_ROOM: Watch Party room creation (Phase 14)
 * - MOVE_BROADCAST: Fan-out move to spectators (Phase 14)
 * - GAME_STATE_UPDATE: Update room game state (Phase 14)
 * - CLOSE_ROOM: Destroy Watch Party room (Phase 14)
 *
 * Stateless — all game state lives in the React client.
 */

import type { WebSocket } from "ws";
import {
  isACPAvailable,
  requestMove,
  requestCommentary,
  generateRivalMotto,
} from "./acp-bridge.js";
import { getFallbackCommentary, classifyMoveType } from "./fallback-commentary.js";
import { analyzePosition, crossValidateLegalMoves } from "./move-validator.js";
import { isValidArchetypeId, type ArchetypeId } from "./archetype-roster.js";
import { isValidDifficulty } from "./difficulty.js";
import type { MoveRequest, CommentaryRequest, GameConfig } from "./types.js";
import { VALID_QUALITIES } from "./constants.js";
import { roomManager, type BroadcastMove, type RoomGameState } from "./room-manager.js";

/** Player mottos keyed by connection — set during HELLO or config */
const connectionMottos = new WeakMap<WebSocket, { red: string; black: string }>();

/** Player archetypes keyed by connection */
const connectionArchetypes = new WeakMap<WebSocket, { red?: ArchetypeId; black?: ArchetypeId }>();

/** Guard against concurrent move requests per connection */
const connectionProcessing = new WeakSet<WebSocket>();

/** Game configuration per connection — mode, human side, human archetype */
const connectionGameConfig = new WeakMap<WebSocket, GameConfig>();

// === Input Validation ===

/** Max FEN string length — standard Xiangqi FEN is ~80 chars */
const MAX_FEN_LENGTH = 200;
/** Max legal moves — Xiangqi has at most ~120 legal positions */
const MAX_LEGAL_MOVES = 120;
/** Max game history length — generous limit for very long games */
const MAX_GAME_HISTORY = 300;
/** UCCI move pattern: two board positions like a0a1, h2e2 */
const UCCI_MOVE_PATTERN = /^[a-i]\d[a-i]\d$/;

function validatePlayer(value: unknown): value is "red" | "black" {
  return value === "red" || value === "black";
}

function validateStringArray(value: unknown, maxLen: number): value is string[] {
  return Array.isArray(value) && value.length <= maxLen && value.every((v) => typeof v === "string");
}

function validateLegalMoves(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_LEGAL_MOVES &&
    value.every((v) => typeof v === "string" && UCCI_MOVE_PATTERN.test(v))
  );
}

/**
 * Handle an incoming WebSocket message.
 */
export async function handleWSMessage(
  socket: WebSocket,
  rawMessage: string,
): Promise<void> {
  let message: Record<string, unknown>;
  try {
    message = JSON.parse(rawMessage);
  } catch {
    sendJSON(socket, { type: "ERROR", message: "Invalid JSON" });
    return;
  }

  const type = message.type as string;

  switch (type) {
    case "HELLO":
      handleHello(socket, message);
      break;

    case "SET_MOTTOS":
      handleSetMottos(socket, message);
      break;

    case "SET_GAME_CONFIG":
      handleSetGameConfig(socket, message);
      break;

    case "REQUEST_MOVE":
      await handleRequestMove(socket, message);
      break;

    case "REQUEST_COMMENTARY":
      await handleRequestCommentary(socket, message);
      break;

    case "HUMAN_MOVE":
      await handleHumanMove(socket, message);
      break;

    case "GENERATE_RIVAL":
      await handleGenerateRival(socket, message);
      break;

    // === Watch Party (Phase 14) ===

    case "CREATE_ROOM":
      handleCreateRoom(socket);
      break;

    case "MOVE_BROADCAST":
      handleMoveBroadcast(socket, message);
      break;

    case "GAME_STATE_UPDATE":
      handleGameStateUpdate(socket, message);
      break;

    case "CLOSE_ROOM":
      handleCloseRoom(socket, message);
      break;

    default:
      sendJSON(socket, { type: "ERROR", message: `Unknown message type: ${type}` });
  }
}

// === Message Handlers ===

function handleHello(socket: WebSocket, _message: Record<string, unknown>): void {
  sendJSON(socket, {
    type: "HELLO_ACK",
    acpAvailable: isACPAvailable(),
  });
}

/** Maximum motto length — matches client-side MOTTO_MAX_LENGTH */
const MOTTO_MAX_LENGTH = 80;

function handleSetMottos(socket: WebSocket, message: Record<string, unknown>): void {
  const red = String(message.red ?? "").slice(0, MOTTO_MAX_LENGTH);
  const black = String(message.black ?? "").slice(0, MOTTO_MAX_LENGTH);
  connectionMottos.set(socket, { red, black });

  // Store archetypes — always update to prevent stale values from previous game
  const redArchetype = isValidArchetypeId(message.redArchetype) ? message.redArchetype : undefined;
  const blackArchetype = isValidArchetypeId(message.blackArchetype) ? message.blackArchetype : undefined;
  connectionArchetypes.set(socket, { red: redArchetype, black: blackArchetype });

  sendJSON(socket, { type: "STATUS", message: "Mottos set", acpAvailable: isACPAvailable() });
}

function handleSetGameConfig(socket: WebSocket, message: Record<string, unknown>): void {
  const gameMode = message.gameMode === "human_vs_ai" ? "human_vs_ai" : "ai_vs_ai";
  const humanSide = validatePlayer(message.humanSide) ? message.humanSide : undefined;
  const humanArchetypeId = isValidArchetypeId(message.humanArchetypeId)
    ? (message.humanArchetypeId as string)
    : undefined;
  const difficulty = isValidDifficulty(message.difficulty) ? message.difficulty : undefined;

  // In human_vs_ai mode, humanSide is required
  if (gameMode === "human_vs_ai" && !humanSide) {
    sendJSON(socket, { type: "ERROR", message: "humanSide is required for human_vs_ai mode" });
    return;
  }

  const config: GameConfig = { gameMode, humanSide, humanArchetypeId, difficulty };
  connectionGameConfig.set(socket, config);

  sendJSON(socket, {
    type: "GAME_CONFIG_ACK",
    gameMode,
    humanSide,
    humanArchetypeId,
    difficulty: difficulty ?? "standard",
    boardOrientation: humanSide ?? "red",
  });
}

async function handleRequestMove(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  // Validate client-supplied fields (S1: prevent prompt injection via oversized inputs)
  if (!validatePlayer(message.player)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid player — must be 'red' or 'black'" });
    return;
  }
  const player = message.player;
  const fen = String(message.fen ?? "");
  if (fen.length > MAX_FEN_LENGTH) {
    sendJSON(socket, { type: "ERROR", message: `FEN too long (max ${MAX_FEN_LENGTH} chars)` });
    return;
  }
  if (!validateLegalMoves(message.legalMoves)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid legalMoves — must be array of UCCI moves" });
    return;
  }
  const legalMoves = message.legalMoves;
  if (legalMoves.length === 0) {
    sendJSON(socket, { type: "ERROR", message: "No legal moves provided" });
    return;
  }

  // Server-side position validation — don't trust client's legal moves blindly
  const position = analyzePosition(fen);
  if (!position.valid) {
    sendJSON(socket, { type: "ERROR", message: `Invalid position: ${position.error}` });
    return;
  }
  if (position.isGameOver) {
    sendJSON(socket, { type: "ERROR", message: "Game is already over in this position" });
    return;
  }

  // Cross-validate client legal moves against server computation
  const crossCheck = crossValidateLegalMoves(fen, legalMoves);
  if (!crossCheck.match) {
    console.warn(
      `Legal moves mismatch — client has ${crossCheck.extraMoves.length} extra, ` +
      `${crossCheck.missingMoves.length} missing. Using server-computed moves.`,
    );
  }
  // Always use server-computed legal moves for the LLM prompt
  const serverLegalMoves = crossCheck.serverMoves.length > 0 ? crossCheck.serverMoves : legalMoves;
  if (message.gameHistory !== undefined && !validateStringArray(message.gameHistory, MAX_GAME_HISTORY)) {
    sendJSON(socket, { type: "ERROR", message: `Invalid gameHistory (max ${MAX_GAME_HISTORY} entries)` });
    return;
  }
  const gameHistory = (message.gameHistory as string[]) ?? [];
  const moveNumber = Number(message.moveNumber ?? 1);

  // Concurrent move guard (M2: reject duplicate requests while one is in flight)
  if (connectionProcessing.has(socket)) {
    sendJSON(socket, { type: "ERROR", message: "Move request already in progress" });
    return;
  }
  connectionProcessing.add(socket);

  const mottos = connectionMottos.get(socket);
  const motto = mottos?.[player] ?? "Play with honor and strategy.";
  const archetypes = connectionArchetypes.get(socket);
  const archetypeId = archetypes?.[player];

  // Validate lastCapturedPiece — only allow known piece names (prevent injection)
  const VALID_PIECE_NAMES = new Set(["General", "Advisor", "Elephant", "Horse", "Chariot", "Cannon", "Soldier"]);
  const rawCapturedPiece = typeof message.lastCapturedPiece === "string" ? message.lastCapturedPiece : undefined;
  const lastCapturedPiece = rawCapturedPiece && VALID_PIECE_NAMES.has(rawCapturedPiece) ? rawCapturedPiece : undefined;
  const lastCapturedBy = validatePlayer(message.lastCapturedBy) ? message.lastCapturedBy : undefined;

  // Validate opponent move quality context (heuristic assessment, not engine analysis)
  const rawOpponentQuality = typeof message.opponentMoveQuality === "string" ? message.opponentMoveQuality : undefined;
  const opponentMoveQuality = rawOpponentQuality && VALID_QUALITIES.has(rawOpponentQuality) ? rawOpponentQuality : undefined;
  const opponentEvalDelta = typeof message.opponentEvalDelta === "number" && isFinite(message.opponentEvalDelta)
    ? Math.round(message.opponentEvalDelta) : undefined;

  const moveRequest: MoveRequest = {
    player,
    fen,
    legalMoves: serverLegalMoves,
    moveNumber,
    gameHistory,
    motto,
    archetypeId,
    isFirstMove: moveNumber === 1 || moveNumber === 2,
    lastCapturedPiece,
    lastCapturedBy,
    opponentMoveQuality,
    opponentEvalDelta,
    gameConfig: connectionGameConfig.get(socket),
  };

  const startTime = Date.now();

  try {
    const result = await requestMove(moveRequest, (reasoning) => {
      // Stream deliberation text to the client
      sendJSON(socket, {
        type: "PRE_MOVE_COMMENTARY",
        player,
        reasoning,
        confidence: 0.5, // Preliminary confidence during deliberation
      });
    });

    const thinkingTime = Date.now() - startTime;

    sendJSON(socket, {
      type: "MOVE_RESULT",
      player,
      move: result.move,
      evaluation: 0, // Material eval is computed client-side
      commentary: result.commentary,
      confidence: result.confidence,
      thinkingTime,
      wasRetry: result.wasRetry,
      wasFallback: result.wasFallback,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown error";
    console.error("Move request failed:", errMsg);
    sendJSON(socket, { type: "ERROR", message: `Move generation failed: ${errMsg}` });
  } finally {
    connectionProcessing.delete(socket);
  }
}

async function handleRequestCommentary(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  // CR-S1: Validate all client-supplied fields
  if (!validatePlayer(message.player)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid player — must be 'red' or 'black'" });
    return;
  }
  const player = message.player;
  const fen = String(message.fen ?? "");
  if (fen.length > MAX_FEN_LENGTH) {
    sendJSON(socket, { type: "ERROR", message: `FEN too long (max ${MAX_FEN_LENGTH} chars)` });
    return;
  }
  const move = String(message.move ?? "");
  if (move && !UCCI_MOVE_PATTERN.test(move)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid move format — must be UCCI (e.g. e2e4)" });
    return;
  }
  const moveNumber = Number(message.moveNumber ?? 1);
  const isCapture = Boolean(message.isCapture);
  const isCheck = Boolean(message.isCheck);
  const capturedPiece = message.capturedPiece as string | undefined;

  // Validate move quality context (heuristic assessment)
  const rawMoveQuality = typeof message.moveQuality === "string" ? message.moveQuality : undefined;
  const moveQuality = rawMoveQuality && VALID_QUALITIES.has(rawMoveQuality) ? rawMoveQuality : undefined;
  const evalDelta = typeof message.evalDelta === "number" && isFinite(message.evalDelta)
    ? Math.round(message.evalDelta) : undefined;

  const mottos = connectionMottos.get(socket);
  const motto = mottos?.[player] ?? "Play with honor and strategy.";
  const archetypes = connectionArchetypes.get(socket);
  const archetypeId = archetypes?.[player];
  const gameConfig = connectionGameConfig.get(socket);

  // Determine if this commentary request is about a human's move
  const isHumanMove = gameConfig?.gameMode === "human_vs_ai" &&
    gameConfig.humanSide === player;

  if (isACPAvailable()) {
    const commentaryReq: CommentaryRequest = {
      player,
      fen,
      move,
      moveNumber,
      isCapture,
      isCheck,
      capturedPiece,
      motto,
      archetypeId,
      moveQuality,
      evalDelta,
      gameConfig,
    };

    const result = await requestCommentary(commentaryReq);
    sendJSON(socket, {
      type: "COMMENTARY_RESULT",
      player,
      commentary: result.commentary,
      confidence: result.confidence,
    });
  } else {
    // Engine-only fallback: template commentary
    const moveType = classifyMoveType(isCapture, isCheck, false);
    const commentary = getFallbackCommentary({
      moveType,
      player,
      motto,
      archetypeId,
      capturedPiece,
      moveQuality,
      isHumanMove,
    });
    sendJSON(socket, {
      type: "COMMENTARY_RESULT",
      player,
      commentary,
      confidence: 0.5,
    });
  }
}

/**
 * Handle a human player's move.
 * Validates the move, broadcasts it to clients, and generates fallback commentary.
 * The client is responsible for triggering the AI's turn after receiving HUMAN_MOVE_RESULT.
 */
async function handleHumanMove(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  const gameConfig = connectionGameConfig.get(socket);
  if (!gameConfig || gameConfig.gameMode !== "human_vs_ai") {
    sendJSON(socket, { type: "ERROR", message: "HUMAN_MOVE requires human_vs_ai game mode — send SET_GAME_CONFIG first" });
    return;
  }

  if (!validatePlayer(message.player)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid player — must be 'red' or 'black'" });
    return;
  }
  const player = message.player;

  // Only the human side can send HUMAN_MOVE
  if (player !== gameConfig.humanSide) {
    sendJSON(socket, { type: "ERROR", message: `Only the human side (${gameConfig.humanSide}) can send HUMAN_MOVE` });
    return;
  }

  const from = String(message.from ?? "");
  const to = String(message.to ?? "");
  if (!UCCI_MOVE_PATTERN.test(from + to.slice(0, 2)) && !(from.length === 2 && to.length === 2)) {
    // Validate individual squares (letter a-i + digit 0-9)
    sendJSON(socket, { type: "ERROR", message: "Invalid from/to squares" });
    return;
  }
  const SQUARE_PATTERN = /^[a-i]\d$/;
  if (!SQUARE_PATTERN.test(from) || !SQUARE_PATTERN.test(to)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid square format — must be [a-i][0-9]" });
    return;
  }

  const ucci = from + to;

  const fen = String(message.fen ?? "");
  if (fen.length > MAX_FEN_LENGTH) {
    sendJSON(socket, { type: "ERROR", message: `FEN too long (max ${MAX_FEN_LENGTH} chars)` });
    return;
  }

  // Validate the move is legal using server-side position analysis
  const position = analyzePosition(fen);
  if (!position.valid) {
    sendJSON(socket, { type: "ERROR", message: `Invalid position: ${position.error}` });
    return;
  }
  if (position.isGameOver) {
    sendJSON(socket, { type: "ERROR", message: "Game is already over in this position" });
    return;
  }

  // Verify the move is in the server's legal move list
  const crossCheck = crossValidateLegalMoves(fen, [ucci]);
  const serverMoves = crossCheck.serverMoves;
  if (!serverMoves.includes(ucci)) {
    sendJSON(socket, { type: "ERROR", message: `Illegal move: ${ucci}` });
    return;
  }

  const moveNumber = Number(message.moveNumber ?? 1);
  const isCapture = Boolean(message.isCapture);
  const isCheck = Boolean(message.isCheck);

  const VALID_PIECE_NAMES = new Set(["General", "Advisor", "Elephant", "Horse", "Chariot", "Cannon", "Soldier"]);
  const rawCapturedPiece = typeof message.capturedPiece === "string" ? message.capturedPiece : undefined;
  const capturedPiece = rawCapturedPiece && VALID_PIECE_NAMES.has(rawCapturedPiece) ? rawCapturedPiece : undefined;

  // Generate fallback commentary for the human's move (AI reacting to human)
  const aiSide = gameConfig.humanSide === "red" ? "black" : "red";
  const aiMottos = connectionMottos.get(socket);
  const aiMotto = aiMottos?.[aiSide] ?? "Play with honor and strategy.";
  const aiArchetypes = connectionArchetypes.get(socket);
  const aiArchetypeId = aiArchetypes?.[aiSide];

  const moveType = classifyMoveType(isCapture, isCheck, false);

  // Validate move quality context
  const rawMoveQuality = typeof message.moveQuality === "string" ? message.moveQuality : undefined;
  const moveQuality = rawMoveQuality && VALID_QUALITIES.has(rawMoveQuality) ? rawMoveQuality : undefined;

  const commentary = getFallbackCommentary({
    moveType,
    player: aiSide, // AI is the one reacting
    motto: aiMotto,
    archetypeId: aiArchetypeId,
    capturedPiece,
    moveQuality,
    isHumanMove: true,
  });

  sendJSON(socket, {
    type: "HUMAN_MOVE_RESULT",
    player,
    move: ucci,
    moveNumber,
    isCapture,
    isCheck,
    capturedPiece,
    commentary,
    commentaryPlayer: aiSide,
  });
}

async function handleGenerateRival(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  const userMotto = String(message.userMotto ?? "").slice(0, MOTTO_MAX_LENGTH);
  // CR-S1: Validate userSide field
  if (message.userSide !== undefined && !validatePlayer(message.userSide)) {
    sendJSON(socket, { type: "ERROR", message: "Invalid userSide — must be 'red' or 'black'" });
    return;
  }
  const userSide = (message.userSide as "red" | "black") ?? "red";

  if (!userMotto) {
    sendJSON(socket, { type: "ERROR", message: "userMotto is required" });
    return;
  }

  const result = await generateRivalMotto(
    { userMotto, userSide },
    (token) => {
      // Stream motto tokens for typing animation
      sendJSON(socket, {
        type: "RIVAL_MOTTO_TOKEN",
        token,
        done: false,
      });
    },
  );

  sendJSON(socket, {
    type: "RIVAL_MOTTO_COMPLETE",
    rivalMotto: result.motto,
    rivalName: result.name,
    done: true,
  });
}

// === Watch Party Handlers (Phase 14) ===

function handleCreateRoom(socket: WebSocket): void {
  const roomId = roomManager.createRoom(socket);
  if (!roomId) {
    sendJSON(socket, {
      type: "ERROR",
      message: "Cannot create room. Max rooms reached or you already host one.",
    });
    return;
  }
  sendJSON(socket, {
    type: "ROOM_CREATED",
    roomId,
  });
}

function handleMoveBroadcast(
  socket: WebSocket,
  message: Record<string, unknown>,
): void {
  const roomId = message.roomId as string;
  if (!roomId) return;

  const room = roomManager.getRoom(roomId);
  if (!room || room.hostWs !== socket) return;

  const move = message.move as BroadcastMove;
  if (!move || typeof move.ucci !== "string") return;

  roomManager.broadcastMove(roomId, move);
}

function handleGameStateUpdate(
  socket: WebSocket,
  message: Record<string, unknown>,
): void {
  const roomId = message.roomId as string;
  if (!roomId) return;

  const room = roomManager.getRoom(roomId);
  if (!room || room.hostWs !== socket) return;

  const state = message.state as Partial<RoomGameState>;
  if (!state) return;

  roomManager.updateGameState(roomId, state);
}

function handleCloseRoom(
  socket: WebSocket,
  message: Record<string, unknown>,
): void {
  const roomId = message.roomId as string;
  if (!roomId) return;

  const room = roomManager.getRoom(roomId);
  if (!room || room.hostWs !== socket) return;

  roomManager.destroyRoom(roomId, "Host closed the room");
}

// === Utilities ===

function sendJSON(socket: WebSocket, data: Record<string, unknown>): void {
  try {
    socket.send(JSON.stringify(data));
  } catch {
    // Socket may have closed
  }
}
