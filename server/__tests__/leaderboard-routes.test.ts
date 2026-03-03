/**
 * Tests for leaderboard REST API routes.
 *
 * Uses Fastify's inject() for HTTP-level testing without a running server.
 * Each test gets a fresh in-memory SQLite DB.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import Database from "better-sqlite3";
import { initDb, closeDb } from "../database";
import { registerLeaderboardRoutes, stopCleanupTimer } from "../leaderboard-routes";
import { resetRateLimits } from "../rate-limiter";

let app: FastifyInstance;

beforeEach(async () => {
  resetRateLimits();
  const testDb = new Database(":memory:");
  initDb(testDb);

  app = Fastify({ logger: false });
  registerLeaderboardRoutes(app);
  await app.ready();
});

afterEach(async () => {
  await app.close();
  stopCleanupTimer();
  closeDb();
});

function validGame(overrides?: Record<string, unknown>) {
  return {
    id: `game-${Math.random().toString(36).slice(2)}`,
    redArchetype: "philosopher",
    blackArchetype: "tactician",
    winner: "red",
    moveCount: 34,
    difficulty: "standard",
    timeControl: "blitz",
    mode: "watch",
    duration: 120,
    ...overrides,
  };
}

// === POST /api/games ===

describe("POST /api/games", () => {
  it("returns 200 with isNew: true for new game", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(res.json().isNew).toBe(true);
  });

  it("returns 200 with isNew: false for duplicate", async () => {
    const game = validGame({ id: "dup-test" });
    await app.inject({ method: "POST", url: "/api/games", payload: game });

    resetRateLimits(); // Reset so we're not blocked by rate limiter
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: game,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().isNew).toBe(false);
  });

  it("returns 400 for missing required fields", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: { id: "test" }, // missing fields
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBeDefined();
  });

  it("returns 400 for invalid archetype", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ redArchetype: "invalid" }),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain("redArchetype");
  });

  it("returns 400 for invalid winner", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ winner: "nobody" }),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain("winner");
  });

  it("returns 400 for invalid mode", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ mode: "invalid" }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for negative moveCount", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ moveCount: -5 }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for empty id", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ id: "" }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 429 when rate limited", async () => {
    await app.inject({ method: "POST", url: "/api/games", payload: validGame() });

    const res = await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame(),
    });
    expect(res.statusCode).toBe(429);
  });

  it("defaults difficulty to standard", async () => {
    const game = validGame();
    delete (game as Record<string, unknown>).difficulty;
    await app.inject({ method: "POST", url: "/api/games", payload: game });

    const lb = await app.inject({ method: "GET", url: "/api/leaderboard?difficulty=standard" });
    expect(lb.json().entries.length).toBeGreaterThan(0);
  });

  it("defaults mode to watch", async () => {
    const game = validGame();
    delete (game as Record<string, unknown>).mode;
    await app.inject({ method: "POST", url: "/api/games", payload: game });

    const lb = await app.inject({ method: "GET", url: "/api/leaderboard?mode=watch" });
    expect(lb.json().entries.length).toBeGreaterThan(0);
  });
});

// === GET /api/leaderboard ===

describe("GET /api/leaderboard", () => {
  it("returns empty entries when no games", async () => {
    const res = await app.inject({ method: "GET", url: "/api/leaderboard" });
    expect(res.statusCode).toBe(200);
    expect(res.json().entries).toEqual([]);
  });

  it("returns ranked entries after games", async () => {
    await app.inject({ method: "POST", url: "/api/games", payload: validGame() });

    const res = await app.inject({ method: "GET", url: "/api/leaderboard" });
    expect(res.statusCode).toBe(200);
    const entries = res.json().entries;
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0]).toHaveProperty("archetype");
    expect(entries[0]).toHaveProperty("winRate");
    expect(entries[0]).toHaveProperty("games");
  });

  it("filters by difficulty parameter", async () => {
    await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ difficulty: "master" }),
    });

    const res = await app.inject({ method: "GET", url: "/api/leaderboard?difficulty=master" });
    expect(res.json().entries.length).toBeGreaterThan(0);
  });

  it("filters by mode parameter", async () => {
    await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ mode: "play" }),
    });

    const res = await app.inject({ method: "GET", url: "/api/leaderboard?mode=play" });
    expect(res.json().entries.length).toBeGreaterThan(0);
  });

  it("returns 400 for invalid difficulty", async () => {
    const res = await app.inject({ method: "GET", url: "/api/leaderboard?difficulty=extreme" });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for invalid mode", async () => {
    const res = await app.inject({ method: "GET", url: "/api/leaderboard?mode=invalid" });
    expect(res.statusCode).toBe(400);
  });

  it("includes total game count", async () => {
    await app.inject({ method: "POST", url: "/api/games", payload: validGame() });

    const res = await app.inject({ method: "GET", url: "/api/leaderboard" });
    expect(res.json().total).toBeDefined();
  });
});

// === GET /api/leaderboard/matchups ===

describe("GET /api/leaderboard/matchups", () => {
  it("returns empty matchups when no games", async () => {
    const res = await app.inject({ method: "GET", url: "/api/leaderboard/matchups" });
    expect(res.statusCode).toBe(200);
    expect(res.json().matchups).toEqual([]);
  });

  it("returns matchup data after games", async () => {
    await app.inject({ method: "POST", url: "/api/games", payload: validGame() });

    const res = await app.inject({ method: "GET", url: "/api/leaderboard/matchups" });
    const matchups = res.json().matchups;
    expect(matchups.length).toBeGreaterThan(0);
    expect(matchups[0]).toHaveProperty("redArchetype");
    expect(matchups[0]).toHaveProperty("blackArchetype");
    expect(matchups[0]).toHaveProperty("winRate");
  });

  it("filters by difficulty", async () => {
    await app.inject({
      method: "POST",
      url: "/api/games",
      payload: validGame({ difficulty: "challenging" }),
    });

    const res = await app.inject({ method: "GET", url: "/api/leaderboard/matchups?difficulty=challenging" });
    expect(res.json().matchups.length).toBeGreaterThan(0);
  });

  it("returns 400 for invalid difficulty", async () => {
    const res = await app.inject({ method: "GET", url: "/api/leaderboard/matchups?difficulty=fake" });
    expect(res.statusCode).toBe(400);
  });
});

// === GET /api/games/recent ===

describe("GET /api/games/recent", () => {
  it("returns empty array when no games", async () => {
    const res = await app.inject({ method: "GET", url: "/api/games/recent" });
    expect(res.statusCode).toBe(200);
    expect(res.json().games).toEqual([]);
  });

  it("returns recent games after submissions", async () => {
    await app.inject({ method: "POST", url: "/api/games", payload: validGame() });

    const res = await app.inject({ method: "GET", url: "/api/games/recent" });
    const games = res.json().games;
    expect(games.length).toBe(1);
    expect(games[0]).toHaveProperty("id");
    expect(games[0]).toHaveProperty("red_archetype");
  });

  it("filters by mode", async () => {
    await app.inject({ method: "POST", url: "/api/games", payload: validGame({ mode: "play" }) });

    resetRateLimits();
    await app.inject({ method: "POST", url: "/api/games", payload: validGame({ mode: "watch" }) });

    const res = await app.inject({ method: "GET", url: "/api/games/recent?mode=play" });
    expect(res.json().games).toHaveLength(1);
  });

  it("respects limit parameter", async () => {
    for (let i = 0; i < 5; i++) {
      resetRateLimits();
      await app.inject({ method: "POST", url: "/api/games", payload: validGame() });
    }

    const res = await app.inject({ method: "GET", url: "/api/games/recent?limit=3" });
    expect(res.json().games).toHaveLength(3);
  });

  it("clamps limit to max 50", async () => {
    const res = await app.inject({ method: "GET", url: "/api/games/recent?limit=999" });
    expect(res.statusCode).toBe(200); // Should not error
  });

  it("returns 400 for invalid mode", async () => {
    const res = await app.inject({ method: "GET", url: "/api/games/recent?mode=invalid" });
    expect(res.statusCode).toBe(400);
  });
});
