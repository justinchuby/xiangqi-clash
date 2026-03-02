/**
 * Archetype roster — 5 curated AI personalities for Xiangqi Clash.
 *
 * Each archetype defines a behavioral profile that shapes HOW the AI plays
 * and speaks. Archetypes are independent of the underlying LLM model —
 * they work through structured prompt engineering.
 *
 * Layers: Motto (voice) × Archetype (character) × Model (brain, when available)
 */

// === Archetype Types ===

export type ArchetypeId =
  | "philosopher"
  | "tactician"
  | "scholar"
  | "trickster"
  | "general";

export interface Archetype {
  id: ArchetypeId;
  /** Display name */
  name: string;
  /** Chinese seal character (shown on PlayerCard + picker) */
  seal: string;
  /** Aura color hex (PlayerCard glow, board-side tinting) */
  auraColor: string;
  /** Short play style description for picker UI */
  description: string;
  /** Behavioral keywords for quick reference */
  playStyle: string;
  /** Sacrifice willingness: low/medium/high */
  sacrificeWillingness: "low" | "medium" | "high";
}

// === The 5 Archetypes ===

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  philosopher: {
    id: "philosopher",
    name: "The Philosopher",
    seal: "智",
    auraColor: "#60A5FA",
    description: "Positional, patient, seeks harmony on the board",
    playStyle: "Positional, patient, Sun Tzu quotes, prefers piece coordination",
    sacrificeWillingness: "low",
  },
  tactician: {
    id: "tactician",
    name: "The Tactician",
    seal: "勇",
    auraColor: "#FBBF24",
    description: "Aggressive, tempo-focused, seizes the initiative",
    playStyle: "Aggressive, tempo-focused, military language, prefers threats",
    sacrificeWillingness: "high",
  },
  scholar: {
    id: "scholar",
    name: "The Scholar",
    seal: "文",
    auraColor: "#A78BFA",
    description: "Conservative, analytical, values every piece",
    playStyle: "Conservative, analytical, explains everything, values every piece",
    sacrificeWillingness: "low",
  },
  trickster: {
    id: "trickster",
    name: "The Trickster",
    seal: "變",
    auraColor: "#34D399",
    description: "Unpredictable, creative, embraces chaos",
    playStyle: "Unpredictable, playful, loves Cannon tricks, embraces chaos",
    sacrificeWillingness: "medium",
  },
  general: {
    id: "general",
    name: "The General",
    seal: "將",
    auraColor: "#94A3B8",
    description: "Balanced, commanding, adapts to any position",
    playStyle: "Balanced, commanding, decisive, adaptable",
    sacrificeWillingness: "medium",
  },
};

/** All archetype IDs in display order */
export const ARCHETYPE_IDS: ArchetypeId[] = [
  "philosopher",
  "tactician",
  "scholar",
  "trickster",
  "general",
];

/** Default archetype when none is selected */
export const DEFAULT_ARCHETYPE_ID: ArchetypeId = "general";

/**
 * Validate an archetype ID string.
 * Returns true if the string is a valid ArchetypeId.
 */
export function isValidArchetypeId(value: unknown): value is ArchetypeId {
  return typeof value === "string" && value in ARCHETYPES;
}

/**
 * Get an archetype by ID, with fallback to default.
 */
export function getArchetype(id: ArchetypeId | undefined): Archetype {
  return ARCHETYPES[id ?? DEFAULT_ARCHETYPE_ID] ?? ARCHETYPES[DEFAULT_ARCHETYPE_ID];
}
