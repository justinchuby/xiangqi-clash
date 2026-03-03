/**
 * Leaderboard types — API request/response shapes for Phase 12.
 *
 * These types define the contract between client and server for:
 * - Game submission (POST /api/games)
 * - Archetype rankings (GET /api/leaderboard)
 * - Head-to-head matchups (GET /api/leaderboard/matchups)
 * - Recent games feed (GET /api/games/recent)
 */

import type { ArchetypeId } from "../archetypes";
import type { Side, GameMode } from "../types";
import type { DifficultyLevel } from "../difficulty";

// === Game Submission ===

export interface GameSubmission {
  id: string;
  timestamp: number;
  mode: GameMode;
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  winner: Side | "draw";
  reason: string;
  moveCount: number;
  durationS?: number;
  difficulty?: DifficultyLevel;
  timePreset?: string;
  humanSide?: Side;
  brilliantCount?: number;
  blunderCount?: number;
  biggestSwing?: number;
}

// === Leaderboard Rankings ===

export interface LeaderboardEntry {
  id: ArchetypeId;
  wins: number;
  losses: number;
  draws: number;
  totalGames: number;
  winRate: number;
  avgMoves: number;
  avgDurationS: number;
  brilliantRate: number;
  blunderRate: number;
}

export interface LeaderboardResponse {
  archetypes: LeaderboardEntry[];
  lastUpdated: number;
  totalGamesSubmitted: number;
}

// === Matchup Grid ===

export interface MatchupCell {
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
}

export interface MatchupGridResponse {
  /** grid[redArchetype][blackArchetype] = MatchupCell */
  grid: Record<string, Record<string, MatchupCell>>;
  totalGames: number;
}

// === Recent Games Feed ===

export interface RecentGame {
  id: string;
  timestamp: number;
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  winner: Side | "draw";
  reason: string;
  moveCount: number;
  difficulty?: DifficultyLevel;
  mode?: GameMode;
  brilliantCount?: number;
}

// === Per-Difficulty Breakdown ===

export interface DifficultyBreakdownEntry {
  difficulty: string;
  wins: number;
  losses: number;
  draws: number;
  games: number;
  winRate: number;
}

// === Hook State ===

export interface LeaderboardState {
  rankings: LeaderboardEntry[];
  matchups: MatchupGridResponse | null;
  recentGames: RecentGame[];
  lastUpdated: number | null;
  totalGames: number;
  isLoading: boolean;
  error: string | null;
}

// === Constants ===

/** Base URL for leaderboard API (same origin) */
export const API_BASE = "/api";

/** Polling interval for recent games feed (ms) */
export const RECENT_POLL_INTERVAL = 30_000;

/** Maximum recent games to display */
export const RECENT_GAMES_LIMIT = 20;

/** localStorage key for first-time submission toast */
export const FIRST_SUBMIT_KEY = "xiangqi-clash-first-leaderboard-submit";
