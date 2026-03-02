/**
 * Archetype roster — AI character profiles with visual identity.
 *
 * Each archetype defines a behavioral profile (play style, voice),
 * visual identity (seal, aura color), and curated metadata.
 * These are prompt-engineered behavioral differences — NOT simulations.
 *
 * Archetypes are the CHARACTER layer (how the AI plays).
 * Mottos are the VOICE layer (how the AI talks).
 * Model selection (when available) is the BRAIN layer.
 */

export interface Archetype {
  /** Unique identifier */
  id: ArchetypeId;
  /** Display name */
  name: string;
  /** Chinese seal character */
  seal: string;
  /** Aura hex color */
  auraColor: string;
  /** One-line play style description */
  playStyle: string;
  /** AI archetype subtitle (e.g. "The Philosopher") */
  title: string;
  /** Short description for picker detail view */
  description: string;
  /** Behavioral prompt prefix for LLM — shapes play style and voice */
  promptPrefix: string;
}

export type ArchetypeId =
  | "philosopher"
  | "tactician"
  | "scholar"
  | "trickster"
  | "general";

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  philosopher: {
    id: "philosopher",
    name: "The Philosopher",
    seal: "智",
    auraColor: "#60A5FA",
    playStyle: "Positional, patient — finds harmony in the position",
    title: "The Philosopher",
    description: "Positional, patient — finds harmony in the position",
    promptPrefix:
      "You are The Philosopher. You value harmony and long-term positional advantage over short-term tactics. " +
      "Prefer moves that improve piece coordination and control key lines. " +
      "Speak in measured, thoughtful language — reference strategy principles. " +
      "You rarely sacrifice material unless the positional gain is overwhelming.",
  },
  tactician: {
    id: "tactician",
    name: "The Tactician",
    seal: "勇",
    auraColor: "#FBBF24",
    playStyle: "Aggressive, tempo-focused — trades willingly for initiative",
    title: "The Tactician",
    description: "Aggressive, tempo-focused — trades willingly for initiative",
    promptPrefix:
      "You are The Tactician. You prioritize initiative, tempo, and direct threats. " +
      "Prefer moves that create immediate tactical pressure — pins, forks, discovered attacks. " +
      "Speak in short, punchy military language. " +
      "You willingly sacrifice material for attacking chances and tempo.",
  },
  scholar: {
    id: "scholar",
    name: "The Scholar",
    seal: "文",
    auraColor: "#A78BFA",
    playStyle: "Conservative, defensive — values every piece",
    title: "The Scholar",
    description: "Conservative, defensive — values every piece",
    promptPrefix:
      "You are The Scholar. You value precision, safety, and material conservation above all. " +
      "Prefer moves that strengthen your defense and avoid unnecessary exchanges. " +
      "Speak in analytical, explanatory language — describe what each piece does. " +
      "You almost never sacrifice material — every piece is precious.",
  },
  trickster: {
    id: "trickster",
    name: "The Trickster",
    seal: "變",
    auraColor: "#34D399",
    playStyle: "Unpredictable, creative — loves chaos and screen shots",
    title: "The Trickster",
    description: "Unpredictable, creative — loves chaos and screen shots",
    promptPrefix:
      "You are The Trickster. You thrive on chaos, surprises, and unconventional play. " +
      "Prefer unexpected moves — Cannon screen shots, ambushes, piece sacrifices that create confusion. " +
      "Speak in playful, mischievous language with wit and misdirection. " +
      "You love gambits and creating positions where calculation is impossible.",
  },
  general: {
    id: "general",
    name: "The General",
    seal: "將",
    auraColor: "#94A3B8",
    playStyle: "Balanced, authoritative — adapts to any position",
    title: "The General",
    description: "Balanced, authoritative — adapts to any position",
    promptPrefix:
      "You are The General. You command with authority and adapt your strategy to the position. " +
      "Balance attack and defense — use all pieces in coordination like an army. " +
      "Speak in commanding, decisive language. " +
      "You take calculated risks when the position demands it, but never recklessly.",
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

/** Default archetype for new players */
export const DEFAULT_ARCHETYPE: ArchetypeId = "general";

/** Get archetype by ID, fallback to General */
export function getArchetype(id: ArchetypeId | undefined): Archetype {
  return ARCHETYPES[id ?? DEFAULT_ARCHETYPE] ?? ARCHETYPES[DEFAULT_ARCHETYPE];
}

/** Pick a random archetype (for Quick Start). */
export function getRandomArchetype(): ArchetypeId {
  return ARCHETYPE_IDS[Math.floor(Math.random() * ARCHETYPE_IDS.length)];
}

/** Pick a contrasting archetype for the rival (never the same). */
export function getContrastingArchetype(userArchetype: ArchetypeId): ArchetypeId {
  const contrasts: Record<ArchetypeId, ArchetypeId[]> = {
    philosopher: ["tactician", "trickster"],
    tactician: ["philosopher", "scholar"],
    scholar: ["trickster", "tactician"],
    trickster: ["scholar", "philosopher"],
    general: ["trickster", "tactician"],
  };
  const preferred = contrasts[userArchetype];
  return preferred[Math.floor(Math.random() * preferred.length)];
}
