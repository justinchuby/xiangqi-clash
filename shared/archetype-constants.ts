/**
 * Shared archetype constants — single source of truth for both client and server.
 *
 * Contains: type definitions, visual identity (id, name, seal, auraColor),
 * display order, and validation. Client and server extend these with
 * layer-specific fields (promptPrefix for client, sacrificeWillingness for server).
 */

export type ArchetypeId =
  | "philosopher"
  | "tactician"
  | "scholar"
  | "trickster"
  | "general";

/** Core archetype data shared between client and server */
export interface ArchetypeCore {
  id: ArchetypeId;
  name: string;
  seal: string;
  auraColor: string;
  description: string;
  playStyle: string;
}

/** Core archetype data — visual identity + metadata */
export const ARCHETYPE_CORES: Record<ArchetypeId, ArchetypeCore> = {
  philosopher: {
    id: "philosopher",
    name: "The Philosopher",
    seal: "智",
    auraColor: "#60A5FA",
    description: "Positional, patient, seeks harmony on the board",
    playStyle: "Positional, patient, Sun Tzu quotes, prefers piece coordination",
  },
  tactician: {
    id: "tactician",
    name: "The Tactician",
    seal: "勇",
    auraColor: "#FBBF24",
    description: "Aggressive, tempo-focused, seizes the initiative",
    playStyle: "Aggressive, tempo-focused, military language, prefers threats",
  },
  scholar: {
    id: "scholar",
    name: "The Scholar",
    seal: "文",
    auraColor: "#A78BFA",
    description: "Conservative, analytical, values every piece",
    playStyle: "Conservative, analytical, explains everything, values every piece",
  },
  trickster: {
    id: "trickster",
    name: "The Trickster",
    seal: "變",
    auraColor: "#34D399",
    description: "Unpredictable, creative, embraces chaos",
    playStyle: "Unpredictable, playful, loves Cannon tricks, embraces chaos",
  },
  general: {
    id: "general",
    name: "The General",
    seal: "將",
    auraColor: "#94A3B8",
    description: "Balanced, commanding, adapts to any position",
    playStyle: "Balanced, commanding, decisive, adaptable",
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

/** Validate an archetype ID string */
export function isValidArchetypeId(value: unknown): value is ArchetypeId {
  return typeof value === "string" && value in ARCHETYPE_CORES;
}
