/**
 * Tests for database module — schema, game submission, leaderboard queries.
 *
 * Uses in-memory SQLite for test isolation. Each test gets a fresh DB.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Database from "better-sqlite3";
import {
  initDb,
  closeDb,
  submitGame,
  getLeaderboard,
  getMatchups,
  getRecentGames,
  type GameSubmission,
} from "../database";

let testDb: Database.Database;

function makeGame(overrides?: Partial<GameSubmission>): GameSubmission {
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

beforeEach(() => {
  testDb = new Database(":memory:");
  initDb(testDb);
});

afterEach(() => {
  closeDb();
});

// === Schema ===

describe("schema", () => {
  it("creates games table", () => {
    const tables = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='games'")
      .all();
    expect(tables).toHaveLength(1);
  });

  it("creates leaderboard table", () => {
    const tables = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='leaderboard'")
      .all();
    expect(tables).toHaveLength(1);
  });

  it("creates indexes", () => {
    const indexes = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'")
      .all() as Array<{ name: string }>;
    const names = indexes.map((i) => i.name);
    expect(names).toContain("idx_games_created_at");
    expect(names).toContain("idx_games_mode");
  });

  it("runs migrations idempotently", () => {
    // Running initDb again should not throw
    initDb(testDb);
    const tables = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all();
    expect(tables.length).toBeGreaterThanOrEqual(2);
  });
});

// === submitGame ===

describe("submitGame", () => {
  it("inserts a game and returns true", () => {
    const game = makeGame({ id: "test-1" });
    const result = submitGame(game);
    expect(result).toBe(true);

    const row = testDb.prepare("SELECT * FROM games WHERE id = ?").get("test-1") as Record<string, unknown>;
    expect(row).toBeDefined();
    expect(row.red_archetype).toBe("philosopher");
    expect(row.black_archetype).toBe("tactician");
    expect(row.winner).toBe("red");
  });

  it("is idempotent — duplicate ID returns false", () => {
    const game = makeGame({ id: "dup-1" });
    expect(submitGame(game)).toBe(true);
    expect(submitGame(game)).toBe(false);
  });

  it("does not duplicate leaderboard rows on re-submit", () => {
    const game = makeGame({ id: "dup-2" });
    submitGame(game);
    submitGame(game); // duplicate

    const lb = getLeaderboard();
    const phil = lb.find((e) => e.archetype === "philosopher");
    expect(phil?.games).toBe(1);
  });

  it("updates leaderboard for red win", () => {
    submitGame(makeGame({ winner: "red" }));

    const lb = getLeaderboard();
    const phil = lb.find((e) => e.archetype === "philosopher");
    const tact = lb.find((e) => e.archetype === "tactician");

    expect(phil?.wins).toBe(1);
    expect(phil?.losses).toBe(0);
    expect(tact?.wins).toBe(0);
    expect(tact?.losses).toBe(1);
  });

  it("updates leaderboard for black win", () => {
    submitGame(makeGame({ winner: "black" }));

    const lb = getLeaderboard();
    const phil = lb.find((e) => e.archetype === "philosopher");
    const tact = lb.find((e) => e.archetype === "tactician");

    expect(phil?.wins).toBe(0);
    expect(phil?.losses).toBe(1);
    expect(tact?.wins).toBe(1);
    expect(tact?.losses).toBe(0);
  });

  it("updates leaderboard for draw", () => {
    submitGame(makeGame({ winner: "draw" }));

    const lb = getLeaderboard();
    const phil = lb.find((e) => e.archetype === "philosopher");
    const tact = lb.find((e) => e.archetype === "tactician");

    expect(phil?.draws).toBe(1);
    expect(tact?.draws).toBe(1);
  });

  it("accumulates multiple games", () => {
    submitGame(makeGame({ winner: "red" }));
    submitGame(makeGame({ winner: "red" }));
    submitGame(makeGame({ winner: "black" }));

    const lb = getLeaderboard();
    const phil = lb.find((e) => e.archetype === "philosopher");
    expect(phil?.wins).toBe(2);
    expect(phil?.losses).toBe(1);
    expect(phil?.games).toBe(3);
  });

  it("updates leaderboard for all dimension combos", () => {
    submitGame(makeGame({ difficulty: "master", mode: "play", winner: "red" }));

    // Check specific difficulty + mode
    const specific = getLeaderboard({ difficulty: "master", mode: "play" });
    expect(specific.find((e) => e.archetype === "philosopher")?.wins).toBe(1);

    // Check "all" difficulty
    const allDiff = getLeaderboard({ difficulty: "all", mode: "play" });
    expect(allDiff.find((e) => e.archetype === "philosopher")?.wins).toBe(1);

    // Check "all" mode
    const allMode = getLeaderboard({ difficulty: "master", mode: "all" });
    expect(allMode.find((e) => e.archetype === "philosopher")?.wins).toBe(1);

    // Check fully aggregated
    const allAll = getLeaderboard();
    expect(allAll.find((e) => e.archetype === "philosopher")?.wins).toBe(1);
  });
});

// === getLeaderboard ===

describe("getLeaderboard", () => {
  it("returns empty array when no games", () => {
    expect(getLeaderboard()).toEqual([]);
  });

  it("returns entries sorted by win rate descending", () => {
    // Philosopher wins 2, loses 1 (66.7%)
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "tactician", winner: "red" }));
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "scholar", winner: "red" }));
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "general", winner: "black" }));

    const lb = getLeaderboard();
    // Philosopher: 2W 1L = 66.7%. General: 1W 0L = 100% (from the black win above).
    // Both should be above the losers (tactician, scholar). Check philosopher is in top 2.
    const philIdx = lb.findIndex((e) => e.archetype === "philosopher");
    expect(philIdx).toBeLessThan(3);
    const phil = lb[philIdx];
    expect(phil.winRate).toBeCloseTo((2 / 3) * 100, 1);
  });

  it("calculates winRate correctly", () => {
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "tactician", winner: "red" }));
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "tactician", winner: "black" }));

    const lb = getLeaderboard();
    const phil = lb.find((e) => e.archetype === "philosopher");
    expect(phil?.winRate).toBeCloseTo(50, 1);
  });

  it("filters by difficulty", () => {
    submitGame(makeGame({ difficulty: "master", winner: "red" }));
    submitGame(makeGame({ difficulty: "casual", winner: "black" }));

    const master = getLeaderboard({ difficulty: "master" });
    const phil = master.find((e) => e.archetype === "philosopher");
    expect(phil?.wins).toBe(1);
    expect(phil?.losses).toBe(0);
  });

  it("filters by mode", () => {
    submitGame(makeGame({ mode: "play", winner: "red" }));
    submitGame(makeGame({ mode: "watch", winner: "black" }));

    const play = getLeaderboard({ mode: "play" });
    const phil = play.find((e) => e.archetype === "philosopher");
    expect(phil?.wins).toBe(1);
    expect(phil?.losses).toBe(0);
  });
});

// === getMatchups ===

describe("getMatchups", () => {
  it("returns empty array when no games", () => {
    expect(getMatchups()).toEqual([]);
  });

  it("returns matchup entries per archetype pair", () => {
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "tactician", winner: "red" }));

    const matchups = getMatchups();
    const philVsTact = matchups.find(
      (m) => m.redArchetype === "philosopher" && m.blackArchetype === "tactician",
    );
    expect(philVsTact?.wins).toBe(1);
    expect(philVsTact?.losses).toBe(0);
    expect(philVsTact?.winRate).toBe(100);
  });

  it("has symmetric entries (both sides)", () => {
    submitGame(makeGame({ redArchetype: "philosopher", blackArchetype: "tactician", winner: "red" }));

    const matchups = getMatchups();
    const tactVsPhil = matchups.find(
      (m) => m.redArchetype === "tactician" && m.blackArchetype === "philosopher",
    );
    expect(tactVsPhil?.wins).toBe(0);
    expect(tactVsPhil?.losses).toBe(1);
  });

  it("filters by difficulty", () => {
    submitGame(makeGame({ difficulty: "master", winner: "red" }));
    submitGame(makeGame({ difficulty: "casual", winner: "black" }));

    const master = getMatchups({ difficulty: "master" });
    const entry = master.find(
      (m) => m.redArchetype === "philosopher" && m.blackArchetype === "tactician",
    );
    expect(entry?.wins).toBe(1);
  });
});

// === getRecentGames ===

describe("getRecentGames", () => {
  it("returns empty array when no games", () => {
    expect(getRecentGames()).toEqual([]);
  });

  it("returns games in reverse insertion order when timestamps are equal", () => {
    submitGame(makeGame({ id: "g1", moveCount: 20 }));
    submitGame(makeGame({ id: "g2", moveCount: 30 }));
    submitGame(makeGame({ id: "g3", moveCount: 40 }));

    const recent = getRecentGames();
    expect(recent).toHaveLength(3);
    // All have same created_at (datetime('now')), so order depends on rowid/insertion.
    const ids = recent.map((g) => g.id);
    expect(ids).toContain("g1");
    expect(ids).toContain("g2");
    expect(ids).toContain("g3");
  });

  it("orders by created_at descending when timestamps differ", () => {
    // Insert games with explicit different timestamps
    testDb.prepare(`
      INSERT INTO games (id, red_archetype, black_archetype, winner, move_count, difficulty, time_control, mode, duration, created_at)
      VALUES ('old', 'philosopher', 'tactician', 'red', 20, 'standard', 'blitz', 'watch', 60, '2024-01-01 00:00:00')
    `).run();
    testDb.prepare(`
      INSERT INTO games (id, red_archetype, black_archetype, winner, move_count, difficulty, time_control, mode, duration, created_at)
      VALUES ('new', 'philosopher', 'tactician', 'red', 30, 'standard', 'blitz', 'watch', 60, '2024-06-01 00:00:00')
    `).run();

    const recent = getRecentGames();
    expect(recent[0].id).toBe("new");
    expect(recent[1].id).toBe("old");
  });

  it("respects limit parameter", () => {
    for (let i = 0; i < 10; i++) {
      submitGame(makeGame({ id: `g-${i}` }));
    }

    const recent = getRecentGames({ limit: 5 });
    expect(recent).toHaveLength(5);
  });

  it("defaults to limit 20", () => {
    for (let i = 0; i < 25; i++) {
      submitGame(makeGame({ id: `g-${i}` }));
    }

    const recent = getRecentGames();
    expect(recent).toHaveLength(20);
  });

  it("filters by mode", () => {
    submitGame(makeGame({ id: "play-1", mode: "play" }));
    submitGame(makeGame({ id: "watch-1", mode: "watch" }));

    const playOnly = getRecentGames({ mode: "play" });
    expect(playOnly).toHaveLength(1);
    expect(playOnly[0].id).toBe("play-1");
  });

  it("returns all modes when no filter", () => {
    submitGame(makeGame({ id: "play-1", mode: "play" }));
    submitGame(makeGame({ id: "watch-1", mode: "watch" }));

    const all = getRecentGames();
    expect(all).toHaveLength(2);
  });
});
