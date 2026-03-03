/**
 * REST API routes for the motto gallery.
 *
 * POST /api/mottos           — Submit a motto
 * GET  /api/mottos           — Browse gallery (filter, sort, search, paginate)
 * POST /api/mottos/:id/like  — Like a motto
 * POST /api/mottos/:id/flag  — Flag a motto
 * POST /api/mottos/:id/import — Track import
 *
 * Phase 13 — Motto Gallery.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import {
  submitMotto,
  getMottos,
  likeMotto,
  flagMotto,
  importMotto,
  type MottoSubmission,
} from "./database.js";
import { isMottoAllowed, isDisplayNameAllowed } from "./motto-moderation.js";
import { checkRateLimit, cleanupRateLimits } from "./rate-limiter.js";

const VALID_ARCHETYPES = new Set([
  "philosopher",
  "tactician",
  "scholar",
  "trickster",
  "general",
]);

const VALID_SORTS = new Set(["newest", "popular", "hot"]);

/** Rate limit intervals */
const MOTTO_SUBMIT_INTERVAL_MS = 60_000; // 1 per 60s for motto submission
const FLAG_INTERVAL_MS = 60_000; // 1 per 60s for flagging

// Cleanup timer for motto rate limits
let mottoCleanupTimer: ReturnType<typeof setInterval> | null = null;

/** Validate a motto submission body. Returns error message or null. */
function validateMottoSubmission(body: unknown): string | null {
  if (!body || typeof body !== "object") return "Request body must be an object";
  const b = body as Record<string, unknown>;

  if (typeof b.id !== "string" || b.id.length === 0 || b.id.length > 100)
    return "id must be a non-empty string (max 100 chars)";
  if (typeof b.text !== "string" || b.text.length < 1 || b.text.length > 80)
    return "text must be 1-80 characters";
  if (typeof b.archetype !== "string" || !VALID_ARCHETYPES.has(b.archetype))
    return `archetype must be one of: ${[...VALID_ARCHETYPES].join(", ")}`;
  if (typeof b.clientId !== "string" || b.clientId.length === 0 || b.clientId.length > 100)
    return "clientId must be a non-empty string (max 100 chars)";

  // displayName is optional
  if (b.displayName !== undefined) {
    if (typeof b.displayName !== "string" || b.displayName.length > 30)
      return "displayName must be a string (max 30 chars)";
  }

  return null;
}

/** Register all motto gallery REST routes on a Fastify instance */
export function registerMottoRoutes(app: FastifyInstance): void {
  // Start cleanup timer for motto/flag rate limits
  if (!mottoCleanupTimer) {
    mottoCleanupTimer = setInterval(
      () => cleanupRateLimits(FLAG_INTERVAL_MS),
      120_000,
    );
    if (mottoCleanupTimer.unref) mottoCleanupTimer.unref();
  }

  // POST /api/mottos — Submit a motto
  app.post(
    "/api/mottos",
    async (
      request: FastifyRequest<{ Body: unknown }>,
      reply: FastifyReply,
    ) => {
      // Rate limit
      const ip = request.ip || "unknown";
      if (!checkRateLimit(`motto:${ip}`, MOTTO_SUBMIT_INTERVAL_MS)) {
        return reply
          .status(429)
          .send({ error: "Too many requests. Please wait before sharing another motto.", retryAfter: 60 });
      }

      // Validate
      const error = validateMottoSubmission(request.body);
      if (error) {
        return reply.status(400).send({ error });
      }

      const body = request.body as Record<string, unknown>;

      // Content moderation — text
      const textCheck = isMottoAllowed(body.text as string);
      if (!textCheck.allowed) {
        return reply.status(403).send({ error: textCheck.reason });
      }

      // Content moderation — display name
      const displayName = (body.displayName as string) || "";
      const nameCheck = isDisplayNameAllowed(displayName);
      if (!nameCheck.allowed) {
        return reply.status(403).send({ error: nameCheck.reason });
      }

      const motto: MottoSubmission = {
        id: body.id as string,
        text: body.text as string,
        archetype: body.archetype as string,
        displayName,
        clientId: body.clientId as string,
      };

      const isNew = submitMotto(motto);
      return reply.status(isNew ? 201 : 200).send({ ok: true, isNew });
    },
  );

  // GET /api/mottos — Browse gallery
  app.get(
    "/api/mottos",
    async (
      request: FastifyRequest<{
        Querystring: {
          archetype?: string;
          sort?: string;
          search?: string;
          limit?: string;
          offset?: string;
          clientId?: string;
        };
      }>,
      reply: FastifyReply,
    ) => {
      const { archetype, sort, search, limit: limitStr, offset: offsetStr, clientId } =
        request.query;

      // Validate optional filters
      if (archetype && !VALID_ARCHETYPES.has(archetype)) {
        return reply
          .status(400)
          .send({ error: `Invalid archetype: ${archetype}` });
      }
      if (sort && !VALID_SORTS.has(sort)) {
        return reply
          .status(400)
          .send({ error: `Invalid sort: ${sort}. Must be one of: newest, popular, hot` });
      }

      const limit = limitStr
        ? Math.min(Math.max(1, parseInt(limitStr, 10) || 20), 50)
        : 20;
      const offset = offsetStr
        ? Math.max(0, parseInt(offsetStr, 10) || 0)
        : 0;

      const result = getMottos({
        archetype,
        sort,
        search,
        limit,
        offset,
        clientId,
      });

      return reply.send(result);
    },
  );

  // POST /api/mottos/:id/like — Like a motto
  app.post(
    "/api/mottos/:id/like",
    async (
      request: FastifyRequest<{
        Params: { id: string };
        Body: unknown;
      }>,
      reply: FastifyReply,
    ) => {
      const { id } = request.params;
      const body = request.body as Record<string, unknown> | null;

      if (!body || typeof body.clientId !== "string" || body.clientId.length === 0) {
        return reply.status(400).send({ error: "clientId is required" });
      }

      const result = likeMotto(id, body.clientId as string);
      if (!result) {
        return reply.status(404).send({ error: "Motto not found" });
      }

      return reply.send({ ok: true, liked: result.liked, likes: result.likes });
    },
  );

  // POST /api/mottos/:id/flag — Flag a motto
  app.post(
    "/api/mottos/:id/flag",
    async (
      request: FastifyRequest<{
        Params: { id: string };
        Body: unknown;
      }>,
      reply: FastifyReply,
    ) => {
      const { id } = request.params;
      const body = request.body as Record<string, unknown> | null;

      if (!body || typeof body.clientId !== "string" || body.clientId.length === 0) {
        return reply.status(400).send({ error: "clientId is required" });
      }

      // Rate limit flags
      const ip = request.ip || "unknown";
      if (!checkRateLimit(`flag:${ip}`, FLAG_INTERVAL_MS)) {
        return reply
          .status(429)
          .send({ error: "Too many flag requests. Please wait.", retryAfter: 60 });
      }

      const result = flagMotto(id, body.clientId as string);
      if (!result) {
        return reply.status(404).send({ error: "Motto not found" });
      }

      return reply.send({ ok: true, flagged: result.flagged, hidden: result.hidden });
    },
  );

  // POST /api/mottos/:id/import — Track import
  app.post(
    "/api/mottos/:id/import",
    async (
      request: FastifyRequest<{
        Params: { id: string };
        Body: unknown;
      }>,
      reply: FastifyReply,
    ) => {
      const { id } = request.params;

      const result = importMotto(id);
      if (!result) {
        return reply.status(404).send({ error: "Motto not found" });
      }

      return reply.send({ ok: true, imports: result.imports });
    },
  );
}

/** Stop the motto cleanup timer (for tests) */
export function stopMottoCleanupTimer(): void {
  if (mottoCleanupTimer) {
    clearInterval(mottoCleanupTimer);
    mottoCleanupTimer = null;
  }
}
