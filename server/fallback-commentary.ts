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

// === Archetype voice rewrites ===

/**
 * Each archetype gets short voice-flavored alternatives for common templates.
 * Applied ~50% of the time when an archetype is set. These create REAL
 * tonal differences in engine-only mode — not simulation.
 */
const ARCHETYPE_VOICE: Record<string, Record<string, string[]>> = {
  philosopher: {
    capture: [
      "As Sun Tzu wrote: 'In the midst of chaos, there is opportunity.'",
      "The exchange reveals the deeper truth of this position.",
      "Harmony demands sacrifice — this trade restores balance.",
    ],
    check: [
      "The river of fate flows toward the General...",
      "Pressure, like water, finds every crack in the defense.",
    ],
    quiet: [
      "Patience reveals what haste conceals.",
      "The wise player builds before they strike.",
      "In stillness, the position speaks its truth.",
    ],
  },
  tactician: {
    capture: [
      "Strike! No hesitation, no mercy.",
      "The attack sharpens with every exchange.",
      "One less defender. The assault continues.",
    ],
    check: [
      "Check! Press the advantage — no retreat!",
      "The General has nowhere to hide. Forward!",
    ],
    quiet: [
      "Regrouping for the next assault.",
      "Every soldier into position. The attack comes.",
      "Discipline before the charge.",
    ],
  },
  scholar: {
    capture: [
      "Upon analysis, this exchange favors our position by a narrow margin.",
      "The mathematics of this trade are... acceptable.",
      "Each captured piece changes the equation significantly.",
    ],
    check: [
      "A check that demands careful calculation of all escape routes.",
      "The General must consider every variation here.",
    ],
    quiet: [
      "Let me consider the variations... yes, this solidifies our structure.",
      "Every piece must be defended. Caution above all.",
      "The position demands patience and precision.",
    ],
  },
  trickster: {
    capture: [
      "Did you see that coming? I certainly did!",
      "Surprise! The board just got a lot more interesting.",
      "Chaos is a ladder, and we just took a step up.",
    ],
    check: [
      "Check! Watch closely — or don't. Either way, it's fun.",
      "The General dances! What an entertaining position.",
    ],
    quiet: [
      "A quiet move? Don't be fooled — the trap is set.",
      "Nothing to see here... or is there?",
      "The Cannon has a secret. You'll find out soon enough.",
    ],
  },
  general: {
    capture: [
      "A decisive exchange. The battlefield adapts.",
      "By my command — this trade serves the greater strategy.",
      "Adapt and overcome. The position demands this trade.",
    ],
    check: [
      "Check. The noose tightens under disciplined pressure.",
      "The position demanded action. The General obliges.",
    ],
    quiet: [
      "Discipline wins where impulse fails.",
      "The position shifts. We adapt accordingly.",
      "A measured response to an evolving battlefield.",
    ],
  },
};

/**
 * Try to replace the template with an archetype-voiced alternative.
 * ~50% chance when archetype is set and a matching voice exists.
 */
function applyArchetypeVoice(
  template: string,
  moveType: string,
  archetypeId?: string,
): string {
  if (!archetypeId || Math.random() > 0.5) return template;
  const voice = ARCHETYPE_VOICE[archetypeId];
  if (!voice) return template;
  // Map move types to voice categories (collapse similar types)
  const voiceKey =
    moveType === "cannon_capture" ? "capture" :
    moveType === "advance" || moveType === "retreat" ? "quiet" :
    moveType;
  const alternatives = voice[voiceKey];
  if (!alternatives || alternatives.length === 0) return template;
  return alternatives[Math.floor(Math.random() * alternatives.length)];
}

// === Public API ===

/**
 * Get a random fallback commentary line based on move context.
 * If motto is provided, occasionally references it for personality flavor.
 * If archetypeId is provided, occasionally uses archetype-voiced alternatives.
 */
export function getFallbackCommentary(context: FallbackContext): string {
  const templates = TEMPLATE_MAP[context.moveType] ?? QUIET_TEMPLATES;
  const template = templates[Math.floor(Math.random() * templates.length)];
  const voiced = applyArchetypeVoice(template, context.moveType, context.archetypeId);
  return applyMottoFlavor(voiced, context.motto);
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
