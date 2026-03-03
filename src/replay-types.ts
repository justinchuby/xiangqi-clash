/**
 * Replay types — barrel re-export from canonical source.
 *
 * All replay types are defined in src/data/replay-types.ts.
 * This file re-exports them for convenience (shorter import paths
 * from src/components/).
 *
 * Phase 11 — Replay & Analysis.
 */

export type {
  GameReplay,
  ReplayPlayer,
  ReplayMove,
  ReplayState,
  ReplayData,
} from "./data/replay-types";

export {
  PLAYBACK_SPEEDS,
  DEFAULT_PLAYBACK_SPEED,
  REPLAY_VERSION,
  buildReplayData,
} from "./data/replay-types";
