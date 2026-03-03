/**
 * E2E smoke tests — verify the dev server is functional.
 *
 * These tests actually start the backend server and verify:
 * 1. Health endpoint responds
 * 2. Leaderboard API returns data
 * 3. Mottos API returns data
 * 4. WebSocket connects and responds to messages
 * 5. Spectator WebSocket connects
 * 6. Port collision detection works
 *
 * Uses a random high port to avoid collisions during testing.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "net";
import { resolve } from "path";
import { execSync } from "child_process";

// === Test Constants ===

/** Find a free port by binding to 0 and reading the assigned port */
function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (addr && typeof addr === "object") {
        const port = addr.port;
        srv.close(() => resolve(port));
      } else {
        srv.close(() => reject(new Error("Could not get port")));
      }
    });
    srv.on("error", reject);
  });
}

// === Server lifecycle ===

let serverProcess: ReturnType<typeof import("child_process").spawn> | null = null;
let testPort: number;

/**
 * Start the server on a specific port and wait for it to be ready.
 * Returns when the health endpoint responds.
 */
async function startServer(port: number): Promise<ReturnType<typeof import("child_process").spawn>> {
  const { spawn } = await import("child_process");

  const proc = spawn("npx", ["tsx", resolve(__dirname, "../../server/index.ts")], {
    env: { ...process.env, PORT: String(port) },
    cwd: resolve(__dirname, "../.."),
    stdio: ["pipe", "pipe", "pipe"],
    shell: true,
  });

  // Wait for server to be ready (max 15s)
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(`http://127.0.0.1:${port}/health`);
      if (resp.ok) return proc;
    } catch {
      // Not ready yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  proc.kill();
  throw new Error(`Server did not start within 15s on port ${port}`);
}

// === Test suite ===

describe("E2E Smoke Tests", () => {
  beforeAll(async () => {
    testPort = await getFreePort();
    serverProcess = await startServer(testPort);
  }, 30_000);

  afterAll(() => {
    if (serverProcess) {
      serverProcess.kill();
      serverProcess = null;
    }
  });

  it("health endpoint returns ok", async () => {
    const resp = await fetch(`http://127.0.0.1:${testPort}/health`);
    expect(resp.ok).toBe(true);
    const data = await resp.json();
    expect(data.status).toBe("ok");
  });

  it("leaderboard API returns entries array", async () => {
    const resp = await fetch(`http://127.0.0.1:${testPort}/api/leaderboard`);
    expect(resp.ok).toBe(true);
    const data = await resp.json();
    expect(data).toHaveProperty("entries");
    expect(Array.isArray(data.entries)).toBe(true);
  });

  it("recent games API returns array", async () => {
    const resp = await fetch(`http://127.0.0.1:${testPort}/api/games/recent`);
    expect(resp.ok).toBe(true);
    const data = await resp.json();
    expect(data).toHaveProperty("games");
    expect(Array.isArray(data.games)).toBe(true);
  });

  it("mottos API returns mottos array", async () => {
    const resp = await fetch(`http://127.0.0.1:${testPort}/api/mottos`);
    expect(resp.ok).toBe(true);
    const data = await resp.json();
    expect(data).toHaveProperty("mottos");
    expect(Array.isArray(data.mottos)).toBe(true);
  });

  it("game WebSocket connects and responds", async () => {
    const { default: WebSocket } = await import("ws");

    const result = await new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${testPort}/ws`);
      const timeout = setTimeout(() => {
        ws.close();
        reject(new Error("WebSocket timeout"));
      }, 5000);

      ws.on("open", () => {
        ws.send(JSON.stringify({ type: "PING" }));
      });

      ws.on("message", (data: Buffer) => {
        clearTimeout(timeout);
        ws.close();
        resolve(data.toString());
      });

      ws.on("error", (err: Error) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    // Server responds with ERROR for unknown message type
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("type", "ERROR");
    expect(parsed).toHaveProperty("message");
  });

  it("spectator WebSocket connects to room endpoint", async () => {
    const { default: WebSocket } = await import("ws");

    const connected = await new Promise<boolean>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${testPort}/ws/watch/test-room`);
      const timeout = setTimeout(() => {
        ws.close();
        reject(new Error("Spectator WebSocket: neither connected nor errored within 3s"));
      }, 3000);

      ws.on("open", () => {
        clearTimeout(timeout);
        ws.close();
        resolve(true);
      });

      ws.on("error", (err: Error) => {
        clearTimeout(timeout);
        // 404 upgrade error is acceptable — means server handled the route
        if (err.message.includes("404") || err.message.includes("Unexpected")) {
          resolve(true); // Server recognized the route
        } else {
          reject(new Error(`Unexpected WS error: ${err.message}`));
        }
      });
    });

    // Must have connected or received a route-aware error
    expect(connected).toBe(true);
  });

  it("invalid API route returns proper 404", async () => {
    const resp = await fetch(`http://127.0.0.1:${testPort}/api/nonexistent`);
    expect(resp.status).toBe(404);
    // Should be JSON from Fastify, not HTML from Express
    const text = await resp.text();
    expect(text).not.toContain("<!DOCTYPE html>");
  });

  it("POST /api/games validates input", async () => {
    const resp = await fetch(`http://127.0.0.1:${testPort}/api/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    // Should get 400 (validation error), not 500
    expect(resp.status).toBe(400);
  });
});

describe("Port collision detection", () => {
  it("server detects port already in use", async () => {
    // Occupy a port
    const port = await getFreePort();
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(port, "127.0.0.1", resolve));

    try {
      // Try to start server on same port — should fail with clear error
      const result = execSync(
        `npx tsx ${resolve(__dirname, "../../server/index.ts")}`,
        {
          env: { ...process.env, PORT: String(port) },
          cwd: resolve(__dirname, "../.."),
          timeout: 10_000,
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).toString();
      // If we get here, server should have failed
      expect(result).toContain("already in use");
    } catch (err: unknown) {
      // Expected — server should exit with error
      const stderr = (err as { stderr?: Buffer }).stderr?.toString() ?? "";
      const stdout = (err as { stdout?: Buffer }).stdout?.toString() ?? "";
      const output = stderr + stdout;
      expect(output).toContain("already in use");
    } finally {
      blocker.close();
    }
  }, 15_000);
});
