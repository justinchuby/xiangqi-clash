/**
 * Opening preferences for server-side prompt injection.
 *
 * Maps each archetype to their preferred Xiangqi openings.
 * Injected into LLM system prompts as soft suggestions.
 *
 * Imports directly from client-side opening-book.ts (single source of truth).
 * No manual duplication — CR-M2 compliance.
 *
 * Phase 16.
 */

import type { ArchetypeId } from "./archetype-roster.js";
import {
  getPreferredOpenings,
  getOpeningNamesForPrompt,
} from "../src/data/opening-book.js";

/**
 * Build the opening preference prompt block for an archetype.
 * Returns a soft suggestion injected into the system prompt.
 *
 * For Trickster: ~20% of the time, suggests playing AGAINST preferences
 * (meta-subversion — the Trickster surprises even themselves).
 */
export function buildOpeningPreferenceBlock(archetypeId?: ArchetypeId): string {
  if (!archetypeId) return "";

  const prefs = getPreferredOpenings(archetypeId as string);
  if (prefs.length === 0) return "";

  // Trickster meta-subversion: ~20% chance to suggest playing against type
  if (archetypeId === "trickster" && Math.random() < 0.2) {
    return `<opening_preference>
Your preferred openings include unorthodox and tricky systems — but today,
subvert expectations. Consider playing a CONVENTIONAL opening instead.
The greatest trick is making your opponent prepare for chaos, then playing solidly.
Openings like the Central Cannon (中炮) or Elephant Opening (飞象局) will surprise
anyone who expects your usual creativity.
</opening_preference>`;
  }

  // Top 3 openings for the prompt (derived from client book — single source of truth)
  const openingList = getOpeningNamesForPrompt(archetypeId as string, 3).join(", ");
  const styleHint = getStyleHint(archetypeId);

  return `<opening_preference>
Your preferred openings: ${openingList}.
${styleHint}
These are SUGGESTIONS, not mandates. Choose the opening that fits the position and your intuition.
If your opponent's first move changes the best plan, adapt freely.
</opening_preference>`;
}

/** Get archetype-specific style guidance for openings */
function getStyleHint(archetypeId: ArchetypeId): string {
  switch (archetypeId) {
    case "philosopher":
      return "You favor positional, patient openings that build harmony before committing to a plan.";
    case "tactician":
      return "You favor aggressive, tempo-focused openings that seize the initiative from move one.";
    case "scholar":
      return "You favor defensive, solid openings that ensure king safety before any aggression.";
    case "trickster":
      return "You favor unorthodox, surprising openings that create confusion and unusual positions.";
    case "general":
      return "You favor flexible openings that keep options open and adapt to the opponent's play.";
  }
}

/**
 * Get the opening preference names for an archetype (for non-prompt uses).
 * Delegates to client-side opening book (single source of truth).
 */
export function getOpeningPreferenceNames(
  archetypeId: ArchetypeId,
  count = 3,
): string[] {
  return getOpeningNamesForPrompt(archetypeId as string, count);
}
