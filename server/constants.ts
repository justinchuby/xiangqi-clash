/**
 * Shared constants for the server.
 *
 * Avoids duplication of validation sets across websocket handlers.
 */

/** Valid move quality classifications from heuristic eval */
export const VALID_QUALITIES = new Set([
  "brilliant", "great", "good", "neutral", "inaccuracy", "mistake", "blunder",
] as const);

/** Notable quality levels that trigger MomentumAlert and quality badges */
export const NOTABLE_QUALITIES = new Set([
  "brilliant", "great", "mistake", "blunder",
] as const);
