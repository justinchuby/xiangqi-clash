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

// === Quality-aware archetype voice lines ===

/**
 * Micro-fiction lines for notable move qualities (brilliant/great/mistake/blunder).
 * Each archetype has 2-3 variants per quality level. These fire in engine-only mode
 * when moveQuality is notable, OVERRIDING the move-type template.
 *
 * Quality bar: if you read the line without the archetype label, you should
 * still know who said it.
 */
const ARCHETYPE_QUALITY_VOICE: Record<string, Record<string, string[]>> = {
  philosopher: {
    brilliant: [
      "Even the wisest general loses a battle to learn the shape of war — but this was no loss.",
      "Sun Tzu wrote: 'Let your plans be dark as night, then strike like a thunderbolt.' Witness.",
      "The river bends, and those who flow with it arrive first. A move of profound harmony.",
    ],
    great: [
      "The Way reveals itself to those with patience. This move follows the Way.",
      "Balance is not stillness — it is motion in perfect proportion. Well played.",
    ],
    mistake: [
      "Even the philosopher's garden has weeds. This move... requires contemplation.",
      "The river sometimes carries us where we did not intend. A humbling moment.",
      "Sun Tzu also wrote of defeat. One must know it to transcend it.",
    ],
    blunder: [
      "The crane steps into the snare. A grave departure from the path of wisdom.",
      "Disharmony. The position fractures like ice in spring — not gently.",
    ],
  },
  tactician: {
    brilliant: [
      "STRIKE! That's what battlefield command looks like. No hesitation.",
      "The enemy's defenses crumble. This is why we attack — FORWARD!",
    ],
    great: [
      "The battlefield belongs to the bold! Solid execution.",
      "Every attack needs a breakthrough moment. This was it.",
    ],
    mistake: [
      "Tactical retreat? No — tactical DISASTER. Regroup! NOW!",
      "The assault faltered. But a warrior learns from every wound.",
    ],
    blunder: [
      "Catastrophic. The line is broken and the reserves are spent.",
      "A commander who loses discipline loses battles. This proves it.",
      "No retreat covers this blunder. The enemy smells blood.",
    ],
  },
  scholar: {
    brilliant: [
      "Remarkable. The analysis confirms: this move defied probability and succeeded.",
      "Hypothesis: a sacrifice here loses material. Result: hypothesis disproven spectacularly.",
    ],
    great: [
      "The mathematics of this position have shifted favorably. A well-calculated move.",
      "Upon careful analysis — yes, this was the optimal continuation.",
    ],
    mistake: [
      "Hypothesis disproven. Adjusting analysis parameters... this is concerning.",
      "The error is clear in retrospect. The variations demanded more precision.",
      "A miscalculation. The equations did not account for this line.",
    ],
    blunder: [
      "Critical error. All defensive calculations invalidated in a single move.",
      "The mathematics are catastrophic. Every variable now favors the opponent.",
    ],
  },
  trickster: {
    brilliant: [
      "Did ANYONE see that coming? Because I barely did — and I made the move!",
      "Chaos doesn't apologize. It just rearranges things! Beautifully, this time.",
      "The audience gasps! The Cannon had a secret, and NOW you know it!",
    ],
    great: [
      "Ooh, that's a good one! Even I'm impressed, and I'm easily bored.",
      "Watch closely — the trick only works if you don't blink!",
    ],
    mistake: [
      "Oops. Well, chaos doesn't apologize — it just rearranges things!",
      "That... was not the trick I planned. But the show must go on!",
    ],
    blunder: [
      "Okay, THAT was not part of the act. The audience is throwing things!",
      "Even the best tricksters fumble the coin sometimes. This was... dramatic.",
    ],
  },
  general: {
    brilliant: [
      "A decisive stroke. This is where discipline meets inspiration.",
      "By my command — the battlefield bends to superior strategy.",
    ],
    great: [
      "Adapt and overcome. This move proves the strategy is sound.",
      "The position demanded action. The response was exemplary.",
    ],
    mistake: [
      "A setback. But a setback is not a defeat. Recalibrate.",
      "Discipline faltered for a moment. The ranks must reform.",
    ],
    blunder: [
      "Unacceptable. A commander cannot afford this. Damage control — NOW.",
      "The line has collapsed. Every reserve must be committed to recovery.",
    ],
  },
};

/**
 * Generic quality commentary for when no archetype is set.
 * Still quality-aware, just voice-neutral.
 */
const GENERIC_QUALITY_TEMPLATES: Record<string, string[]> = {
  brilliant: [
    "A stunning sacrifice that reshapes the entire game!",
    "Brilliance — material given up for a devastating advantage.",
    "An extraordinary move that defies conventional wisdom.",
  ],
  great: [
    "An excellent move — the position improves significantly.",
    "Strong play! The advantage grows with this decision.",
  ],
  mistake: [
    "A costly misstep — the position deteriorates.",
    "That may prove to be a turning point... for the worse.",
  ],
  blunder: [
    "A grave error! The position collapses.",
    "A devastating blunder that shifts the entire game.",
    "The advantage swings violently after that miscalculation.",
  ],
};

// === Human-move reaction templates ===

/**
 * Second-person reaction templates used when the AI reacts to a HUMAN player's move.
 * These use 'you/your' for personal address — the AI is talking TO the human.
 */
const HUMAN_REACTION_TEMPLATES: Record<string, string[]> = {
  capture: [
    "Bold capture! You're playing with confidence.",
    "You took that piece decisively. I see your intent.",
    "Your exchange shifts the board — let's see if it holds.",
    "A capture that shows your hand. Interesting choice.",
  ],
  check: [
    "Check! You're pushing me hard.",
    "A direct check — you're not holding back.",
    "You've put my General under pressure. Well played.",
    "Check! Your aggression is noted.",
  ],
  cannon_capture: [
    "Your Cannon strikes through the screen — impressive!",
    "You found the Cannon line! That's the kind of move I respect.",
    "A classic Cannon capture. You know your Xiangqi.",
  ],
  quiet: [
    "A quiet move. Are you setting something up?",
    "Interesting — you chose patience over action.",
    "You're developing slowly. I wonder what you're planning.",
    "A subtle move. Let's see where this goes.",
  ],
  advance: [
    "You're pushing forward. I like the aggression.",
    "An ambitious advance — you're claiming territory.",
    "You march forward with purpose. Let's see if you can hold it.",
  ],
  retreat: [
    "Pulling back? Wise — or are you luring me in?",
    "A retreat. Careful, or I'll seize the initiative.",
    "You regroup. Patience can be a weapon too.",
  ],
};

/**
 * Get a human-reaction commentary line based on move type.
 * Uses second-person address for personal feel.
 */
function getHumanReactionCommentary(moveType: string): string {
  const templates = HUMAN_REACTION_TEMPLATES[moveType] ?? HUMAN_REACTION_TEMPLATES.quiet;
  return templates[Math.floor(Math.random() * templates.length)];
}

/** Total count of human reaction templates */
export const HUMAN_REACTION_TEMPLATE_COUNT = Object.values(HUMAN_REACTION_TEMPLATES)
  .reduce((sum, arr) => sum + arr.length, 0);

/**
 * Try to get a quality-aware commentary line.
 * Returns null if moveQuality is not notable or no match found.
 */
function getQualityCommentary(
  moveQuality?: string,
  archetypeId?: string,
): string | null {
  if (!moveQuality) return null;
  // Only fire for notable qualities
  if (moveQuality !== "brilliant" && moveQuality !== "great" &&
      moveQuality !== "mistake" && moveQuality !== "blunder") return null;

  // Try archetype-specific quality voice first
  if (archetypeId) {
    const voice = ARCHETYPE_QUALITY_VOICE[archetypeId];
    if (voice) {
      const lines = voice[moveQuality];
      if (lines && lines.length > 0) {
        return lines[Math.floor(Math.random() * lines.length)];
      }
    }
  }

  // Fall back to generic quality templates
  const generic = GENERIC_QUALITY_TEMPLATES[moveQuality];
  if (generic && generic.length > 0) {
    return generic[Math.floor(Math.random() * generic.length)];
  }

  return null;
}

// === Public API ===

/**
 * Get a random fallback commentary line based on move context.
 * If motto is provided, occasionally references it for personality flavor.
 * If archetypeId is provided, occasionally uses archetype-voiced alternatives.
 */
export function getFallbackCommentary(context: FallbackContext): string {
  // Human-move reactions use second-person templates for personal address
  if (context.isHumanMove) {
    // Quality-aware still takes priority for notable human moves
    const qualityLine = getQualityCommentary(context.moveQuality, context.archetypeId);
    if (qualityLine) return qualityLine;
    return getHumanReactionCommentary(context.moveType);
  }

  // Quality-aware commentary takes priority for notable moves
  const qualityLine = getQualityCommentary(context.moveQuality, context.archetypeId);
  if (qualityLine) {
    return applyMottoFlavor(qualityLine, context.motto);
  }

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
  FALLBACK_MOVE_TEMPLATES.length +
  HUMAN_REACTION_TEMPLATE_COUNT;
