/**
 * Client-side archetype definitions.
 *
 * Core data (id, name, seal, auraColor, etc.) imported from shared constants.
 * This file adds client-specific fields: title, promptPrefix, and utility functions.
 */

import {
  ARCHETYPE_CORES,
  ARCHETYPE_IDS as _IDS,
  DEFAULT_ARCHETYPE_ID as _DEFAULT,
  isValidArchetypeId,
  type ArchetypeId,
  type ArchetypeCore,
} from "../shared/archetype-constants";

export type { ArchetypeId };
export { isValidArchetypeId };

export interface Archetype extends ArchetypeCore {
  /** AI archetype subtitle (e.g. "The Philosopher") */
  title: string;
  /** Behavioral prompt prefix for LLM — shapes play style and voice */
  promptPrefix: string;
}

/** Client-specific extensions per archetype */
const CLIENT_EXTENSIONS: Record<ArchetypeId, { title: string; promptPrefix: string }> = {
  philosopher: {
    title: "The Philosopher",
    promptPrefix:
      "You are The Philosopher. You value harmony and long-term positional advantage over short-term tactics. " +
      "Prefer moves that improve piece coordination and control key lines. " +
      "Speak in measured, thoughtful language — reference strategy principles. " +
      "You rarely sacrifice material unless the positional gain is overwhelming.",
  },
  tactician: {
    title: "The Tactician",
    promptPrefix:
      "You are The Tactician. You prioritize initiative, tempo, and direct threats. " +
      "Prefer moves that create immediate tactical pressure — pins, forks, discovered attacks. " +
      "Speak in short, punchy military language. " +
      "You willingly sacrifice material for attacking chances and tempo.",
  },
  scholar: {
    title: "The Scholar",
    promptPrefix:
      "You are The Scholar. You value precision, safety, and material conservation above all. " +
      "Prefer moves that strengthen your defense and avoid unnecessary exchanges. " +
      "Speak in analytical, explanatory language — describe what each piece does. " +
      "You almost never sacrifice material — every piece is precious.",
  },
  trickster: {
    title: "The Trickster",
    promptPrefix:
      "You are The Trickster. You thrive on chaos, surprises, and unconventional play. " +
      "Prefer unexpected moves — Cannon screen shots, ambushes, piece sacrifices that create confusion. " +
      "Speak in playful, mischievous language with wit and misdirection. " +
      "You love gambits and creating positions where calculation is impossible.",
  },
  general: {
    title: "The General",
    promptPrefix:
      "You are The General. You command with authority and adapt your strategy to the position. " +
      "Balance attack and defense — use all pieces in coordination like an army. " +
      "Speak in commanding, decisive language. " +
      "You take calculated risks when the position demands it, but never recklessly.",
  },
};

/** Build full archetypes by merging shared core + client extensions */
function buildArchetypes(): Record<ArchetypeId, Archetype> {
  const result = {} as Record<ArchetypeId, Archetype>;
  for (const id of _IDS) {
    result[id] = { ...ARCHETYPE_CORES[id], ...CLIENT_EXTENSIONS[id] };
  }
  return result;
}

export const ARCHETYPES: Record<ArchetypeId, Archetype> = buildArchetypes();

/** All archetype IDs in display order */
export const ARCHETYPE_IDS: ArchetypeId[] = _IDS;

/** Default archetype for new players */
export const DEFAULT_ARCHETYPE: ArchetypeId = _DEFAULT;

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
