/**
 * Fallback commentary templates for engine-only mode.
 *
 * Used when ACP is unavailable — provides personality-lite commentary
 * keyed by move type. If a motto is available, it's referenced in some lines.
 *
 * ~30 templates covering: capture, check, cannon_capture, advance, retreat, quiet.
 */

import type { FallbackContext } from "./types.js";

// === Template pools keyed by move type ===

const CAPTURE_TEMPLATES = [
  "A bold exchange! The board shifts.",
  "Seizing the initiative with a decisive capture.",
  "The pieces thin — every remaining soldier matters more.",
  "A sacrifice? Or a calculated trade? Only time will tell.",
  "The battlefield narrows after that exchange.",
  "A capture that reshapes the entire position.",
];

const CHECK_TEMPLATES = [
  "Check! The General is under pressure.",
  "A dangerous check — the noose tightens.",
  "The General scrambles for safety!",
  "Check! Every escape route must be calculated.",
  "A bold check that demands an immediate response.",
];

const CANNON_CAPTURE_TEMPLATES = [
  "The Cannon strikes through the screen piece — devastating!",
  "A classic Cannon capture — the screen piece enabled the kill.",
  "The Cannon's reach is unmatched when it finds its screen.",
  "Boom! The Cannon fires across the board.",
];

const ADVANCE_TEMPLATES = [
  "Pushing forward — aggression is the best defense.",
  "The pieces advance with purpose.",
  "An ambitious forward move — claiming territory.",
  "Pressing the attack, step by step.",
  "Marching forward into enemy territory.",
];

const RETREAT_TEMPLATES = [
  "A strategic withdrawal — patience is a virtue.",
  "Falling back to regroup. The counterattack awaits.",
  "Sometimes the best move is a step backward.",
  "A defensive repositioning — wisdom over pride.",
  "Retreating to a stronger position.",
];

const QUIET_TEMPLATES = [
  "A subtle move — the calm before the storm.",
  "Improving the position quietly. The real battle is yet to come.",
  "A prophylactic move — prevention over reaction.",
  "Building the position brick by brick.",
  "A quiet move with hidden venom.",
  "Patience. The position will reveal its secrets.",
  "Setting the stage for what comes next.",
];

// Fallback lines when random legal move is used as last resort
const FALLBACK_MOVE_TEMPLATES = [
  "Sometimes the bold move is the one no one expects!",
  "An unconventional choice — chaos has its own logic.",
  "The ancient masters spoke of moves that defy analysis.",
  "A mysterious decision... the strategy runs deep.",
  "Trust the instinct — not every move needs calculation.",
];

const TEMPLATE_MAP: Record<string, string[]> = {
  capture: CAPTURE_TEMPLATES,
  check: CHECK_TEMPLATES,
  cannon_capture: CANNON_CAPTURE_TEMPLATES,
  advance: ADVANCE_TEMPLATES,
  retreat: RETREAT_TEMPLATES,
  quiet: QUIET_TEMPLATES,
};

// === Motto flavor prefixes ===

/**
 * Occasionally prefix template commentary with a motto-flavored intro.
 * ~40% chance when motto is provided. Keeps fallback feeling personality-aware
 * without requiring an LLM call.
 */
const MOTTO_INTROS: readonly string[] = [
  "True to their creed — '{motto}' —",
  "Living by '{motto}',",
  "As one who believes '{motto}',",
  "In the spirit of '{motto}',",
  "'{motto}' guides this hand.",
];

function applyMottoFlavor(template: string, motto?: string): string {
  if (!motto || Math.random() > 0.4) return template;
  const intro = MOTTO_INTROS[Math.floor(Math.random() * MOTTO_INTROS.length)];
  // Lowercase first char of template for natural flow after intro
  const lowered = template.charAt(0).toLowerCase() + template.slice(1);
  return intro.replace("{motto}", motto) + " " + lowered;
}

// === Public API ===

/**
 * Get a random fallback commentary line based on move context.
 * If motto is provided, occasionally references it for personality flavor.
 */
export function getFallbackCommentary(context: FallbackContext): string {
  const templates = TEMPLATE_MAP[context.moveType] ?? QUIET_TEMPLATES;
  const template = templates[Math.floor(Math.random() * templates.length)];
  return applyMottoFlavor(template, context.motto);
}

/**
 * Get a random commentary line for the random-legal-move fallback.
 * Used when all 3 LLM retries fail and we pick a random legal move.
 */
export function getFallbackMoveCommentary(): string {
  return FALLBACK_MOVE_TEMPLATES[
    Math.floor(Math.random() * FALLBACK_MOVE_TEMPLATES.length)
  ];
}

/**
 * Determine the move type from context for template selection.
 */
export function classifyMoveType(
  isCapture: boolean,
  isCheck: boolean,
  isCannon: boolean,
): FallbackContext["moveType"] {
  if (isCannon && isCapture) return "cannon_capture";
  if (isCheck) return "check";
  if (isCapture) return "capture";
  return "quiet";
}

/** Total number of unique templates across all categories */
export const TOTAL_TEMPLATE_COUNT =
  CAPTURE_TEMPLATES.length +
  CHECK_TEMPLATES.length +
  CANNON_CAPTURE_TEMPLATES.length +
  ADVANCE_TEMPLATES.length +
  RETREAT_TEMPLATES.length +
  QUIET_TEMPLATES.length +
  FALLBACK_MOVE_TEMPLATES.length;
