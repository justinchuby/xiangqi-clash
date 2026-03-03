/**
 * Database module — SQLite setup, schema, and queries for leaderboard.
 *
 * Uses better-sqlite3 for synchronous, fast SQLite access.
 * WAL mode for concurrent reads during writes.
 * Two tables: `games` (raw submissions) + `leaderboard` (materialized aggregate).
 *
 * Phase 12 — Archetype Leaderboard.
 */

import Database from "better-sqlite3";
import path from "path";

// === Types ===

export interface GameSubmission {
  id: string;
  redArchetype: string;
  blackArchetype: string;
  winner: "red" | "black" | "draw";
  moveCount: number;
  difficulty: string;
  timeControl: string;
  mode: "watch" | "play";
  duration: number;
}

export interface LeaderboardEntry {
  archetype: string;
  wins: number;
  losses: number;
  draws: number;
  games: number;
  winRate: number;
}

export interface MatchupEntry {
  redArchetype: string;
  blackArchetype: string;
  wins: number;
  losses: number;
  draws: number;
  games: number;
  winRate: number;
}

export interface RecentGame {
  id: string;
  redArchetype: string;
  blackArchetype: string;
  winner: string;
  moveCount: number;
  difficulty: string;
  mode: string;
  duration: number;
  createdAt: string;
}

// === Database setup ===

const DB_PATH = path.join(
  process.env.DB_PATH || path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")),
  "xiangqi.db",
);

let db: Database.Database | null = null;

/** Get or create the database instance */
export function getDb(): Database.Database {
  if (db) return db;
  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  runMigrations(db);
  return db;
}

/** Initialize with a custom DB instance (for testing) */
export function initDb(customDb: Database.Database): void {
  db = customDb;
  runMigrations(db);
}

/** Close the database */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

// === Schema / Migrations ===

function runMigrations(database: Database.Database): void {
  database.exec(`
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
}

// === Queries ===

/** Submit a game result. Idempotent: duplicate ID returns false (already exists). */
export function submitGame(game: GameSubmission): boolean {
  const database = getDb();

  // Check for duplicate (idempotent)
  const existing = database
    .prepare("SELECT id FROM games WHERE id = ?")
    .get(game.id);
  if (existing) return false;

  const insertGame = database.prepare(`
    INSERT INTO games (id, red_archetype, black_archetype, winner, move_count, difficulty, time_control, mode, duration)
    VALUES (@id, @redArchetype, @blackArchetype, @winner, @moveCount, @difficulty, @timeControl, @mode, @duration)
  `);

  // Update leaderboard aggregates for all relevant dimension combos
  const upsertLeaderboard = database.prepare(`
    INSERT INTO leaderboard (archetype, opponent, difficulty, mode, wins, losses, draws)
    VALUES (@archetype, @opponent, @difficulty, @mode, @wins, @losses, @draws)
    ON CONFLICT(archetype, opponent, difficulty, mode)
    DO UPDATE SET
      wins = leaderboard.wins + @wins,
      losses = leaderboard.losses + @losses,
      draws = leaderboard.draws + @draws
  `);

  const transaction = database.transaction(() => {
    insertGame.run(game);

    // For each archetype in the game, update their leaderboard rows
    const pairs: Array<{ archetype: string; opponent: string; isWin: boolean; isDraw: boolean }> = [];

    if (game.winner === "draw") {
      pairs.push(
        { archetype: game.redArchetype, opponent: game.blackArchetype, isWin: false, isDraw: true },
        { archetype: game.blackArchetype, opponent: game.redArchetype, isWin: false, isDraw: true },
      );
    } else {
      const redWon = game.winner === "red";
      pairs.push(
        { archetype: game.redArchetype, opponent: game.blackArchetype, isWin: redWon, isDraw: false },
        { archetype: game.blackArchetype, opponent: game.redArchetype, isWin: !redWon, isDraw: false },
      );
    }

    for (const pair of pairs) {
      const w = pair.isWin ? 1 : 0;
      const l = !pair.isWin && !pair.isDraw ? 1 : 0;
      const d = pair.isDraw ? 1 : 0;

      // Update for specific difficulty + mode
      upsertLeaderboard.run({
        archetype: pair.archetype,
        opponent: pair.opponent,
        difficulty: game.difficulty,
        mode: game.mode,
        wins: w,
        losses: l,
        draws: d,
      });

      // Update for "all" difficulty + specific mode
      upsertLeaderboard.run({
        archetype: pair.archetype,
        opponent: pair.opponent,
        difficulty: "all",
        mode: game.mode,
        wins: w,
        losses: l,
        draws: d,
      });

      // Update for specific difficulty + "all" mode
      upsertLeaderboard.run({
        archetype: pair.archetype,
        opponent: pair.opponent,
        difficulty: game.difficulty,
        mode: "all",
        wins: w,
        losses: l,
        draws: d,
      });

      // Update for "all" difficulty + "all" mode
      upsertLeaderboard.run({
        archetype: pair.archetype,
        opponent: pair.opponent,
        difficulty: "all",
        mode: "all",
        wins: w,
        losses: l,
        draws: d,
      });
    }
  });

  transaction();
  return true;
}

/** Get ranked leaderboard entries with optional filters */
export function getLeaderboard(options?: {
  difficulty?: string;
  mode?: string;
}): LeaderboardEntry[] {
  const database = getDb();
  const diff = options?.difficulty || "all";
  const mode = options?.mode || "all";

  const rows = database
    .prepare(`
      SELECT
        archetype,
        SUM(wins) as wins,
        SUM(losses) as losses,
        SUM(draws) as draws
      FROM leaderboard
      WHERE difficulty = @difficulty AND mode = @mode
      GROUP BY archetype
      ORDER BY
        CAST(SUM(wins) AS REAL) / MAX(SUM(wins) + SUM(losses) + SUM(draws), 1) DESC,
        SUM(wins) + SUM(losses) + SUM(draws) DESC
    `)
    .all({ difficulty: diff, mode }) as Array<{
      archetype: string;
      wins: number;
      losses: number;
      draws: number;
    }>;

  return rows.map((row) => {
    const games = row.wins + row.losses + row.draws;
    return {
      archetype: row.archetype,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      games,
      winRate: games > 0 ? (row.wins / games) * 100 : 0,
    };
  });
}

/** Get 5×5 matchup grid data */
export function getMatchups(options?: {
  difficulty?: string;
  mode?: string;
}): MatchupEntry[] {
  const database = getDb();
  const diff = options?.difficulty || "all";
  const mode = options?.mode || "all";

  const rows = database
    .prepare(`
      SELECT
        archetype as red_archetype,
        opponent as black_archetype,
        wins,
        losses,
        draws
      FROM leaderboard
      WHERE difficulty = @difficulty AND mode = @mode
    `)
    .all({ difficulty: diff, mode }) as Array<{
      red_archetype: string;
      black_archetype: string;
      wins: number;
      losses: number;
      draws: number;
    }>;

  return rows.map((row) => {
    const games = row.wins + row.losses + row.draws;
    return {
      redArchetype: row.red_archetype,
      blackArchetype: row.black_archetype,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      games,
      winRate: games > 0 ? (row.wins / games) * 100 : 0,
    };
  });
}

/** Map raw SQL row (snake_case) to RecentGame (camelCase) */
function mapRecentGame(row: {
  id: string; red_archetype: string; black_archetype: string;
  winner: string; move_count: number; difficulty: string;
  mode: string; duration: number; created_at: string;
}): RecentGame {
  return {
    id: row.id,
    redArchetype: row.red_archetype,
    blackArchetype: row.black_archetype,
    winner: row.winner,
    moveCount: row.move_count,
    difficulty: row.difficulty,
    mode: row.mode,
    duration: row.duration,
    createdAt: row.created_at,
  };
}

/** Get recent games, most recent first */
export function getRecentGames(options?: {
  mode?: string;
  limit?: number;
}): RecentGame[] {
  const database = getDb();
  const limit = options?.limit ?? 20;
  const mode = options?.mode;

  if (mode) {
    const rows = database
      .prepare(`
        SELECT id, red_archetype, black_archetype, winner, move_count, difficulty, mode, duration, created_at
        FROM games
        WHERE mode = @mode
        ORDER BY created_at DESC
        LIMIT @limit
      `)
      .all({ mode, limit }) as Array<{
        id: string; red_archetype: string; black_archetype: string;
        winner: string; move_count: number; difficulty: string;
        mode: string; duration: number; created_at: string;
      }>;
    return rows.map(mapRecentGame);
  }

  const rows = database
    .prepare(`
      SELECT id, red_archetype, black_archetype, winner, move_count, difficulty, mode, duration, created_at
      FROM games
      ORDER BY created_at DESC
      LIMIT @limit
    `)
    .all({ limit }) as Array<{
      id: string; red_archetype: string; black_archetype: string;
      winner: string; move_count: number; difficulty: string;
      mode: string; duration: number; created_at: string;
    }>;
  return rows.map(mapRecentGame);
}
