/**
 * Pikafish Web Worker.
 *
 * Loads the Pikafish WASM engine and communicates via UCI protocol.
 * If WASM is not available, falls back to a mock engine that plays
 * from a pre-recorded master game (for development/testing).
 *
 * Communication: Main thread sends WorkerInMessage, worker responds
 * with WorkerOutMessage (see worker-protocol.ts).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
declare function importScripts(...urls: string[]): void;

import type { WorkerInMessage, WorkerOutMessage } from "./worker-protocol";
import type { PikafishCandidate } from "../types";
import {
  buildPositionCommand,
  buildGoCommand,
  parseInfoLines,
  parseBestMove,
  isReadyOk,
  isUciOk,
} from "./uci-protocol";

let engine: PikafishEngine | MockEngine | null = null;

// === Engine Interface ===

interface EngineInterface {
  init(): Promise<void>;
  analyze(fen: string, movetime: number, multipv: number): Promise<{
    bestMove: string;
    candidates: PikafishCandidate[];
  }>;
  stop(): void;
  destroy(): void;
  name: string;
}

// === Real Pikafish WASM Engine ===

class PikafishEngine implements EngineInterface {
  name = "Pikafish WASM";
  private wasmJsUrl: string;
  private sendCommand: ((cmd: string) => void) | null = null;
  private outputBuffer: string[] = [];
  private outputResolve: ((lines: string[]) => void) | null = null;

  constructor(wasmJsUrl: string) {
    this.wasmJsUrl = wasmJsUrl;
  }

  async init(): Promise<void> {
    postOut({ type: "PROGRESS", percent: 10, message: "Loading Pikafish WASM..." });

    try {
      // Import the Emscripten-generated JS module
      importScripts(this.wasmJsUrl);

      postOut({ type: "PROGRESS", percent: 50, message: "Initializing engine..." });

      // The Emscripten module exposes a factory function
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const factory = (self as any).Pikafish || (self as any).Module;
      if (!factory) {
        throw new Error("Pikafish WASM module not found after loading script");
      }

      const mod = await (typeof factory === "function" ? factory({
        print: (line: string) => this.onOutput(line),
        printErr: (line: string) => this.onOutput(line),
      }) : factory);

      // mod is kept alive via closure in sendCommand
      this.sendCommand = (cmd: string) => {
        if (mod.ccall) {
          mod.ccall("uci_command", null, ["string"], [cmd]);
        } else if (mod.postMessage) {
          mod.postMessage(cmd);
        }
      };

      postOut({ type: "PROGRESS", percent: 80, message: "Sending UCI handshake..." });

      // UCI handshake
      this.sendCommand("uci");
      await this.waitForLine(isUciOk, 5000);

      this.sendCommand("isready");
      await this.waitForLine(isReadyOk, 5000);

      postOut({ type: "PROGRESS", percent: 100, message: "Engine ready" });
    } catch (err) {
      throw new Error(`Failed to load Pikafish WASM: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async analyze(fen: string, movetime: number, multipv: number): Promise<{
    bestMove: string;
    candidates: PikafishCandidate[];
  }> {
    if (!this.sendCommand) throw new Error("Engine not initialized");

    this.outputBuffer = [];
    const posCmd = buildPositionCommand(fen);
    const goCmd = buildGoCommand(movetime, multipv);

    this.sendCommand(posCmd);
    for (const line of goCmd.split("\n")) {
      this.sendCommand(line);
    }

    // Wait for bestmove line
    const lines = await this.waitForBestMove(movetime + 5000);
    const candidates = parseInfoLines(lines);
    const bestMoveLine = lines.find((l) => l.startsWith("bestmove"));
    const bestMove = bestMoveLine ? parseBestMove(bestMoveLine) ?? "" : "";

    return { bestMove, candidates };
  }

  stop(): void {
    this.sendCommand?.("stop");
  }

  destroy(): void {
    this.sendCommand?.("quit");
    this.sendCommand = null;
  }

  private onOutput(line: string): void {
    this.outputBuffer.push(line);
    postOut({ type: "INFO", line });

    if (this.outputResolve && (line.startsWith("bestmove") || isReadyOk(line) || isUciOk(line))) {
      const resolve = this.outputResolve;
      this.outputResolve = null;
      resolve([...this.outputBuffer]);
    }
  }

  private waitForLine(predicate: (line: string) => boolean, timeout: number): Promise<string[]> {
    return new Promise((resolve, reject) => {
      // Check buffer first
      const existing = this.outputBuffer.find(predicate);
      if (existing) {
        resolve([...this.outputBuffer]);
        return;
      }

      const timer = setTimeout(() => {
        this.outputResolve = null;
        reject(new Error(`Timeout waiting for engine response (${timeout}ms)`));
      }, timeout);

      this.outputResolve = (lines) => {
        clearTimeout(timer);
        resolve(lines);
      };
    });
  }

  private waitForBestMove(timeout: number): Promise<string[]> {
    return this.waitForLine((line) => line.startsWith("bestmove"), timeout);
  }
}

// === Mock Engine (Development/Testing Fallback) ===

/**
 * Pre-recorded master Xiangqi game for mock engine.
 * This is a famous opening sequence played between strong engines.
 * Format: alternating Red/Black moves in UCCI notation.
 */
const MOCK_GAME_MOVES = [
  // Opening: Central Cannon vs Screen Horse
  "h2e2", "h9g7", "b0c2", "b9c7", "i0h0", "i9h9",
  "h0h6", "h9h5", "e2e6", "h5h1", "a0b0", "a9b9",
  "c2d4", "c7b5", "b0b6", "b5d4", "b6b9", "d4e6",
  "b9f9", "c9e7", "h6g6", "g7e6", "g6g9", "e7g9",
  "f9g9", "e6d4", "g0e2", "h1h6", "g9g6", "h6c6",
  "g6d6", "c6c3", "e0f0", "d4c2", "d6d0", "e9f9",
  "a3a4", "c3b3", "d0d9", "f9e9", "d9d6", "b3b0",
  "f0g0", "b0d0",
];

class MockEngine implements EngineInterface {
  name = "Mock Engine (dev)";
  private moveIndex = 0;

  async init(): Promise<void> {
    postOut({ type: "PROGRESS", percent: 100, message: "Mock engine ready (no WASM)" });
  }

  async analyze(_fen: string, movetime: number, multipv: number): Promise<{
    bestMove: string;
    candidates: PikafishCandidate[];
  }> {
    // Simulate thinking time
    await sleep(Math.min(movetime, 200));

    const bestMove = MOCK_GAME_MOVES[this.moveIndex % MOCK_GAME_MOVES.length];
    this.moveIndex++;

    // Generate fake candidates
    const candidates: PikafishCandidate[] = [];
    for (let i = 0; i < multipv; i++) {
      const idx = (this.moveIndex - 1 + i) % MOCK_GAME_MOVES.length;
      candidates.push({
        move: MOCK_GAME_MOVES[idx],
        eval: 50 - i * 30 + Math.floor(Math.random() * 20 - 10),
        pv: [MOCK_GAME_MOVES[idx]],
        depth: 12,
      });
    }

    return { bestMove, candidates };
  }

  stop(): void {
    // No-op
  }

  destroy(): void {
    this.moveIndex = 0;
  }
}

// === Worker Message Handling ===

function postOut(msg: WorkerOutMessage): void {
  self.postMessage(msg);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;

  switch (msg.type) {
    case "INIT": {
      try {
        if (msg.wasmJsUrl) {
          // Try real WASM engine
          try {
            engine = new PikafishEngine(msg.wasmJsUrl);
            await engine.init();
          } catch (wasmErr) {
            postOut({
              type: "ERROR",
              message: `WASM load failed, falling back to mock: ${wasmErr instanceof Error ? wasmErr.message : String(wasmErr)}`,
              fatal: false,
            });
            engine = new MockEngine();
            await engine.init();
          }
        } else {
          // No WASM URL — use mock
          engine = new MockEngine();
          await engine.init();
        }
        postOut({ type: "READY", engineName: engine.name });
      } catch (err) {
        postOut({
          type: "ERROR",
          message: `Engine init failed: ${err instanceof Error ? err.message : String(err)}`,
          fatal: true,
        });
      }
      break;
    }

    case "ANALYZE": {
      if (!engine) {
        postOut({ type: "ERROR", message: "Engine not initialized", fatal: false });
        break;
      }
      try {
        const result = await engine.analyze(msg.fen, msg.movetime, msg.multipv);
        postOut({
          type: "RESULT",
          bestMove: result.bestMove,
          candidates: result.candidates,
        });
      } catch (err) {
        postOut({
          type: "ERROR",
          message: `Analysis failed: ${err instanceof Error ? err.message : String(err)}`,
          fatal: false,
        });
      }
      break;
    }

    case "STOP": {
      engine?.stop();
      break;
    }

    case "DESTROY": {
      engine?.destroy();
      engine = null;
      break;
    }
  }
};
