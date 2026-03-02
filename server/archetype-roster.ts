/**
 * Server-side archetype roster.
 *
 * Core data (id, name, seal, auraColor, etc.) imported from shared constants.
 * This file adds server-specific fields: sacrificeWillingness for game AI.
 */

import {
  ARCHETYPE_CORES,
  ARCHETYPE_IDS as _IDS,
  DEFAULT_ARCHETYPE_ID,
  isValidArchetypeId,
  type ArchetypeId,
  type ArchetypeCore,
} from "../shared/archetype-constants.js";

export type { ArchetypeId, ArchetypeCore };
export { DEFAULT_ARCHETYPE_ID, isValidArchetypeId };

export interface Archetype extends ArchetypeCore {
  /** Sacrifice willingness: low/medium/high */
  sacrificeWillingness: "low" | "medium" | "high";
}

/** Server-specific extensions per archetype */
const SERVER_EXTENSIONS: Record<ArchetypeId, { sacrificeWillingness: "low" | "medium" | "high" }> = {
  philosopher: { sacrificeWillingness: "low" },
  tactician: { sacrificeWillingness: "high" },
  scholar: { sacrificeWillingness: "low" },
  trickster: { sacrificeWillingness: "medium" },
  general: { sacrificeWillingness: "medium" },
};

/** Build full archetypes by merging shared core + server extensions */
function buildArchetypes(): Record<ArchetypeId, Archetype> {
  const result = {} as Record<ArchetypeId, Archetype>;
  for (const id of _IDS) {
    result[id] = { ...ARCHETYPE_CORES[id], ...SERVER_EXTENSIONS[id] };
  }
  return result;
}

export const ARCHETYPES: Record<ArchetypeId, Archetype> = buildArchetypes();

/** All archetype IDs in display order */
export const ARCHETYPE_IDS: ArchetypeId[] = _IDS;

/**
 * Get an archetype by ID, with fallback to default.
 */
export function getArchetype(id: ArchetypeId | undefined): Archetype {
  return ARCHETYPES[id ?? DEFAULT_ARCHETYPE_ID] ?? ARCHETYPES[DEFAULT_ARCHETYPE_ID];
}
