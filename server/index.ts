/**
 * Fastify server entry point.
 *
 * Thin ACP proxy — handles WebSocket connections for LLM move selection
 * and rival motto generation. Stateless: all game state lives in React.
 */

import Fastify from "fastify";
import websocketPlugin from "@fastify/websocket";

const PORT = 3001;

const app = Fastify({ logger: false });

// Register WebSocket plugin
await app.register(websocketPlugin);

// Health check
app.get("/health", async () => ({ status: "ok" }));

// WebSocket handler
app.register(async (fastify) => {
  fastify.get("/ws", { websocket: true }, (socket) => {
    // Detect ACP availability at connection time
    const acpAvailable = false; // TODO: detect Copilot CLI

    socket.on("message", (rawMessage: Buffer) => {
      try {
        const message = JSON.parse(rawMessage.toString());

        switch (message.type) {
          case "HELLO":
            socket.send(
              JSON.stringify({
                type: "HELLO_ACK",
                acpAvailable,
              }),
            );
            break;

          case "REQUEST_PICK":
            // TODO: ACP integration (Phase 2)
            // For now, return candidate #1
            socket.send(
              JSON.stringify({
                type: "PICK_RESULT",
                player: message.player,
                choice: 1,
                move: message.candidates?.[0]?.move ?? "",
                eval: message.candidates?.[0]?.eval ?? 0,
                commentary: "A decisive move.",
                thinkingTime: 0,
              }),
            );
            break;

          case "GENERATE_RIVAL":
            // TODO: ACP integration (Phase 2)
            // For now, return a placeholder
            socket.send(
              JSON.stringify({
                type: "RIVAL_MOTTO_COMPLETE",
                rivalMotto: "The patient river wears away the sharpest stone.",
                rivalName: "Iron Sage",
                done: true,
              }),
            );
            break;

          default:
            socket.send(
              JSON.stringify({
                type: "ERROR",
                message: `Unknown message type: ${message.type}`,
              }),
            );
        }
      } catch {
        socket.send(
          JSON.stringify({ type: "ERROR", message: "Invalid JSON" }),
        );
      }
    });
  });
});

// Start server
try {
  await app.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`🏯 Xiangqi Clash server running on port ${PORT}`);
} catch (err) {
  console.error("Failed to start server:", err);
  process.exit(1);
}
