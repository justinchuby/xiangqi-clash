/**
 * Replay data types — compact game recording for URL sharing.
 *
 * ReplayData is the full structure stored/shared.
 * ReplayMove is a compressed per-move record (no commentary, no FEN —
 * FEN is reconstructable from the starting position + move sequence).
 *
 * Version field enables forward-compatible evolution of the format.
 */

import type { ArchetypeId } from "../archetypes";
import type { Side, PieceType } from "../types";
import type { MoveQuality } from "../engine/heuristic-eval";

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
}

/** Complete replay data structure — encoded into URL */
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
