/**
 * Fastify server entry point.
 *
 * Thin ACP proxy — handles WebSocket connections for LLM move selection,
 * commentary, and rival motto generation. Stateless: all game state lives in React.
 */

import Fastify from "fastify";
import websocketPlugin from "@fastify/websocket";
import { initACPBridge, shutdownACPBridge } from "./acp-bridge.js";
import { handleWSMessage } from "./websocket.js";
import { registerLeaderboardRoutes, stopCleanupTimer } from "./leaderboard-routes.js";
import { registerMottoRoutes, stopMottoCleanupTimer } from "./motto-routes.js";
import { closeDb } from "./database.js";
import { roomManager } from "./room-manager.js";
import { registerSpectatorWS } from "./spectator-ws.js";

const PORT = parseInt(process.env.PORT || "3001", 10);  // default 3001, override with PORT env var

const app = Fastify({ logger: false });

// Register WebSocket plugin
await app.register(websocketPlugin);

// Health check
app.get("/health", async () => ({
  status: "ok",
}));

// WebSocket handler
app.register(async (fastify) => {
  fastify.get("/ws", { websocket: true }, (socket) => {
    socket.on("message", (rawMessage: Buffer) => {
      handleWSMessage(socket, rawMessage.toString()).catch((err) => {
        console.error("WebSocket handler error:", err);
        try {
          socket.send(JSON.stringify({ type: "ERROR", message: "Internal server error" }));
        } catch {
          // Socket may have closed
        }
      });
    });

    // Watch Party: handle host disconnect (Phase 14)
    socket.on("close", () => {
      roomManager.handleHostDisconnect(socket);
    });
  });
});

// Register spectator WebSocket route (Phase 14 — Watch Party)
registerSpectatorWS(app, roomManager);

// Start room cleanup interval (Phase 14)
roomManager.startCleanup();

// Register leaderboard REST API routes (Phase 12)
registerLeaderboardRoutes(app);

// Register motto gallery REST API routes (Phase 13)
registerMottoRoutes(app);

// Initialize ACP bridge and start server
try {
  const acpAvailable = await initACPBridge();
  console.log(
    acpAvailable
      ? "🏯 Xiangqi Clash server — Full mode (LLM + ACP)"
      : "🏯 Xiangqi Clash server — Engine-only mode (random moves)",
  );

  await app.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`🏯 Server running on port ${PORT}`);
} catch (err) {
  console.error("Failed to start server:", err);
  shutdownACPBridge();
  process.exit(1);
}

// Clean shutdown
process.on("SIGINT", () => {
  shutdownACPBridge();
  stopCleanupTimer();
  stopMottoCleanupTimer();
  roomManager.stopCleanup();
  roomManager.reset();
  closeDb();
  process.exit(0);
});

process.on("SIGTERM", () => {
  shutdownACPBridge();
  stopCleanupTimer();
  stopMottoCleanupTimer();
  roomManager.stopCleanup();
  roomManager.reset();
  closeDb();
  process.exit(0);
});
