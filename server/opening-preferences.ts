/**
 * Opening preferences for server-side prompt injection.
 *
 * Maps each archetype to their preferred Xiangqi openings.
 * Injected into LLM system prompts as soft suggestions.
 * Source of truth is the client-side opening-book.ts;
 * this module provides a lightweight server-side summary.
 *
 * Phase 16.
 */

import type { ArchetypeId } from "./archetype-roster.js";

// === Opening Preference Data ===

interface OpeningPreference {
  name: string;
  nameCN: string;
  affinity: number;
}

/**
 * Top preferred openings per archetype (affinity ≥ 0.7).
 * Derived from opening-book.ts affinity data.
 * Only includes entries that would meaningfully influence prompt behavior.
 */
const ARCHETYPE_OPENINGS: Record<ArchetypeId, OpeningPreference[]> = {
  philosopher: [
    { name: "Screen Horse Defense", nameCN: "屏风马", affinity: 0.9 },
    { name: "Elephant Opening", nameCN: "飞象局", affinity: 0.9 },
    { name: "Screen Horse with Left Cannon", nameCN: "屏风马左炮", affinity: 0.8 },
    { name: "Left Elephant Opening", nameCN: "左象飞", affinity: 0.7 },
    { name: "Iron Bolt Defense", nameCN: "铁门栓", affinity: 0.7 },
  ],
  tactician: [
    { name: "Central Cannon", nameCN: "中炮", affinity: 0.9 },
    { name: "Central Cannon Chariot Patrol", nameCN: "中炮巡河车", affinity: 0.9 },
    { name: "Counter Central Cannon", nameCN: "对中炮", affinity: 0.8 },
    { name: "Central Cannon with Left Horse", nameCN: "中炮左马", affinity: 0.8 },
    { name: "Central Cannon with Ranked Chariot", nameCN: "中炮横车", affinity: 0.8 },
    { name: "Five-Seven Cannon", nameCN: "五七炮", affinity: 0.8 },
    { name: "Dragon Opening", nameCN: "龙形开局", affinity: 0.8 },
    { name: "Cannon Head Pawn", nameCN: "当头炮", affinity: 0.8 },
  ],
  scholar: [
    { name: "Iron Bolt Defense", nameCN: "铁门栓", affinity: 0.9 },
    { name: "Left Elephant Opening", nameCN: "左象飞", affinity: 0.9 },
    { name: "Advisor Opening", nameCN: "上仕局", affinity: 0.8 },
    { name: "Left Elephant Defense", nameCN: "左象防御", affinity: 0.8 },
    { name: "Elephant Opening", nameCN: "飞象局", affinity: 0.7 },
    { name: "Sandwiched Horse", nameCN: "夹马", affinity: 0.7 },
    { name: "Nine-Tail Turtle", nameCN: "九尾龟", affinity: 0.7 },
  ],
  trickster: [
    { name: "Left Side Cannon", nameCN: "金钩炮", affinity: 0.9 },
    { name: "Reverse Cannon", nameCN: "逆手炮", affinity: 0.9 },
    { name: "Turtle Back Cannon", nameCN: "龟背炮", affinity: 0.9 },
    { name: "Ghost Head Knife", nameCN: "鬼头刀", affinity: 0.9 },
    { name: "Double-Headed Snake", nameCN: "双头蛇", affinity: 0.8 },
    { name: "Right Side Cannon", nameCN: "过宫炮", affinity: 0.8 },
    { name: "Angel Sword", nameCN: "天仙剑", affinity: 0.8 },
    { name: "Palace Corner Cannon", nameCN: "士角炮", affinity: 0.7 },
    { name: "Edge Pawn Opening", nameCN: "边兵开局", affinity: 0.7 },
  ],
  general: [
    { name: "Pawn Opening", nameCN: "仙人指路", affinity: 0.8 },
    { name: "Single Horse Opening", nameCN: "单马开局", affinity: 0.8 },
    { name: "Pawn Opening into Central Cannon", nameCN: "仙人指路转中炮", affinity: 0.7 },
    { name: "Pawn Opening into Horse Defense", nameCN: "仙人指路对马", affinity: 0.7 },
    { name: "Slow Chariot Opening", nameCN: "缓开车", affinity: 0.7 },
  ],
};

/**
 * Build the opening preference prompt block for an archetype.
 * Returns a soft suggestion injected into the system prompt.
 *
 * For Trickster: ~20% of the time, suggests playing AGAINST preferences
 * (meta-subversion — the Trickster surprises even themselves).
 */
export function buildOpeningPreferenceBlock(archetypeId?: ArchetypeId): string {
  if (!archetypeId) return "";

  const prefs = ARCHETYPE_OPENINGS[archetypeId];
  if (!prefs || prefs.length === 0) return "";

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

  // Top 3 openings for the prompt
  const top = prefs.slice(0, 3);
  const openingList = top
    .map((o) => `${o.name} (${o.nameCN})`)
    .join(", ");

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
 */
export function getOpeningPreferenceNames(
  archetypeId: ArchetypeId,
  count = 3,
): string[] {
  const prefs = ARCHETYPE_OPENINGS[archetypeId] ?? [];
  return prefs.slice(0, count).map((o) => `${o.name} (${o.nameCN})`);
}
