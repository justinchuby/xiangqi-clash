/**
 * Replay data types — compact, URL-encodable game records.
 *
 * Phase 11 — Replay & Analysis.
 *
 * These types define the shape of replay data stored in localStorage
 * and encoded in shareable URLs. Kept separate from types.ts to
 * maintain single-responsibility (types.ts = live game, replay-types.ts = replay).
 */

import type { ArchetypeId } from "./archetypes";
import type { GameMode, Side } from "./types";
import type { DifficultyLevel } from "./difficulty";
import type { MoveQuality } from "./engine/heuristic-eval";

/** Compact replay of a single game — small enough for URL encoding */
export interface GameReplay {
  version: 1;
  timestamp: number;
  players: {
    red: ReplayPlayer;
    black: ReplayPlayer;
  };
  mode: GameMode;
  humanSide?: Side;
  timeControl?: { preset: string; initialMs: number; incrementMs: number };
  moves: ReplayMove[];
  result: { winner: Side | "draw"; reason: string };
}

export interface ReplayPlayer {
  archetype: ArchetypeId;
  motto: string;
  difficulty?: DifficultyLevel;
}

/** Single move in a replay — only essential data */
export interface ReplayMove {
  ucci: string;
  eval: number;
  quality?: MoveQuality;
  time?: number;
}

/** Replay viewer navigation state */
export interface ReplayState {
  source: "url" | "history";
  replay: GameReplay;
  currentMove: number;
  isPlaying: boolean;
  playbackSpeed: number;
}

/** Auto-play speed presets */
export const PLAYBACK_SPEEDS = [
  { label: "▶▶▶", value: 500, name: "Fast" },
  { label: "▶▶", value: 1000, name: "Normal" },
  { label: "▶", value: 1500, name: "Slow" },
  { label: "▶", value: 3000, name: "Studied" },
] as const;

export const DEFAULT_PLAYBACK_SPEED = 1000;
