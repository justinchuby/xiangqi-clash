/**
 * ACP bridge — communicates with Copilot CLI via child process.
 *
 * Spawns `copilot --acp --stdio`, sends structured prompts,
 * parses JSON responses. Handles retry logic for illegal moves
 * and provides random legal move fallback.
 *
 * This module is the sole interface between the server and the LLM.
 */

import { spawn, type ChildProcess } from "child_process";
import type {
  ACPBridgeConfig,
  MoveRequest,
  CommentaryRequest,
  RivalMottoRequest,
  ValidatedMoveResult,
  ACPMessage,
} from "./types.js";
import {
  buildSystemPrompt,
  buildTurnPrompt,
  buildRetryPrompt,
  buildCommentaryPrompt,
  buildRivalMottoPrompt,
} from "./prompt-templates.js";
import { getFallbackMoveCommentary } from "./fallback-commentary.js";

// === Constants ===

const DEFAULT_CONFIG: ACPBridgeConfig = {
  timeoutMs: 10_000,
  maxRetries: 3,
};

/** Decreasing timeout per retry attempt — limits worst case to ~20s instead of 40s */
function getRetryTimeout(baseTimeout: number, attempt: number): number {
  const timeouts = [baseTimeout, 5_000, 3_000, 2_000];
  return timeouts[attempt] ?? 2_000;
}

// === ACP Process Management ===

let acpProcess: ChildProcess | null = null;
let acpAvailable = false;
let requestId = 0;
const pendingRequests = new Map<
  number,
  { resolve: (value: string) => void; reject: (reason: Error) => void; timer: ReturnType<typeof setTimeout> }
>();
let messageBuffer = "";

/**
 * Detect if Copilot CLI is available on the system.
 */
export async function detectCopilotCli(): Promise<boolean> {
  return new Promise((resolve) => {
    const cmd = process.platform === "win32" ? "where" : "which";
    const child = spawn(cmd, ["copilot"], { stdio: "pipe" });
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

/**
 * Initialize the ACP bridge — spawn the Copilot CLI process.
 * Returns true if ACP is available, false otherwise.
 */
export async function initACPBridge(): Promise<boolean> {
  const cliAvailable = await detectCopilotCli();
  if (!cliAvailable) {
    console.log("ℹ️  Copilot CLI not found — running in engine-only mode");
    acpAvailable = false;
    return false;
  }

  try {
    acpProcess = spawn("copilot", ["--acp", "--stdio"], {
      stdio: ["pipe", "pipe", "pipe"],
      shell: process.platform === "win32",
    });

    acpProcess.on("error", (err) => {
      console.error("ACP process error:", err.message);
      acpAvailable = false;
      acpProcess = null;
    });

    acpProcess.on("exit", (code) => {
      console.log(`ACP process exited with code ${code}`);
      acpAvailable = false;
      acpProcess = null;
      // Reject all pending requests
      for (const [id, pending] of pendingRequests) {
        clearTimeout(pending.timer);
        pending.reject(new Error("ACP process exited"));
        pendingRequests.delete(id);
      }
    });

    // Parse newline-delimited JSON responses from stdout
    acpProcess.stdout?.on("data", (data: Buffer) => {
      messageBuffer += data.toString();

      // M4: Prevent unbounded buffer growth from malformed output
      if (messageBuffer.length > 1_000_000) {
        console.error("ACP message buffer exceeded 1MB — cleared");
        messageBuffer = "";
        return;
      }

      const lines = messageBuffer.split("\n");
      // Keep the last incomplete line in the buffer
      messageBuffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const response = JSON.parse(trimmed);
          if (response.id !== undefined && pendingRequests.has(response.id)) {
            const pending = pendingRequests.get(response.id)!;
            clearTimeout(pending.timer);
            pendingRequests.delete(response.id);
            if (response.error) {
              pending.reject(new Error(response.error.message ?? "ACP error"));
            } else {
              pending.resolve(
                typeof response.result === "string"
                  ? response.result
                  : JSON.stringify(response.result),
              );
            }
          }
        } catch {
          // Ignore unparseable lines
        }
      }
    });

    acpProcess.stderr?.on("data", (data: Buffer) => {
      const msg = data.toString().trim();
      if (msg) console.error("ACP stderr:", msg);
    });

    acpAvailable = true;
    console.log("✅ ACP bridge initialized — Copilot CLI connected");
    return true;
  } catch (err) {
    console.error("Failed to spawn Copilot CLI:", err);
    acpAvailable = false;
    return false;
  }
}

/**
 * Send a request to the ACP process and wait for a response.
 */
function sendACPRequest(
  method: string,
  params: Record<string, unknown>,
  timeoutMs: number = DEFAULT_CONFIG.timeoutMs,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!acpProcess?.stdin?.writable) {
      reject(new Error("ACP process not available"));
      return;
    }

    const id = ++requestId;
    const request = JSON.stringify({ jsonrpc: "2.0", id, method, params });

    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error(`ACP request timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    pendingRequests.set(id, { resolve, reject, timer });

    acpProcess.stdin.write(request + "\n", (err) => {
      if (err) {
        clearTimeout(timer);
        pendingRequests.delete(id);
        reject(new Error(`Failed to write to ACP: ${err.message}`));
      }
    });
  });
}

/**
 * Send a chat completion request to the LLM via ACP.
 *
 * Includes response_format: "json" to request structured JSON output.
 * ACP/Copilot CLI supports this in public preview — the LLM is instructed
 * to produce valid JSON. Our parseJSONResponse provides a 3-level fallback
 * in case the response isn't perfectly formatted.
 */
async function chatCompletion(
  messages: ACPMessage[],
  timeoutMs: number = DEFAULT_CONFIG.timeoutMs,
): Promise<string> {
  return sendACPRequest(
    "chat/completions",
    {
      messages,
      response_format: { type: "json" },
    },
    timeoutMs,
  );
}

// === Public API ===

/**
 * Check if ACP is currently available.
 */
export function isACPAvailable(): boolean {
  return acpAvailable && acpProcess !== null;
}

/**
 * Request a move from the LLM with retry logic.
 *
 * Flow: send FEN + legal moves → LLM picks move → validate against legal moves
 * → if illegal, retry with error feedback → after maxRetries, random fallback.
 *
 * @param onReasoning - Callback for streaming reasoning tokens (deliberation phase)
 */
export async function requestMove(
  request: MoveRequest,
  onReasoning?: (text: string) => void,
  config: ACPBridgeConfig = DEFAULT_CONFIG,
): Promise<ValidatedMoveResult> {
  if (!isACPAvailable()) {
    return pickRandomMove(request.legalMoves);
  }

  const systemPrompt = buildSystemPrompt(request.motto, request.player);
  const turnPrompt = buildTurnPrompt(
    request.fen,
    request.legalMoves,
    request.moveNumber,
    request.gameHistory,
  );

  const messages: ACPMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: turnPrompt },
  ];

  // Try up to maxRetries + 1 times (initial attempt + retries)
  // Timeout decreases per attempt: 10s → 5s → 3s → 2s (worst case ~20s)
  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      const timeout = getRetryTimeout(config.timeoutMs, attempt);
      const raw = await chatCompletion(messages, timeout);
      const parsed = parseJSONResponse<{
        move: string;
        reasoning: string;
        confidence: number;
        commentary: string;
      }>(raw);

      if (!parsed) {
        // Couldn't parse — add error context and retry
        messages.push(
          { role: "assistant", content: raw },
          { role: "user", content: buildRetryPrompt("(unparseable)", "Response was not valid JSON. " + `Legal moves: ${request.legalMoves.join(", ")}`, request.legalMoves) },
        );
        continue;
      }

      // Stream reasoning to frontend
      if (onReasoning && parsed.reasoning) {
        onReasoning(parsed.reasoning);
      }

      // Validate move is in legal moves list
      if (request.legalMoves.includes(parsed.move)) {
        return {
          move: parsed.move,
          reasoning: parsed.reasoning,
          confidence: clampConfidence(parsed.confidence),
          commentary: parsed.commentary || "A decisive move.",
          wasRetry: attempt > 0,
          wasFallback: false,
          retryCount: attempt,
        };
      }

      // Move is illegal — retry with error feedback
      messages.push(
        { role: "assistant", content: raw },
        { role: "user", content: buildRetryPrompt(parsed.move, `"${parsed.move}" is not in the legal moves list.`, request.legalMoves) },
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Unknown error";
      console.error(`ACP move request attempt ${attempt + 1} failed:`, errMsg);

      // On timeout/error, check if ACP is still alive
      if (!isACPAvailable()) {
        console.warn("ACP became unavailable mid-game");
        return pickRandomMove(request.legalMoves);
      }

      // Add error context for retry
      if (attempt < config.maxRetries) {
        messages.push({
          role: "user",
          content: `Previous request failed (${errMsg}). Please try again. Legal moves: ${request.legalMoves.join(", ")}`,
        });
      }
    }
  }

  // All retries exhausted — random legal move fallback
  console.warn(
    `All ${config.maxRetries + 1} attempts failed for move ${request.moveNumber}. Using random fallback.`,
  );
  return pickRandomMove(request.legalMoves);
}

/**
 * Request post-move commentary from the LLM.
 */
export async function requestCommentary(
  request: CommentaryRequest,
  config: ACPBridgeConfig = DEFAULT_CONFIG,
): Promise<{ commentary: string; confidence: number }> {
  if (!isACPAvailable()) {
    return { commentary: "An interesting position develops.", confidence: 0.5 };
  }

  const systemPrompt = buildSystemPrompt(request.motto, request.player);
  const commentaryPrompt = buildCommentaryPrompt(
    request.move,
    request.fen,
    request.moveNumber,
    request.isCapture,
    request.isCheck,
    request.capturedPiece,
  );

  try {
    const raw = await chatCompletion(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: commentaryPrompt },
      ],
      config.timeoutMs,
    );

    const parsed = parseJSONResponse<{ commentary: string; confidence: number }>(raw);
    if (parsed) {
      return {
        commentary: parsed.commentary || "An interesting position develops.",
        confidence: clampConfidence(parsed.confidence),
      };
    }
  } catch (err) {
    console.error("Commentary request failed:", err);
  }

  return { commentary: "An interesting position develops.", confidence: 0.5 };
}

/**
 * Generate a rival motto (philosophical opposite of user's motto).
 *
 * @param onToken - Callback for streaming motto tokens
 */
export async function generateRivalMotto(
  request: RivalMottoRequest,
  onToken?: (token: string) => void,
  config: ACPBridgeConfig = DEFAULT_CONFIG,
): Promise<{ motto: string; name: string }> {
  if (!isACPAvailable()) {
    return {
      motto: "The patient river wears away the sharpest stone.",
      name: "Iron Sage",
    };
  }

  const prompt = buildRivalMottoPrompt(request.userMotto, request.userSide);

  try {
    const raw = await chatCompletion(
      [{ role: "user", content: prompt }],
      config.timeoutMs,
    );

    const parsed = parseJSONResponse<{ motto: string; name: string }>(raw);
    if (parsed) {
      const motto = parsed.motto?.slice(0, 80) || "The patient river wears away the sharpest stone.";
      const name = parsed.name || "Iron Sage";

      // Simulate token streaming for typing animation
      if (onToken) {
        const words = motto.split(" ");
        for (const word of words) {
          onToken(word + " ");
        }
      }

      return { motto, name };
    }
  } catch (err) {
    console.error("Rival motto generation failed:", err);
  }

  return {
    motto: "The patient river wears away the sharpest stone.",
    name: "Iron Sage",
  };
}

/**
 * Shut down the ACP bridge and clean up the child process.
 */
export function shutdownACPBridge(): void {
  if (acpProcess) {
    acpProcess.kill();
    acpProcess = null;
  }
  acpAvailable = false;
  for (const [id, pending] of pendingRequests) {
    clearTimeout(pending.timer);
    pending.reject(new Error("ACP bridge shutting down"));
    pendingRequests.delete(id);
  }
}

// === Internal Helpers ===

/**
 * Pick a random legal move as last-resort fallback.
 */
function pickRandomMove(legalMoves: string[]): ValidatedMoveResult {
  const move = legalMoves[Math.floor(Math.random() * legalMoves.length)];
  return {
    move: move || "",
    reasoning: "",
    confidence: 0.5,
    commentary: getFallbackMoveCommentary(),
    wasRetry: false,
    wasFallback: true,
    retryCount: 0,
  };
}

/**
 * Parse a JSON response from the LLM, handling common formatting issues.
 * Tries JSON.parse first, then strips markdown fences, then regex extraction.
 * Only returns non-null for JSON objects (not primitives or arrays).
 */
export function parseJSONResponse<T>(raw: string): T | null {
  // Direct parse
  try {
    const parsed = JSON.parse(raw);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as T;
    }
  } catch {
    // Continue to fallbacks
  }

  // Strip markdown code fences: ```json ... ``` or ``` ... ```
  const fenceMatch = raw.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (fenceMatch) {
    try {
      const parsed = JSON.parse(fenceMatch[1]);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as T;
      }
    } catch {
      // Continue
    }
  }

  // Try to find a JSON object in the text (non-greedy to avoid over-matching)
  const jsonMatch = raw.match(/\{[\s\S]*?\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as T;
      }
    } catch {
      // Give up
    }
  }

  return null;
}

/**
 * Clamp confidence to [0, 1] range.
 */
function clampConfidence(value: unknown): number {
  const num = typeof value === "number" ? value : 0.5;
  return Math.max(0, Math.min(1, num));
}
