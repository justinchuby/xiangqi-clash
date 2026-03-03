/**
 * REST API routes for the leaderboard.
 *
 * POST /api/games       — Submit a game result
 * GET  /api/leaderboard — Ranked archetype standings
 * GET  /api/leaderboard/matchups — 5×5 matchup grid
 * GET  /api/games/recent — Recent games feed
 *
 * Phase 12 — Archetype Leaderboard.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import {
  submitGame,
  getLeaderboard,
  getMatchups,
  getRecentGames,
  getArchetypeByDifficulty,
  type GameSubmission,
} from "./database.js";
import { checkRateLimit, cleanupRateLimits } from "./rate-limiter.js";

const VALID_ARCHETYPES = new Set([
  "philosopher",
  "tactician",
  "scholar",
  "trickster",
  "general",
]);
const VALID_WINNERS = new Set(["red", "black", "draw"]);
const VALID_MODES = new Set(["watch", "play"]);
const VALID_DIFFICULTIES = new Set([
  "casual",
  "standard",
  "challenging",
  "master",
]);

// Rate limit cleanup every 60 seconds
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

/** Validate a game submission body. Returns error message or null. */
function validateGameSubmission(
  body: unknown,
): string | null {
  if (!body || typeof body !== "object") return "Request body must be an object";
  const b = body as Record<string, unknown>;

  if (typeof b.id !== "string" || b.id.length === 0 || b.id.length > 100)
    return "id must be a non-empty string (max 100 chars)";
  if (typeof b.redArchetype !== "string" || !VALID_ARCHETYPES.has(b.redArchetype))
    return `redArchetype must be one of: ${[...VALID_ARCHETYPES].join(", ")}`;
  if (typeof b.blackArchetype !== "string" || !VALID_ARCHETYPES.has(b.blackArchetype))
    return `blackArchetype must be one of: ${[...VALID_ARCHETYPES].join(", ")}`;
  if (typeof b.winner !== "string" || !VALID_WINNERS.has(b.winner))
    return `winner must be one of: ${[...VALID_WINNERS].join(", ")}`;
  if (typeof b.moveCount !== "number" || !Number.isInteger(b.moveCount) || b.moveCount < 0)
    return "moveCount must be a non-negative integer";
  if (b.difficulty !== undefined && (typeof b.difficulty !== "string" || !VALID_DIFFICULTIES.has(b.difficulty)))
    return `difficulty must be one of: ${[...VALID_DIFFICULTIES].join(", ")}`;
  if (b.mode !== undefined && (typeof b.mode !== "string" || !VALID_MODES.has(b.mode)))
    return `mode must be one of: ${[...VALID_MODES].join(", ")}`;
  if (b.duration !== undefined && (typeof b.duration !== "number" || b.duration < 0))
    return "duration must be a non-negative number";
  if (b.timeControl !== undefined && typeof b.timeControl !== "string")
    return "timeControl must be a string";

  return null;
}

/** Register all leaderboard REST routes on a Fastify instance */
export function registerLeaderboardRoutes(app: FastifyInstance): void {
  // Start cleanup timer
  if (!cleanupTimer) {
    cleanupTimer = setInterval(() => cleanupRateLimits(), 60_000);
    // Don't hold process open for cleanup
    if (cleanupTimer.unref) cleanupTimer.unref();
  }

  // POST /api/games — Submit a game result
  app.post(
    "/api/games",
    async (
      request: FastifyRequest<{ Body: unknown }>,
      reply: FastifyReply,
    ) => {
      // Rate limit check
      const ip = request.ip || "unknown";
      if (!checkRateLimit(ip)) {
        return reply
          .status(429)
          .send({ error: "Too many requests. Max 1 game per 10 seconds." });
      }

      // Validate body
      const error = validateGameSubmission(request.body);
      if (error) {
        return reply.status(400).send({ error });
      }

      const body = request.body as Record<string, unknown>;
      const game: GameSubmission = {
        id: body.id as string,
        redArchetype: body.redArchetype as string,
        blackArchetype: body.blackArchetype as string,
        winner: body.winner as "red" | "black" | "draw",
        moveCount: body.moveCount as number,
        difficulty: (body.difficulty as string) || "standard",
        timeControl: (body.timeControl as string) || "none",
        mode: (body.mode as string as "watch" | "play") || "watch",
        duration: (body.duration as number) || 0,
      };

      const isNew = submitGame(game);
      return reply.status(200).send({ ok: true, isNew });
    },
  );

  // GET /api/leaderboard — Ranked standings
  app.get(
    "/api/leaderboard",
    async (
      request: FastifyRequest<{
        Querystring: { difficulty?: string; mode?: string };
      }>,
      reply: FastifyReply,
    ) => {
      const { difficulty, mode } = request.query;

      // Validate optional filters
      if (difficulty && !VALID_DIFFICULTIES.has(difficulty) && difficulty !== "all") {
        return reply.status(400).send({ error: `Invalid difficulty filter: ${difficulty}` });
      }
      if (mode && !VALID_MODES.has(mode) && mode !== "all") {
        return reply.status(400).send({ error: `Invalid mode filter: ${mode}` });
      }

      const entries = getLeaderboard({ difficulty, mode });
      return reply.send({ entries, total: entries.reduce((sum, e) => sum + e.games, 0) / 2 });
    },
  );

  // GET /api/leaderboard/matchups — 5×5 grid
  app.get(
    "/api/leaderboard/matchups",
    async (
      request: FastifyRequest<{
        Querystring: { difficulty?: string; mode?: string };
      }>,
      reply: FastifyReply,
    ) => {
      const { difficulty, mode } = request.query;

      if (difficulty && !VALID_DIFFICULTIES.has(difficulty) && difficulty !== "all") {
        return reply.status(400).send({ error: `Invalid difficulty filter: ${difficulty}` });
      }
      if (mode && !VALID_MODES.has(mode) && mode !== "all") {
        return reply.status(400).send({ error: `Invalid mode filter: ${mode}` });
      }

      const matchups = getMatchups({ difficulty, mode });
      return reply.send({ matchups });
    },
  );

  // GET /api/games/recent — Recent games feed
  app.get(
    "/api/games/recent",
    async (
      request: FastifyRequest<{
        Querystring: { mode?: string; limit?: string };
      }>,
      reply: FastifyReply,
    ) => {
      const { mode, limit: limitStr } = request.query;

      if (mode && !VALID_MODES.has(mode) && mode !== "all") {
        return reply.status(400).send({ error: `Invalid mode filter: ${mode}` });
      }

      const limit = limitStr ? Math.min(Math.max(1, parseInt(limitStr, 10) || 20), 50) : 20;
      const games = getRecentGames({ mode: mode === "all" ? undefined : mode, limit });
      return reply.send({ games });
    },
  );

  // GET /api/leaderboard/:archetype/difficulties — Per-difficulty breakdown
  app.get(
    "/api/leaderboard/:archetype/difficulties",
    async (
      request: FastifyRequest<{
        Params: { archetype: string };
        Querystring: { mode?: string };
      }>,
      reply: FastifyReply,
    ) => {
      const { archetype } = request.params;
      const { mode } = request.query;
      const breakdown = getArchetypeByDifficulty(archetype, mode);
      return reply.send({ breakdown });
    },
  );
}

/** Stop the cleanup timer (for tests) */
export function stopCleanupTimer(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}
