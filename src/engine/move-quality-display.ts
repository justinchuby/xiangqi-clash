/**
 * Move quality display helpers — badges, colors, labels.
 *
 * Quality classification lives in heuristic-eval.ts. This file provides
 * display-only utilities for rendering quality info in the UI.
 */

import type { MoveQuality } from "./heuristic-eval";

/** Quality badge emoji for notable moves only */
export const QUALITY_BADGE: Partial<Record<MoveQuality, string>> = {
  brilliant: "✨",
  great: "💪",
  mistake: "😬",
  blunder: "💥",
};

/** Human-readable quality labels */
export const QUALITY_LABEL: Record<MoveQuality, string> = {
  brilliant: "Brilliant",
  great: "Great",
  good: "Good",
  neutral: "Neutral",
  inaccuracy: "Inaccuracy",
  mistake: "Mistake",
  blunder: "Blunder",
};

/**
 * Check if a move quality is "notable" (worth displaying a badge/alert).
 */
export function isNotableQuality(quality: MoveQuality): boolean {
  return quality === "brilliant" || quality === "great" ||
    quality === "mistake" || quality === "blunder";
}

/**
 * Get the eval delta color for display.
 * Positive = good for mover (green), negative = bad (red).
 */
export function getDeltaColor(delta: number): string {
  if (delta >= 30) return "var(--mood-confident)";
  if (delta <= -60) return "var(--mood-desperate)";
  return "var(--text-tertiary)";
}

/**
 * Format eval delta for display: "+1.2" or "-0.5"
 */
export function formatDelta(delta: number): string {
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${(delta / 100).toFixed(1)}`;
}
