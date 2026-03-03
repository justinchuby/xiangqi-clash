/**
 * Database module — SQLite setup, schema, and queries for leaderboard + motto gallery.
 *
 * Uses better-sqlite3 for synchronous, fast SQLite access.
 * WAL mode for concurrent reads during writes.
 * Schema managed by migrations.ts (versioned, forward-only).
 *
 * Phase 12 — Archetype Leaderboard.
 * Phase 13 — Motto Gallery.
 */

import Database from "better-sqlite3";
import path from "path";
import { runAllMigrations } from "./migrations.js";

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

export interface MottoSubmission {
  id: string;
  text: string;
  archetype: string;
  displayName: string;
  clientId: string;
}

export interface MottoEntry {
  id: string;
  text: string;
  archetype: string;
  displayName: string;
  imports: number;
  likes: number;
  createdAt: number;
  isOwn: boolean;
  isLiked: boolean;
  isFlagged: boolean;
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
  runAllMigrations(db);
  return db;
}

/** Initialize with a custom DB instance (for testing) */
export function initDb(customDb: Database.Database): void {
  db = customDb;
  runAllMigrations(db);
}

/** Close the database */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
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

export interface DifficultyBreakdown {
  difficulty: string;
  wins: number;
  losses: number;
  draws: number;
  games: number;
  winRate: number;
}

/** Get per-difficulty breakdown for a single archetype */
export function getArchetypeByDifficulty(archetype: string, mode?: string): DifficultyBreakdown[] {
  const database = getDb();
  const m = mode || "all";
  const rows = database
    .prepare(`
      SELECT difficulty, SUM(wins) as wins, SUM(losses) as losses, SUM(draws) as draws
      FROM leaderboard
      WHERE archetype = @archetype AND mode = @mode AND difficulty != 'all'
      GROUP BY difficulty
    `)
    .all({ archetype, mode: m }) as Array<{
      difficulty: string; wins: number; losses: number; draws: number;
    }>;

  return rows.map((row) => {
    const games = row.wins + row.losses + row.draws;
    return {
      difficulty: row.difficulty,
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

// === Motto Gallery Queries ===

/** Raw motto row from SQLite */
interface MottoRow {
  id: string;
  text: string;
  archetype: string;
  display_name: string;
  imports: number;
  likes: number;
  created_at: number;
  client_id: string;
  is_liked: number;
  is_flagged: number;
}

function mapMottoRow(row: MottoRow, clientId: string): MottoEntry {
  return {
    id: row.id,
    text: row.text,
    archetype: row.archetype,
    displayName: row.display_name,
    imports: row.imports,
    likes: row.likes,
    createdAt: row.created_at,
    isOwn: row.client_id === clientId,
    isLiked: row.is_liked === 1,
    isFlagged: row.is_flagged === 1,
  };
}

/** Submit a motto. Idempotent: duplicate ID returns false. */
export function submitMotto(motto: MottoSubmission): boolean {
  const database = getDb();
  const existing = database
    .prepare("SELECT id FROM mottos WHERE id = ?")
    .get(motto.id);
  if (existing) return false;

  database
    .prepare(`
      INSERT INTO mottos (id, text, archetype, display_name, client_id)
      VALUES (@id, @text, @archetype, @displayName, @clientId)
    `)
    .run(motto);
  return true;
}

/** Browse mottos with filtering, sorting, pagination, and client-aware flags */
export function getMottos(options?: {
  archetype?: string;
  sort?: string;
  search?: string;
  limit?: number;
  offset?: number;
  clientId?: string;
}): { mottos: MottoEntry[]; total: number; hasMore: boolean } {
  const database = getDb();
  const limit = Math.min(Math.max(1, options?.limit ?? 20), 50);
  const offset = Math.max(0, options?.offset ?? 0);
  const sort = options?.sort || "popular";
  const clientId = options?.clientId || "";

  // Build WHERE conditions
  const conditions: string[] = ["m.hidden = 0"];
  const params: Record<string, unknown> = { clientId, limit, offset };

  if (options?.archetype) {
    conditions.push("m.archetype = @archetype");
    params.archetype = options.archetype;
  }

  if (options?.search) {
    conditions.push("m.text LIKE @search");
    params.search = `%${options.search}%`;
  }

  const where = conditions.join(" AND ");

  // Sort order (rowid as tiebreaker for same-second inserts)
  let orderBy: string;
  if (sort === "newest") {
    orderBy = "m.created_at DESC, m.rowid DESC";
  } else if (sort === "hot") {
    // Hot: last 24h sorted by likes, fallback to popular if <5 results
    const hotWhere = `${where} AND m.created_at > unixepoch() - 86400`;
    const hotCount = database
      .prepare(`SELECT COUNT(*) as cnt FROM mottos m WHERE ${hotWhere}`)
      .get(params) as { cnt: number };

    if (hotCount.cnt >= 5) {
      const hotRows = database
        .prepare(`
          SELECT m.*,
            COALESCE((SELECT 1 FROM motto_interactions mi WHERE mi.motto_id = m.id AND mi.client_id = @clientId AND mi.interaction = 'like'), 0) as is_liked,
            COALESCE((SELECT 1 FROM motto_interactions mi WHERE mi.motto_id = m.id AND mi.client_id = @clientId AND mi.interaction = 'flag'), 0) as is_flagged
          FROM mottos m
          WHERE ${hotWhere}
          ORDER BY m.likes DESC, m.imports DESC, m.created_at DESC, m.rowid DESC
          LIMIT @limit OFFSET @offset
        `)
        .all(params) as MottoRow[];

      const total = hotCount.cnt;
      return {
        mottos: hotRows.map((r) => mapMottoRow(r, clientId)),
        total,
        hasMore: offset + limit < total,
      };
    }
    // Fallback to popular
    orderBy = "m.likes DESC, m.imports DESC, m.created_at DESC, m.rowid DESC";
  } else {
    // popular (default)
    orderBy = "m.likes DESC, m.imports DESC, m.created_at DESC, m.rowid DESC";
  }

  // Count total
  const countRow = database
    .prepare(`SELECT COUNT(*) as cnt FROM mottos m WHERE ${where}`)
    .get(params) as { cnt: number };
  const total = countRow.cnt;

  // Fetch rows with client interaction flags
  const rows = database
    .prepare(`
      SELECT m.*,
        COALESCE((SELECT 1 FROM motto_interactions mi WHERE mi.motto_id = m.id AND mi.client_id = @clientId AND mi.interaction = 'like'), 0) as is_liked,
        COALESCE((SELECT 1 FROM motto_interactions mi WHERE mi.motto_id = m.id AND mi.client_id = @clientId AND mi.interaction = 'flag'), 0) as is_flagged
      FROM mottos m
      WHERE ${where}
      ORDER BY ${orderBy}
      LIMIT @limit OFFSET @offset
    `)
    .all(params) as MottoRow[];

  return {
    mottos: rows.map((r) => mapMottoRow(r, clientId)),
    total,
    hasMore: offset + limit < total,
  };
}

/** Like a motto. Idempotent per client. Returns null if motto not found or hidden. */
export function likeMotto(
  mottoId: string,
  clientId: string,
): { liked: boolean; likes: number } | null {
  const database = getDb();

  const motto = database
    .prepare("SELECT id, hidden, likes FROM mottos WHERE id = ?")
    .get(mottoId) as { id: string; hidden: number; likes: number } | undefined;

  if (!motto || motto.hidden === 1) return null;

  // Try to insert interaction (PRIMARY KEY prevents duplicates)
  const result = database
    .prepare(`
      INSERT OR IGNORE INTO motto_interactions (motto_id, client_id, interaction)
      VALUES (@mottoId, @clientId, 'like')
    `)
    .run({ mottoId, clientId });

  if (result.changes > 0) {
    // New like — increment counter
    database
      .prepare("UPDATE mottos SET likes = likes + 1 WHERE id = ?")
      .run(mottoId);
  }

  const updated = database
    .prepare("SELECT likes FROM mottos WHERE id = ?")
    .get(mottoId) as { likes: number };

  return { liked: result.changes > 0, likes: updated.likes };
}

/** Flag a motto. Idempotent per client. Auto-hides at 3 flags. Returns null if not found. */
export function flagMotto(
  mottoId: string,
  clientId: string,
): { flagged: boolean; hidden: boolean } | null {
  const database = getDb();

  const motto = database
    .prepare("SELECT id, flag_count, hidden FROM mottos WHERE id = ?")
    .get(mottoId) as { id: string; flag_count: number; hidden: number } | undefined;

  if (!motto) return null;

  const result = database
    .prepare(`
      INSERT OR IGNORE INTO motto_interactions (motto_id, client_id, interaction)
      VALUES (@mottoId, @clientId, 'flag')
    `)
    .run({ mottoId, clientId });

  let hidden = motto.hidden === 1;

  if (result.changes > 0) {
    database
      .prepare("UPDATE mottos SET flag_count = flag_count + 1 WHERE id = ?")
      .run(mottoId);

    // Auto-hide at 3 flags
    const updated = database
      .prepare("SELECT flag_count FROM mottos WHERE id = ?")
      .get(mottoId) as { flag_count: number };

    if (updated.flag_count >= 3) {
      database
        .prepare("UPDATE mottos SET hidden = 1 WHERE id = ?")
        .run(mottoId);
      hidden = true;
    }
  }

  return { flagged: result.changes > 0, hidden };
}

/** Track a motto import. No deduplication — multiple imports are fine. Returns null if not found. */
export function importMotto(mottoId: string): { imports: number } | null {
  const database = getDb();

  const motto = database
    .prepare("SELECT id, hidden FROM mottos WHERE id = ?")
    .get(mottoId) as { id: string; hidden: number } | undefined;

  if (!motto || motto.hidden === 1) return null;

  database
    .prepare("UPDATE mottos SET imports = imports + 1 WHERE id = ?")
    .run(mottoId);

  const updated = database
    .prepare("SELECT imports FROM mottos WHERE id = ?")
    .get(mottoId) as { imports: number };

  return { imports: updated.imports };
}
