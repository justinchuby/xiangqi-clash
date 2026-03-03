/**
 * Replay data types — compact game recording for URL sharing.
 *
 * CANONICAL source for all replay types. Both wire format (ReplayData)
 * and UI model (GameReplay) live here.
 *
 * ReplayData = flat structure for URL encoding (used by codec).
 * GameReplay = nested structure for UI components (used by ReplayViewer).
 * ReplayMove = per-move record with optional rich fields.
 *
 * Version field enables forward-compatible evolution of the format.
 * Phase 11 — Replay & Analysis.
 */

import type { ArchetypeId } from "../archetypes";
import type { GameMode, Side, PieceType } from "../types";
import type { DifficultyLevel } from "../difficulty";
import type { MoveQuality } from "../engine/heuristic-eval";

// === Wire format (codec) ===

/** Current replay format version */
export const REPLAY_VERSION = 1;

/** Compact per-move record for replay (no commentary/reasoning — URL budget) */
export interface ReplayMove {
  /** UCCI notation, e.g. "h2e2" */
  ucci: string;
  /** Heuristic evaluation in centipawns (from Red's perspective) */
  eval: number;
  /** Move quality classification */
  quality?: MoveQuality;
  /** Eval delta from mover's perspective */
  evalDelta?: number;
  /** Whether this move was a capture */
  isCapture?: boolean;
  /** Whether this move gave check */
  isCheck?: boolean;
  /** Captured piece type (for material tracking) */
  capturedPiece?: PieceType;
  /** Thinking time in ms (only if >5s) */
  time?: number;
}

/** Complete replay data structure — wire format encoded into URL */
export interface ReplayData {
  /** Format version for forward compatibility */
  version: number;
  /** Red archetype ID */
  redArchetype: ArchetypeId;
  /** Black archetype ID */
  blackArchetype: ArchetypeId;
  /** Game result: winner side or "draw" */
  winner: Side | "draw";
  /** How the game ended */
  reason: string;
  /** Total move count */
  moveCount: number;
  /** Compact move list */
  moves: ReplayMove[];
  /** Game start timestamp (epoch ms) */
  startTime: number;
  /** Game end timestamp (epoch ms) */
  endTime: number;
  /** Difficulty level (Phase 10) */
  difficulty?: string;
  /** Time control preset name (Phase 9) */
  timePreset?: string;
  /** Time control: initial seconds */
  timeInitial?: number;
  /** Time control: increment seconds */
  timeIncrement?: number;
  /** Which side the human played (undefined = Watch mode) */
  humanSide?: Side;
  /** Human's remaining time in ms at game end */
  humanTimeRemainingMs?: number;
}

/**
 * Build ReplayData from game state at game end.
 * Extracts only the fields needed for replay (no commentary, no FEN per move).
 */
export function buildReplayData(params: {
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  winner: Side | "draw";
  reason: string;
  moves: Array<{
    ucci: string;
    evaluation: number;
    quality?: MoveQuality;
    evalDelta?: number;
    isCapture: boolean;
    isCheck: boolean;
    capturedPiece?: PieceType;
  }>;
  startTime: number;
  endTime: number;
  difficulty?: string;
  timePreset?: string;
  timeInitial?: number;
  timeIncrement?: number;
  humanSide?: Side;
  humanTimeRemainingMs?: number;
}): ReplayData {
  return {
    version: REPLAY_VERSION,
    redArchetype: params.redArchetype,
    blackArchetype: params.blackArchetype,
    winner: params.winner,
    reason: params.reason,
    moveCount: params.moves.length,
    moves: params.moves.map((m) => {
      const move: ReplayMove = {
        ucci: m.ucci,
        eval: m.evaluation,
      };
      // Only include optional fields if present (save bytes)
      if (m.quality && m.quality !== "neutral") move.quality = m.quality;
      if (m.evalDelta !== undefined && m.evalDelta !== 0) move.evalDelta = m.evalDelta;
      if (m.isCapture) move.isCapture = true;
      if (m.isCheck) move.isCheck = true;
      if (m.capturedPiece) move.capturedPiece = m.capturedPiece;
      return move;
    }),
    startTime: params.startTime,
    endTime: params.endTime,
    difficulty: params.difficulty,
    timePreset: params.timePreset,
    timeInitial: params.timeInitial,
    timeIncrement: params.timeIncrement,
    humanSide: params.humanSide,
    humanTimeRemainingMs: params.humanTimeRemainingMs,
  };
}

// === UI model (ReplayViewer) ===

/** Player info in the UI-facing replay model */
export interface ReplayPlayer {
  archetype: ArchetypeId;
  motto: string;
  difficulty?: DifficultyLevel;
}

/** UI-facing replay model — richer structure for ReplayViewer */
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

/**
 * Build a GameReplay (UI model) from live game state at game end.
 * This is used by App.tsx to construct the replay for immediate viewing
 * and for storing alongside the match entry.
 */
export function buildGameReplay(params: {
  redArchetype: ArchetypeId;
  blackArchetype: ArchetypeId;
  redMotto: string;
  blackMotto: string;
  winner: Side | "draw";
  reason: string;
  moves: Array<{
    ucci: string;
    evaluation: number;
    quality?: MoveQuality;
    evalDelta?: number;
    isCapture: boolean;
    isCheck: boolean;
    capturedPiece?: PieceType;
  }>;
  startTime: number;
  mode: GameMode;
  humanSide?: Side;
  difficulty?: DifficultyLevel;
  timeControl?: { preset: string; initialMs: number; incrementMs: number };
}): GameReplay {
  return {
    version: 1,
    timestamp: params.startTime,
    players: {
      red: { archetype: params.redArchetype, motto: params.redMotto, difficulty: params.difficulty },
      black: { archetype: params.blackArchetype, motto: params.blackMotto, difficulty: params.difficulty },
    },
    mode: params.mode,
    humanSide: params.humanSide,
    timeControl: params.timeControl,
    moves: params.moves.map((m) => {
      const move: ReplayMove = { ucci: m.ucci, eval: m.evaluation };
      if (m.quality && m.quality !== "neutral") move.quality = m.quality;
      if (m.evalDelta !== undefined && m.evalDelta !== 0) move.evalDelta = m.evalDelta;
      if (m.isCapture) move.isCapture = true;
      if (m.isCheck) move.isCheck = true;
      if (m.capturedPiece) move.capturedPiece = m.capturedPiece;
      return move;
    }),
    result: { winner: params.winner, reason: params.reason },
  };
}

/**
 * Convert wire format (ReplayData from URL) to UI model (GameReplay).
 * Used when loading a replay from a shared URL.
 */
export function replayDataToGameReplay(data: ReplayData): GameReplay {
  return {
    version: 1,
    timestamp: data.startTime,
    players: {
      red: { archetype: data.redArchetype, motto: "" },
      black: { archetype: data.blackArchetype, motto: "" },
    },
    mode: data.humanSide ? "play" : "watch",
    humanSide: data.humanSide,
    timeControl: data.timePreset
      ? { preset: data.timePreset, initialMs: (data.timeInitial ?? 0) * 1000, incrementMs: (data.timeIncrement ?? 0) * 1000 }
      : undefined,
    moves: data.moves,
    result: { winner: data.winner, reason: data.reason },
  };
}
