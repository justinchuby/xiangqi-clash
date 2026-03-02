/**
 * WebSocket handler for Xiangqi Clash.
 *
 * Handles all WebSocket message types:
 * - HELLO: mode detection handshake
 * - REQUEST_MOVE: LLM move selection with deliberation streaming
 * - REQUEST_COMMENTARY: post-move commentary from LLM
 * - GENERATE_RIVAL: rival motto generation with token streaming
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
import type { MoveRequest, CommentaryRequest } from "./types.js";

/** Player mottos keyed by connection — set during HELLO or config */
const connectionMottos = new WeakMap<WebSocket, { red: string; black: string }>();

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

    case "REQUEST_MOVE":
      await handleRequestMove(socket, message);
      break;

    case "REQUEST_COMMENTARY":
      await handleRequestCommentary(socket, message);
      break;

    case "GENERATE_RIVAL":
      await handleGenerateRival(socket, message);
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
  sendJSON(socket, { type: "STATUS", message: "Mottos set", acpAvailable: isACPAvailable() });
}

async function handleRequestMove(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  const player = message.player as "red" | "black";
  const fen = String(message.fen ?? "");
  const legalMoves = (message.legalMoves as string[]) ?? [];
  const moveNumber = Number(message.moveNumber ?? 1);
  const gameHistory = (message.gameHistory as string[]) ?? [];

  if (legalMoves.length === 0) {
    sendJSON(socket, { type: "ERROR", message: "No legal moves provided" });
    return;
  }

  const mottos = connectionMottos.get(socket);
  const motto = mottos?.[player] ?? "Play with honor and strategy.";

  const moveRequest: MoveRequest = {
    player,
    fen,
    legalMoves,
    moveNumber,
    gameHistory,
    motto,
  };

  const startTime = Date.now();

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
}

async function handleRequestCommentary(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  const player = message.player as "red" | "black";
  const fen = String(message.fen ?? "");
  const move = String(message.move ?? "");
  const moveNumber = Number(message.moveNumber ?? 1);
  const isCapture = Boolean(message.isCapture);
  const isCheck = Boolean(message.isCheck);
  const capturedPiece = message.capturedPiece as string | undefined;

  const mottos = connectionMottos.get(socket);
  const motto = mottos?.[player] ?? "Play with honor and strategy.";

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
      capturedPiece,
    });
    sendJSON(socket, {
      type: "COMMENTARY_RESULT",
      player,
      commentary,
      confidence: 0.5,
    });
  }
}

async function handleGenerateRival(
  socket: WebSocket,
  message: Record<string, unknown>,
): Promise<void> {
  const userMotto = String(message.userMotto ?? "").slice(0, MOTTO_MAX_LENGTH);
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

// === Utilities ===

function sendJSON(socket: WebSocket, data: Record<string, unknown>): void {
  try {
    socket.send(JSON.stringify(data));
  } catch {
    // Socket may have closed
  }
}
