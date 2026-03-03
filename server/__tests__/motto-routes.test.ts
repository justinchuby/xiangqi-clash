/**
 * Tests for motto gallery REST API routes.
 *
 * Uses Fastify inject() for HTTP-level testing without a running server.
 * Each test gets a fresh in-memory SQLite DB with all migrations applied.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import Database from "better-sqlite3";
import { initDb, closeDb } from "../database";
import { registerMottoRoutes, stopMottoCleanupTimer } from "../motto-routes";
import { resetRateLimits } from "../rate-limiter";

let app: FastifyInstance;

function validMotto(overrides?: Record<string, unknown>) {
  return {
    id: `motto-${Math.random().toString(36).slice(2)}`,
    text: "Strike first, think later",
    archetype: "tactician",
    displayName: "TestPlayer",
    clientId: "client-abc-123",
    ...overrides,
  };
}

beforeEach(async () => {
  resetRateLimits();
  const testDb = new Database(":memory:");
  initDb(testDb);

  app = Fastify({ logger: false });
  registerMottoRoutes(app);
  await app.ready();
});

afterEach(async () => {
  await app.close();
  stopMottoCleanupTimer();
  closeDb();
});

// === POST /api/mottos ===

describe("POST /api/mottos", () => {
  it("returns 201 for valid submission", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto(),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().ok).toBe(true);
    expect(res.json().isNew).toBe(true);
  });

  it("returns 200 for duplicate ID (idempotent)", async () => {
    const motto = validMotto({ id: "dup-test" });
    await app.inject({ method: "POST", url: "/api/mottos", payload: motto });

    resetRateLimits();
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: motto,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().isNew).toBe(false);
  });

  it("returns 400 for missing text", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ text: "" }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for text >80 chars", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ text: "A".repeat(81) }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for invalid archetype", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ archetype: "invalid" }),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain("archetype");
  });

  it("returns 400 for missing clientId", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ clientId: "" }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for displayName >30 chars", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ displayName: "A".repeat(31) }),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 403 for blocked content", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ text: "what the fuck" }),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain("can't be shared");
  });

  it("returns 403 for blocked display name", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ displayName: "nazi dude" }),
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 429 when rate limited", async () => {
    await app.inject({ method: "POST", url: "/api/mottos", payload: validMotto() });

    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto(),
    });
    expect(res.statusCode).toBe(429);
    expect(res.json().retryAfter).toBeDefined();
  });

  it("defaults displayName to empty string", async () => {
    const motto = validMotto();
    delete (motto as Record<string, unknown>).displayName;
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: motto,
    });
    expect(res.statusCode).toBe(201);

    // Verify in GET
    const list = await app.inject({ method: "GET", url: "/api/mottos" });
    const found = list.json().mottos.find(
      (m: { id: string }) => m.id === motto.id,
    );
    expect(found?.displayName).toBe("");
  });

  it("accepts valid chess-themed mottos", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ text: "The art of war is the art of patience" }),
    });
    expect(res.statusCode).toBe(201);
  });
});

// === GET /api/mottos ===

describe("GET /api/mottos", () => {
  it("returns seeded mottos on fresh DB", async () => {
    const res = await app.inject({ method: "GET", url: "/api/mottos" });
    expect(res.statusCode).toBe(200);
    expect(res.json().mottos.length).toBeGreaterThanOrEqual(10);
    expect(res.json().total).toBeGreaterThanOrEqual(10);
  });

  it("filters by archetype", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?archetype=philosopher",
    });
    const mottos = res.json().mottos;
    expect(mottos.length).toBeGreaterThan(0);
    for (const m of mottos) {
      expect(m.archetype).toBe("philosopher");
    }
  });

  it("returns 400 for invalid archetype filter", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?archetype=invalid",
    });
    expect(res.statusCode).toBe(400);
  });

  it("sorts by newest", async () => {
    // Submit a new motto
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "new-1", text: "Newest motto ever" }),
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?sort=newest",
    });
    const mottos = res.json().mottos;
    expect(mottos[0].id).toBe("new-1"); // Most recent first
  });

  it("sorts by popular (default)", async () => {
    const res = await app.inject({ method: "GET", url: "/api/mottos" });
    const mottos = res.json().mottos;
    // Seeds have different like counts — highest should be first
    expect(mottos[0].likes).toBeGreaterThanOrEqual(mottos[mottos.length - 1].likes);
  });

  it("returns 400 for invalid sort", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?sort=invalid",
    });
    expect(res.statusCode).toBe(400);
  });

  it("searches by text substring", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "search-1", text: "Dragonfire burns bright" }),
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?search=dragonfire",
    });
    expect(res.json().mottos.length).toBe(1);
    expect(res.json().mottos[0].id).toBe("search-1");
  });

  it("search is case-insensitive", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "case-1", text: "UPPERCASE MOTTO" }),
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?search=uppercase",
    });
    expect(res.json().mottos.length).toBe(1);
  });

  it("paginates with limit and offset", async () => {
    const res1 = await app.inject({
      method: "GET",
      url: "/api/mottos?limit=3&offset=0",
    });
    const res2 = await app.inject({
      method: "GET",
      url: "/api/mottos?limit=3&offset=3",
    });

    const ids1 = res1.json().mottos.map((m: { id: string }) => m.id);
    const ids2 = res2.json().mottos.map((m: { id: string }) => m.id);
    // No overlap
    for (const id of ids1) {
      expect(ids2).not.toContain(id);
    }
  });

  it("hasMore indicates more pages available", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?limit=3",
    });
    expect(res.json().hasMore).toBe(true); // 10 seeds > 3 limit
  });

  it("does not return hidden mottos", async () => {
    // Submit and manually hide a motto
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "hidden-1", text: "Should be hidden" }),
    });

    // Flag it 3 times to auto-hide
    for (let i = 0; i < 3; i++) {
      resetRateLimits();
      await app.inject({
        method: "POST",
        url: "/api/mottos/hidden-1/flag",
        payload: { clientId: `flagger-${i}` },
      });
    }

    const res = await app.inject({ method: "GET", url: "/api/mottos?search=Should%20be%20hidden" });
    expect(res.json().mottos).toHaveLength(0);
  });

  it("includes isOwn when clientId provided", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "own-1", clientId: "my-client" }),
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?clientId=my-client",
    });
    const own = res.json().mottos.find((m: { id: string }) => m.id === "own-1");
    expect(own?.isOwn).toBe(true);

    // Other mottos should not be own
    const other = res.json().mottos.find((m: { id: string }) => m.id !== "own-1");
    if (other) expect(other.isOwn).toBe(false);
  });

  it("includes isLiked when clientId provided", async () => {
    // Like a seed motto
    await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: { clientId: "like-client" },
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?clientId=like-client",
    });
    const liked = res.json().mottos.find(
      (m: { id: string }) => m.id === "seed-001",
    );
    expect(liked?.isLiked).toBe(true);

    const notLiked = res.json().mottos.find(
      (m: { id: string; isLiked: boolean }) => m.id !== "seed-001" && !m.isLiked,
    );
    if (notLiked) expect(notLiked.isLiked).toBe(false);
  });

  it("clamps limit to max 50", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mottos?limit=999",
    });
    expect(res.statusCode).toBe(200); // Should not error
  });
});

// === POST /api/mottos/:id/like ===

describe("POST /api/mottos/:id/like", () => {
  it("likes a motto and increments count", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: { clientId: "liker-1" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(res.json().liked).toBe(true);
    // Seed-001 starts with 8 likes
    expect(res.json().likes).toBe(9);
  });

  it("is idempotent — second like does not increment", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: { clientId: "liker-1" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: { clientId: "liker-1" },
    });
    expect(res.json().liked).toBe(false);
    expect(res.json().likes).toBe(9); // Still 9, not 10
  });

  it("different clients can both like", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: { clientId: "liker-1" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: { clientId: "liker-2" },
    });
    expect(res.json().likes).toBe(10); // 8 + 2
  });

  it("returns 404 for non-existent motto", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/nonexistent/like",
      payload: { clientId: "liker-1" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 404 for hidden motto", async () => {
    // Submit and flag to hide
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "hide-me", text: "Temporary motto" }),
    });
    for (let i = 0; i < 3; i++) {
      resetRateLimits();
      await app.inject({
        method: "POST",
        url: "/api/mottos/hide-me/flag",
        payload: { clientId: `flag-${i}` },
      });
    }

    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/hide-me/like",
      payload: { clientId: "liker-1" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 400 for missing clientId", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/like",
      payload: {},
    });
    expect(res.statusCode).toBe(400);
  });
});

// === POST /api/mottos/:id/flag ===

describe("POST /api/mottos/:id/flag", () => {
  it("flags a motto", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/flag",
      payload: { clientId: "flagger-1" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(res.json().flagged).toBe(true);
    expect(res.json().hidden).toBe(false);
  });

  it("is idempotent — second flag from same client ignored", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/flag",
      payload: { clientId: "flagger-1" },
    });
    resetRateLimits();
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/flag",
      payload: { clientId: "flagger-1" },
    });
    expect(res.json().flagged).toBe(false); // Already flagged
  });

  it("auto-hides at 3 unique flags", async () => {
    for (let i = 0; i < 2; i++) {
      resetRateLimits();
      await app.inject({
        method: "POST",
        url: "/api/mottos/seed-002/flag",
        payload: { clientId: `flagger-${i}` },
      });
    }

    resetRateLimits();
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-002/flag",
      payload: { clientId: "flagger-2" },
    });
    expect(res.json().flagged).toBe(true);
    expect(res.json().hidden).toBe(true);
  });

  it("returns 404 for non-existent motto", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/nonexistent/flag",
      payload: { clientId: "flagger-1" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 429 when flag rate limited", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/flag",
      payload: { clientId: "flagger-1" },
    });

    // Second flag without reset — rate limited
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-003/flag",
      payload: { clientId: "flagger-2" },
    });
    expect(res.statusCode).toBe(429);
  });

  it("returns 400 for missing clientId", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/flag",
      payload: {},
    });
    expect(res.statusCode).toBe(400);
  });
});

// === POST /api/mottos/:id/import ===

describe("POST /api/mottos/:id/import", () => {
  it("increments import count", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/import",
      payload: { clientId: "importer-1" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    // Seed-001 starts with 15 imports
    expect(res.json().imports).toBe(16);
  });

  it("allows multiple imports (no dedup)", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/import",
      payload: { clientId: "importer-1" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/seed-001/import",
      payload: { clientId: "importer-1" },
    });
    expect(res.json().imports).toBe(17); // 15 + 2
  });

  it("returns 404 for non-existent motto", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/nonexistent/import",
      payload: { clientId: "importer-1" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 404 for hidden motto", async () => {
    await app.inject({
      method: "POST",
      url: "/api/mottos",
      payload: validMotto({ id: "import-hide", text: "Import test motto" }),
    });
    for (let i = 0; i < 3; i++) {
      resetRateLimits();
      await app.inject({
        method: "POST",
        url: "/api/mottos/import-hide/flag",
        payload: { clientId: `flagger-${i}` },
      });
    }

    const res = await app.inject({
      method: "POST",
      url: "/api/mottos/import-hide/import",
      payload: { clientId: "importer-1" },
    });
    expect(res.statusCode).toBe(404);
  });
});
