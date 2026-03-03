/**
 * Schema versioning — migration runner for SQLite database.
 *
 * Tracks schema version in `schema_meta` table. Runs pending migrations
 * in order on server startup. Forward-only (no down migrations).
 *
 * Phase 13 — Motto Gallery (addresses Phase 12 SC 25 deferral).
 */

import type Database from "better-sqlite3";

export interface Migration {
  version: number;
  description: string;
  up: (db: Database.Database) => void;
}

/** Seed mottos for gallery — 2 per archetype, 10 total */
export const SEED_MOTTOS = [
  { id: "seed-001", text: "Patience reveals all weaknesses", archetype: "philosopher", likes: 8, imports: 15 },
  { id: "seed-002", text: "Every position has a truth", archetype: "philosopher", likes: 6, imports: 10 },
  { id: "seed-003", text: "Strike like lightning, vanish like shadow", archetype: "tactician", likes: 12, imports: 20 },
  { id: "seed-004", text: "Strike first, ask questions never", archetype: "tactician", likes: 9, imports: 14 },
  { id: "seed-005", text: "Study the past, master the future", archetype: "scholar", likes: 7, imports: 11 },
  { id: "seed-006", text: "Control the center, control the game", archetype: "scholar", likes: 10, imports: 18 },
  { id: "seed-007", text: "Every piece has a secret ambition", archetype: "trickster", likes: 11, imports: 16 },
  { id: "seed-008", text: "Chaos is a ladder to victory", archetype: "trickster", likes: 8, imports: 13 },
  { id: "seed-009", text: "No retreat, no surrender", archetype: "general", likes: 9, imports: 17 },
  { id: "seed-010", text: "Adapt. Overcome. Checkmate.", archetype: "general", likes: 10, imports: 15 },
];

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    description: "Phase 12 baseline — games + leaderboard tables",
    up: (db) => {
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
    },
  },
  {
    version: 2,
    description: "Phase 13 motto gallery — mottos + interactions tables",
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS mottos (
          id TEXT PRIMARY KEY,
          text TEXT NOT NULL,
          archetype TEXT NOT NULL,
          display_name TEXT DEFAULT '',
          imports INTEGER DEFAULT 0,
          likes INTEGER DEFAULT 0,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()),
          flag_count INTEGER DEFAULT 0,
          hidden INTEGER DEFAULT 0,
          client_id TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_mottos_archetype ON mottos(archetype);
        CREATE INDEX IF NOT EXISTS idx_mottos_created_at ON mottos(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_mottos_likes ON mottos(likes DESC);
        CREATE INDEX IF NOT EXISTS idx_mottos_hidden ON mottos(hidden);

        CREATE TABLE IF NOT EXISTS motto_interactions (
          motto_id TEXT NOT NULL REFERENCES mottos(id),
          client_id TEXT NOT NULL,
          interaction TEXT NOT NULL CHECK (interaction IN ('like', 'flag')),
          created_at INTEGER NOT NULL DEFAULT (unixepoch()),
          PRIMARY KEY (motto_id, client_id, interaction)
        );
      `);

      // Seed gallery with curated mottos
      const insert = db.prepare(`
        INSERT OR IGNORE INTO mottos (id, text, archetype, display_name, client_id, likes, imports)
        VALUES (@id, @text, @archetype, 'Xiangqi Clash', 'system', @likes, @imports)
      `);
      for (const motto of SEED_MOTTOS) {
        insert.run(motto);
      }
    },
  },
];

/**
 * Run all pending migrations. Creates schema_meta if needed.
 * Each migration is wrapped in a transaction for atomicity.
 */
export function runAllMigrations(db: Database.Database): void {
  // Create version tracking table
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const currentVersion = getSchemaVersion(db);

  for (const migration of MIGRATIONS) {
    if (migration.version > currentVersion) {
      const runMigration = db.transaction(() => {
        migration.up(db);
        db.prepare(
          "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('schema_version', @version)",
        ).run({ version: String(migration.version) });
      });
      runMigration();
    }
  }
}

/** Get current schema version (0 if no migrations have run) */
export function getSchemaVersion(db: Database.Database): number {
  try {
    const row = db
      .prepare("SELECT value FROM schema_meta WHERE key = 'schema_version'")
      .get() as { value: string } | undefined;
    return row ? parseInt(row.value, 10) : 0;
  } catch {
    return 0;
  }
}
