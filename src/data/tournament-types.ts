/**
 * Tournament mode types and constants.
 *
 * Single-elimination bracket: 4 archetypes, 2 semi-finals, 1 final.
 * Self-contained state machine — no server dependency.
 */

import type { ArchetypeId } from "../archetypes";
import type { DifficultyLevel } from "../difficulty";
import type { SpeedSetting } from "../types";

// === Tournament configuration ===

export interface TournamentConfig {
  /** 4 selected archetypes in seed order (1-4 by win rate or random) */
  archetypes: [ArchetypeId, ArchetypeId, ArchetypeId, ArchetypeId];
  difficulty: DifficultyLevel;
  speed: SpeedSetting;
  /** Enable 3rd place match between semi-final losers (default: false) */
  include3rdPlace?: boolean;
}

// === Match types ===

export type MatchId = "semi1" | "semi2" | "final";

export type MatchStatus = "pending" | "playing" | "draw_rematch" | "coin_flip" | "complete";

export interface MatchResult {
  winner: ArchetypeId;
  loser: ArchetypeId;
  reason: "checkmate" | "stalemate" | "resignation" | "timeout" | "coin_flip" | "repetition" | "fifty_move";
  moveCount: number;
  wasRematch: boolean;
}

export interface TournamentMatch {
  id: MatchId;
  red: ArchetypeId;
  black: ArchetypeId;
  status: MatchStatus;
  result: MatchResult | null;
  /** Number of draws before resolution (0, 1, or 2 for coin flip) */
  drawCount: number;
}

// === Tournament state machine ===

export type TournamentPhase =
  | "config"
  | "playing"
  | "between_matches"
  | "coin_flip"
  | "champion";

export interface TournamentState {
  phase: TournamentPhase;
  config: TournamentConfig;
  matches: {
    semi1: TournamentMatch;
    semi2: TournamentMatch;
    final: TournamentMatch;
  };
  currentMatch: MatchId | null;
  /** Placement order: [1st, 2nd, 3rd, 4th] */
  placements: ArchetypeId[] | null;
  /** Epoch ms when state was last saved (for stale cleanup) */
  savedAt?: number;
}

/** Tournament states older than 24 hours are considered stale */
export const TOURNAMENT_STALE_MS = 24 * 60 * 60 * 1000;

// === Bracket visualization ===

export interface BracketNode {
  matchId: MatchId;
  x: number;
  y: number;
  width: number;
  height: number;
  red: ArchetypeId | null;
  black: ArchetypeId | null;
  winner: ArchetypeId | null;
  isActive: boolean;
}

// === Coin flip ===

export interface CoinFlipState {
  matchId: MatchId;
  red: ArchetypeId;
  black: ArchetypeId;
  /** null during animation, set when revealed */
  winner: ArchetypeId | null;
}

// === Constants ===

/** SVG bracket node dimensions */
export const BRACKET_NODE_WIDTH = 180;
export const BRACKET_NODE_HEIGHT = 72;

/** Between-match transition auto-advance (ms) */
export const TRANSITION_COUNTDOWN_MS = 5000;
export const TRANSITION_COUNTDOWN_STEPS = 5;

/** Coin flip minimum animation duration (ms) — SC #44 */
export const COIN_FLIP_MIN_DURATION_MS = 2000;

/** Champion ceremony particle count */
export const CHAMPION_PARTICLE_COUNT = 32;
/** Champion ceremony entrance animation duration (s) */
export const CHAMPION_ENTRANCE_DURATION = 1.3;

/** LocalStorage key for remembering tournament prefs — SC #47 */
export const TOURNAMENT_PREFS_KEY = "xiangqi-clash-tournament-prefs";

/** LocalStorage key for tournament resume state */
export const TOURNAMENT_STATE_KEY = "xiangqi-clash-tournament-state";

/** Saved tournament config preferences (SC #47) */
export interface TournamentPrefs {
  difficulty: DifficultyLevel;
  speed: SpeedSetting;
}

/** Placement medal data */
export const PLACEMENT_MEDALS = [
  { place: 1, label: "Champion", emoji: "🥇", color: "#FFD700" },
  { place: 2, label: "Runner-up", emoji: "🥈", color: "#C0C0C0" },
  { place: 3, label: "3rd Place", emoji: "🥉", color: "#CD7F32" },
  { place: 4, label: "4th Place", emoji: "4th", color: "#6B7280" },
] as const;

// === Helper: create initial bracket from config ===

export function createInitialMatches(
  config: TournamentConfig
): TournamentState["matches"] {
  const [seed1, seed2, seed3, seed4] = config.archetypes;
  // Bracket seeding: #1 vs #4, #2 vs #3
  return {
    semi1: {
      id: "semi1",
      red: seed1,
      black: seed4,
      status: "pending",
      result: null,
      drawCount: 0,
    },
    semi2: {
      id: "semi2",
      red: seed2,
      black: seed3,
      status: "pending",
      result: null,
      drawCount: 0,
    },
    final: {
      id: "final",
      red: seed1, // placeholder — replaced when semi-finals complete
      black: seed2, // placeholder
      status: "pending",
      result: null,
      drawCount: 0,
    },
  };
}

/** Determine placements from completed matches */
export function computePlacements(
  matches: TournamentState["matches"]
): ArchetypeId[] | null {
  if (matches.final.status !== "complete" || !matches.final.result) return null;
  if (!matches.semi1.result || !matches.semi2.result) return null;

  const champion = matches.final.result.winner;
  const runnerUp = matches.final.result.loser;
  const semi1Loser = matches.semi1.result.loser;
  const semi2Loser = matches.semi2.result.loser;

  return [champion, runnerUp, semi1Loser, semi2Loser];
}

// === Narrative Lines ===

/** Victory narrative shown on champion screen */
export const VICTORY_LINES: Record<ArchetypeId, string> = {
  philosopher: "Through patience and positional mastery, the Philosopher claims the throne.",
  tactician: "Relentless pressure and sharp tactics carry the Tactician to victory!",
  scholar: "Precise calculation and material wisdom — the Scholar proves superior.",
  trickster: "Chaos reigns! The Trickster's wild play leaves all opponents stunned.",
  general: "The General's balanced command conquers the field. A decisive campaign.",
};

/** Defeat narrative shown in bracket results */
export const DEFEAT_LINES: Record<ArchetypeId, string> = {
  philosopher: "The Philosopher reflects on this loss — 'Every defeat is a lesson.'",
  tactician: "The Tactician retreats, vowing sharper attacks next time.",
  scholar: "The Scholar adjusts their notes — this data will improve future play.",
  trickster: "The Trickster laughs it off — 'You win some, you lose some!'",
  general: "The General regroups. A setback, but never a surrender.",
};

/** Reaction when excluded from the tournament bracket (deselected as 5th) */
export const EXCLUDED_REACTIONS: Record<ArchetypeId, string> = {
  philosopher: "💭 'I shall observe from the sidelines...'",
  tactician: "⚔️ 'You'll regret not picking me!'",
  scholar: "📖 'I'll be studying your weaknesses...'",
  trickster: "🃏 'Heh, your loss! Literally!'",
  general: "🎖️ 'A general without a battle? Unthinkable.'",
};
