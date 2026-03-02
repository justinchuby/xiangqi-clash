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
import { isValidArchetypeId } from "./archetype-roster.js";
import { getFallbackMoveCommentary } from "./fallback-commentary.js";

// === Constants ===

const DEFAULT_CONFIG: ACPBridgeConfig = {
  timeoutMs: 30_000,
  maxRetries: 3,
};

/** Decreasing timeout per retry attempt — limits worst case to ~60s instead of 20s */
function getRetryTimeout(baseTimeout: number, attempt: number): number {
  const timeouts = [baseTimeout, 20_000, 10_000, 5_000];
  return timeouts[attempt] ?? 5_000;
}

// === Reasoning Extractor ===

/**
 * Extracts only the "reasoning" field value from streaming JSON chunks.
 *
 * The LLM responds with JSON like: {"move":"h2e2","reasoning":"I see...","confidence":0.8,...}
 * Raw chunks would leak the move before the reveal phase, ruining the sacred beat.
 * This extractor tracks parsing state and only emits text inside the "reasoning" value.
 */
export class ReasoningExtractor {
  private buffer = "";
  private inReasoningValue = false;
  private escapeNext = false;

  /**
   * Feed a chunk of text. Returns the portion that belongs to the reasoning field,
   * or empty string if the chunk is outside the reasoning value.
   */
  feed(chunk: string): string {
    let result = "";
    for (const ch of chunk) {
      this.buffer += ch;

      if (this.inReasoningValue) {
        if (this.escapeNext) {
          // Emit the unescaped character
          if (ch === "n") result += "\n";
          else if (ch === "t") result += "\t";
          else result += ch; // handles \\, \", etc.
          this.escapeNext = false;
        } else if (ch === "\\") {
          this.escapeNext = true;
        } else if (ch === '"') {
          // End of reasoning string value
          this.inReasoningValue = false;
        } else {
          result += ch;
        }
      } else {
        // Look for "reasoning":" pattern in the buffer
        if (this.buffer.endsWith('"reasoning":"') || this.buffer.endsWith('"reasoning": "')) {
          this.inReasoningValue = true;
          this.escapeNext = false;
        }
      }
    }
    // Prevent unbounded buffer growth — only need last 20 chars for pattern matching
    if (this.buffer.length > 50) {
      this.buffer = this.buffer.slice(-20);
    }
    return result;
  }

  /** Reset state for next request */
  reset(): void {
    this.buffer = "";
    this.inReasoningValue = false;
    this.escapeNext = false;
  }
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
let sessionId: string | null = null;
let responseBuffer = "";
/** Callback for real-time streaming — invoked on each agent_message_chunk */
let activeChunkCallback: ((chunk: string) => void) | null = null;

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

          // Notification from agent: session/update (no id, has method)
          if (response.method === "session/update" && response.id === undefined) {
            const update = response.params?.update;
            if (update?.sessionUpdate === "agent_message_chunk") {
              const chunk = update.content?.text ?? "";
              responseBuffer += chunk;
              // Pipe chunk to caller in real-time (for streaming deliberation)
              activeChunkCallback?.(chunk);
            }
            continue;
          }

          // Request from agent (has both id and method — e.g. session/request_permission)
          if (response.id !== undefined && response.method) {
            handleAgentRequest(response);
            continue;
          }

          // Response to our request (has id, no method)
          if (response.id !== undefined && !response.method) {
            if (pendingRequests.has(response.id)) {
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
            } else {
              console.warn(`[ACP] Received response for unknown/expired request id=${response.id}`);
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

    // === ACP Protocol Handshake ===

    // Step 1: Initialize the connection
    await sendACPRequest(
      "initialize",
      {
        protocolVersion: 1,
        clientCapabilities: {},
        clientInfo: {
          name: "xiangqi-clash",
          title: "Xiangqi Clash",
          version: "1.0.0",
        },
      },
      10_000,
    );

    // Step 2: Create a session
    const sessionResult = await sendACPRequest(
      "session/new",
      {
        cwd: process.cwd(),
        mcpServers: [],
      },
      10_000,
    );
    const sessionData = JSON.parse(sessionResult);
    sessionId = sessionData.sessionId ?? null;
    if (!sessionId) {
      throw new Error("session/new did not return a sessionId");
    }

    acpAvailable = true;
    console.log("✅ ACP bridge initialized — Copilot CLI connected (session:", sessionId, ")");
    return true;
  } catch (err) {
    console.error("Failed to spawn Copilot CLI:", err);
    acpAvailable = false;
    return false;
  }
}

/**
 * Handle a JSON-RPC request from the agent (e.g. session/request_permission).
 * We deny tool permissions to keep the agent focused on text generation.
 */
function handleAgentRequest(msg: { id: number; method: string; params?: unknown }): void {
  if (!acpProcess?.stdin?.writable) return;

  let responseObj: { jsonrpc: string; id: number; result?: unknown; error?: unknown };

  if (msg.method === "session/request_permission") {
    // Deny tool permissions — we only want text responses
    responseObj = { jsonrpc: "2.0", id: msg.id, result: { outcome: "denied" } };
  } else {
    // Unknown method — return standard JSON-RPC "method not found" error
    responseObj = {
      jsonrpc: "2.0",
      id: msg.id,
      error: { code: -32601, message: `Method not supported: ${msg.method}` },
    };
  }

  acpProcess.stdin.write(JSON.stringify(responseObj) + "\n");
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
      console.warn(`[ACP] Request id=${id} method=${method} timed out after ${timeoutMs}ms. Pending: [${[...pendingRequests.keys()].join(",")}]`);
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
 * Send a prompt to the LLM via ACP session/prompt.
 *
 * Combines messages into ACP content blocks and sends via session/prompt.
 * Response text arrives as streaming `session/update` notifications.
 * If `onChunk` is provided, each chunk is piped in real-time.
 * The full response is returned after the prompt completes.
 */
async function chatCompletion(
  messages: ACPMessage[],
  timeoutMs: number = DEFAULT_CONFIG.timeoutMs,
  onChunk?: (chunk: string) => void,
): Promise<string> {
  if (!sessionId) {
    throw new Error("ACP session not initialized");
  }

  // Clear the response buffer — session/update notifications will populate it
  responseBuffer = "";
  // Register chunk callback for real-time streaming
  activeChunkCallback = onChunk ?? null;

  // Convert messages to ACP content blocks
  // ACP has no role-based message format — we embed roles as text structure
  const prompt = messages.map((msg) => ({
    type: "text" as const,
    text:
      msg.role === "system"
        ? `<system_instructions>\n${msg.content}\n</system_instructions>`
        : msg.role === "assistant"
          ? `<previous_response>\n${msg.content}\n</previous_response>`
          : msg.content,
  }));

  try {
    await sendACPRequest("session/prompt", { sessionId, prompt }, timeoutMs);
  } finally {
    // Always clear chunk callback — even on timeout/error
    activeChunkCallback = null;
  }

  // Text was collected from session/update agent_message_chunk notifications
  return responseBuffer;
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

  const validatedArchetype = isValidArchetypeId(request.archetypeId) ? request.archetypeId : undefined;
  const gc = request.gameConfig;
  const isHumanOpponent = gc?.gameMode === "human_vs_ai" && gc.humanSide !== request.player;
  const systemPrompt = buildSystemPrompt(request.motto, request.player, validatedArchetype, {
    isHumanOpponent,
    humanArchetypeId: isHumanOpponent ? gc?.humanArchetypeId : undefined,
    difficulty: gc?.difficulty,
  });
  const turnPrompt = buildTurnPrompt(
    request.fen,
    request.legalMoves,
    request.moveNumber,
    request.gameHistory,
    {
      isFirstMove: request.isFirstMove,
      lastCapturedPiece: request.lastCapturedPiece,
      lastCapturedBy: request.lastCapturedBy,
      opponentMoveQuality: request.opponentMoveQuality,
      opponentEvalDelta: request.opponentEvalDelta,
    },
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
      // Filter streaming chunks to only emit reasoning text (not move/JSON)
      const extractor = new ReasoningExtractor();
      const raw = await chatCompletion(messages, timeout, (chunk) => {
        const reasoning = extractor.feed(chunk);
        if (reasoning) {
          onReasoning?.(reasoning);
        }
      });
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

      // Reasoning was already streamed via onChunk → onReasoning in real-time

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

  const validatedArchetype = isValidArchetypeId(request.archetypeId) ? request.archetypeId : undefined;
  const gc2 = request.gameConfig;
  const isHumanOpp = gc2?.gameMode === "human_vs_ai" && gc2.humanSide !== request.player;
  const systemPrompt = buildSystemPrompt(request.motto, request.player, validatedArchetype, {
    isHumanOpponent: isHumanOpp,
    humanArchetypeId: isHumanOpp ? gc2?.humanArchetypeId : undefined,
    difficulty: gc2?.difficulty,
  });

  // Determine if this is a human move being commented on by the AI
  const isHumanMove = gc2?.gameMode === "human_vs_ai" && gc2.humanSide === request.player;

  const commentaryPrompt = buildCommentaryPrompt(
    request.move,
    request.fen,
    request.moveNumber,
    request.isCapture,
    request.isCheck,
    request.capturedPiece,
    request.moveQuality,
    request.evalDelta,
    { isHumanMove },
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
  sessionId = null;
  responseBuffer = "";
  activeChunkCallback = null;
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
