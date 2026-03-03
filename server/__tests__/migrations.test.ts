/**
 * Tests for schema versioning — migration runner.
 *
 * Verifies: fresh DB, existing Phase 12 DB, version tracking,
 * idempotent runs, and seed data.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Database from "better-sqlite3";
import {
  runAllMigrations,
  getSchemaVersion,
  MIGRATIONS,
  SEED_MOTTOS,
} from "../migrations";

let db: Database.Database;

beforeEach(() => {
  db = new Database(":memory:");
});

afterEach(() => {
  db.close();
});

describe("migration runner", () => {
  it("creates schema_meta table on fresh DB", () => {
    runAllMigrations(db);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schema_meta'")
      .all();
    expect(tables).toHaveLength(1);
  });

  it("sets schema version to latest after fresh run", () => {
    runAllMigrations(db);
    const latest = MIGRATIONS[MIGRATIONS.length - 1].version;
    expect(getSchemaVersion(db)).toBe(latest);
  });

  it("creates all Phase 12 tables (migration v1)", () => {
    runAllMigrations(db);
    const games = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='games'")
      .all();
    const leaderboard = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='leaderboard'")
      .all();
    expect(games).toHaveLength(1);
    expect(leaderboard).toHaveLength(1);
  });

  it("creates Phase 13 tables (migration v2)", () => {
    runAllMigrations(db);
    const mottos = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mottos'")
      .all();
    const interactions = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='motto_interactions'")
      .all();
    expect(mottos).toHaveLength(1);
    expect(interactions).toHaveLength(1);
  });

  it("seeds 10 mottos across all 5 archetypes", () => {
    runAllMigrations(db);
    const rows = db
      .prepare("SELECT * FROM mottos WHERE client_id = 'system'")
      .all() as Array<{ archetype: string }>;
    expect(rows).toHaveLength(SEED_MOTTOS.length);

    // Verify all 5 archetypes have seeds
    const archetypes = new Set(rows.map((r) => r.archetype));
    expect(archetypes.size).toBe(5);
    expect(archetypes).toContain("philosopher");
    expect(archetypes).toContain("tactician");
    expect(archetypes).toContain("scholar");
    expect(archetypes).toContain("trickster");
    expect(archetypes).toContain("general");
  });

  it("runs idempotently — second run does not re-apply", () => {
    runAllMigrations(db);
    const versionBefore = getSchemaVersion(db);

    // Run again
    runAllMigrations(db);
    const versionAfter = getSchemaVersion(db);
    expect(versionAfter).toBe(versionBefore);

    // Seed mottos not duplicated
    const seeds = db
      .prepare("SELECT COUNT(*) as cnt FROM mottos WHERE client_id = 'system'")
      .get() as { cnt: number };
    expect(seeds.cnt).toBe(SEED_MOTTOS.length);
  });

  it("handles existing Phase 12 DB (no schema_meta)", () => {
    // Simulate Phase 12: create tables with full schema but no schema_meta
    db.exec(`
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        red_archetype TEXT NOT NULL,
        black_archetype TEXT NOT NULL,
        winner TEXT NOT NULL CHECK(winner IN ('red', 'black', 'draw')),
        move_count INTEGER NOT NULL,
        difficulty TEXT NOT NULL DEFAULT 'standard',
        time_control TEXT NOT NULL DEFAULT 'none',
        mode TEXT NOT NULL DEFAULT 'watch' CHECK(mode IN ('watch', 'play')),
        duration INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS leaderboard (
        archetype TEXT NOT NULL,
        opponent TEXT NOT NULL,
        difficulty TEXT NOT NULL DEFAULT 'all',
        mode TEXT NOT NULL DEFAULT 'all',
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (archetype, opponent, difficulty, mode)
      );
      CREATE INDEX IF NOT EXISTS idx_games_created_at ON games(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_games_mode ON games(mode);
    `);

    // Insert a game to prove data persists
    db.prepare("INSERT INTO games (id, red_archetype, black_archetype, winner, move_count) VALUES ('test-1', 'philosopher', 'tactician', 'red', 30)").run();

    // Run migrations — should detect v0, run all
    runAllMigrations(db);

    expect(getSchemaVersion(db)).toBe(2);
    // Phase 12 data preserved
    const game = db.prepare("SELECT * FROM games WHERE id = 'test-1'").get();
    expect(game).toBeDefined();
    // Phase 13 tables created
    const mottos = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mottos'")
      .all();
    expect(mottos).toHaveLength(1);
  });

  it("only runs pending migrations on partially-migrated DB", () => {
    // Run only v1
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    MIGRATIONS[0].up(db);
    db.prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('schema_version', '1')").run();

    expect(getSchemaVersion(db)).toBe(1);

    // Now run all — should only apply v2
    runAllMigrations(db);
    expect(getSchemaVersion(db)).toBe(2);

    // v2 tables exist
    const mottos = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mottos'")
      .all();
    expect(mottos).toHaveLength(1);
  });

  it("creates all required indexes", () => {
    runAllMigrations(db);
    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'")
      .all() as Array<{ name: string }>;
    const names = indexes.map((i) => i.name);

    // Phase 12 indexes
    expect(names).toContain("idx_games_created_at");
    expect(names).toContain("idx_games_mode");

    // Phase 13 indexes
    expect(names).toContain("idx_mottos_archetype");
    expect(names).toContain("idx_mottos_created_at");
    expect(names).toContain("idx_mottos_likes");
    expect(names).toContain("idx_mottos_hidden");
  });
});

describe("getSchemaVersion", () => {
  it("returns 0 for fresh DB without schema_meta", () => {
    expect(getSchemaVersion(db)).toBe(0);
  });

  it("returns correct version after migrations", () => {
    runAllMigrations(db);
    expect(getSchemaVersion(db)).toBe(2);
  });
});
