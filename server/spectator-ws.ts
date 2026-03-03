/**
 * Spectator WebSocket handler — /ws/watch/:roomId
 *
 * Handles spectator connections: room join, chat, predictions.
 * Separate from the game /ws endpoint — spectators never trigger ACP calls.
 *
 * Phase 14 — Watch Party.
 */

import type { FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { type RoomManager } from "./room-manager.js";
import { isChatAllowed } from "./chat-moderation.js";

const VALID_PREDICTIONS = new Set(["red", "black", "draw"]);
const VALID_EMOJIS = new Set(["🔥", "👏", "😲", "😂", "💀"]);

function sendJSON(ws: WebSocket, data: Record<string, unknown>): void {
  try {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(data));
    }
  } catch {
    // Socket may have closed
  }
}

/** Register the spectator WebSocket route on a Fastify instance */
export function registerSpectatorWS(
  app: FastifyInstance,
  rm: RoomManager,
): void {
  app.register(async (fastify) => {
    fastify.get(
      "/ws/watch/:roomId",
      { websocket: true },
      (socket: WebSocket, req) => {
        const { roomId } = req.params as { roomId: string };
        const room = rm.getRoom(roomId);

        if (!room) {
          sendJSON(socket, {
            type: "ROOM_ERROR",
            error: "Room not found",
          });
          socket.close();
          return;
        }

        let joined = false;

        socket.on("message", (raw: Buffer) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(raw.toString());
          } catch {
            sendJSON(socket, { type: "ROOM_ERROR", error: "Invalid JSON" });
            return;
          }

          const type = msg.type as string;

          switch (type) {
            case "JOIN_ROOM": {
              const clientId =
                typeof msg.clientId === "string" ? msg.clientId : "";
              const displayName =
                typeof msg.displayName === "string" ? msg.displayName : "";

              const state = rm.joinRoom(roomId, socket, {
                clientId,
                displayName,
              });

              if (!state) {
                sendJSON(socket, {
                  type: "ROOM_ERROR",
                  error: "Room full or not found",
                });
                socket.close();
                return;
              }

              joined = true;

              // Send full state sync
              const snapshot = rm.getRoomSnapshot(roomId);
              if (snapshot) {
                sendJSON(socket, { type: "ROOM_STATE", ...snapshot });
              }
              break;
            }

            case "CHAT_MESSAGE": {
              if (!joined) break;
              const text = typeof msg.text === "string" ? msg.text : "";

              // Content moderation
              const check = isChatAllowed(text);
              if (!check.allowed) {
                // Sender feedback — not silent drop (PM SC #43)
                sendJSON(socket, {
                  type: "CHAT_BLOCKED",
                  reason: check.reason || "Message not sent",
                });
                break;
              }

              const result = rm.addChat(roomId, socket, text);
              if (!result.sent) {
                sendJSON(socket, {
                  type: "CHAT_BLOCKED",
                  reason: result.reason,
                });
              }
              break;
            }

            case "SET_PREDICTION": {
              if (!joined) break;
              const prediction = msg.prediction as string;
              const clientId = msg.clientId as string;

              if (!VALID_PREDICTIONS.has(prediction)) {
                sendJSON(socket, {
                  type: "ROOM_ERROR",
                  error: "Invalid prediction",
                });
                break;
              }

              rm.setPrediction(roomId, clientId || "", prediction as "red" | "black" | "draw");
              break;
            }

            case "EMOJI_REACTION": {
              if (!joined) break;
              const emoji = msg.emoji as string;
              if (!emoji || !VALID_EMOJIS.has(emoji)) break;
              const spectator = rm.getRoom(roomId)?.spectators.get(socket);
              rm.broadcastEmoji(roomId, emoji, spectator?.displayName ?? "Spectator", spectator?.clientId);
              break;
            }

            default:
              sendJSON(socket, {
                type: "ROOM_ERROR",
                error: `Unknown message type: ${type}`,
              });
          }
        });

        socket.on("close", () => {
          rm.leaveRoom(roomId, socket);
        });
      },
    );
  });
}
