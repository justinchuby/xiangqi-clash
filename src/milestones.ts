/**
 * Archetype-specific milestones — character-flavored achievements.
 *
 * 5 milestones, one per archetype, computable from match history data.
 * These are REAL achievements based on actual game data — not simulated.
 *
 * Philosopher: "The Long Game" — win a 40+ move game
 * Tactician: "Blitz Commander" — win in under 15 moves
 * Scholar: "Minimal Losses" — win while losing ≤2 pieces
 * Trickster: "Controlled Chaos" — win despite 2+ blunders
 * General: "Master of All" — win with every archetype at least once
 */

import type { ArchetypeId } from "../archetypes";

export interface MilestoneDefinition {
  id: string;
  name: string;
  description: string;
  archetypeId: ArchetypeId;
  seal: string;
}

export interface MilestoneStatus {
  definition: MilestoneDefinition;
  unlocked: boolean;
}

/** Match data needed to check milestones */
export interface MatchDataForMilestones {
  winner: "red" | "black" | "draw";
  humanSide?: "red" | "black";
  humanArchetypeId?: ArchetypeId;
  moveCount: number;
  /** Number of pieces the human lost during the game */
  humanPiecesLost?: number;
  /** Number of blunders by the human */
  humanBlunders?: number;
}

export const ARCHETYPE_MILESTONES: MilestoneDefinition[] = [
  {
    id: "long-game",
    name: "The Long Game",
    description: "Win a game lasting 40+ moves as The Philosopher",
    archetypeId: "philosopher",
    seal: "智",
  },
  {
    id: "blitz-commander",
    name: "Blitz Commander",
    description: "Win in under 15 moves as The Tactician",
    archetypeId: "tactician",
    seal: "勇",
  },
  {
    id: "minimal-losses",
    name: "Minimal Losses",
    description: "Win while losing 2 or fewer pieces as The Scholar",
    archetypeId: "scholar",
    seal: "文",
  },
  {
    id: "controlled-chaos",
    name: "Controlled Chaos",
    description: "Win despite making 2+ blunders as The Trickster",
    archetypeId: "trickster",
    seal: "變",
  },
  {
    id: "master-of-all",
    name: "Master of All",
    description: "Win at least one game with every archetype",
    archetypeId: "general",
    seal: "將",
  },
];

const STORAGE_KEY = "xiangqi-clash-milestones";

/** Load unlocked milestone IDs from localStorage */
export function loadUnlockedMilestones(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const ids = JSON.parse(raw);
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

/** Save unlocked milestone IDs to localStorage */
export function saveUnlockedMilestones(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // localStorage unavailable
  }
}

/**
 * Check if a match unlocks any new milestones.
 * Returns newly unlocked milestone IDs (empty if none).
 */
export function checkMilestones(
  match: MatchDataForMilestones,
  alreadyUnlocked: Set<string>,
  /** Archetypes the player has won with (for Master of All) */
  archetypeWins: Set<ArchetypeId>,
): string[] {
  const newlyUnlocked: string[] = [];

  // Only check human wins
  if (!match.humanSide || match.winner !== match.humanSide) return newlyUnlocked;
  const arch = match.humanArchetypeId;
  if (!arch) return newlyUnlocked;

  // The Long Game — Philosopher wins 40+ moves
  if (
    !alreadyUnlocked.has("long-game") &&
    arch === "philosopher" &&
    match.moveCount >= 40
  ) {
    newlyUnlocked.push("long-game");
  }

  // Blitz Commander — Tactician wins under 15 moves
  if (
    !alreadyUnlocked.has("blitz-commander") &&
    arch === "tactician" &&
    match.moveCount < 15
  ) {
    newlyUnlocked.push("blitz-commander");
  }

  // Minimal Losses — Scholar wins losing ≤2 pieces
  if (
    !alreadyUnlocked.has("minimal-losses") &&
    arch === "scholar" &&
    match.humanPiecesLost !== undefined &&
    match.humanPiecesLost <= 2
  ) {
    newlyUnlocked.push("minimal-losses");
  }

  // Controlled Chaos — Trickster wins despite 2+ blunders
  if (
    !alreadyUnlocked.has("controlled-chaos") &&
    arch === "trickster" &&
    match.humanBlunders !== undefined &&
    match.humanBlunders >= 2
  ) {
    newlyUnlocked.push("controlled-chaos");
  }

  // Master of All — win with every archetype (General-themed but any current archetype)
  if (
    !alreadyUnlocked.has("master-of-all") &&
    archetypeWins.size >= 5
  ) {
    newlyUnlocked.push("master-of-all");
  }

  return newlyUnlocked;
}

/**
 * Get milestone status for all archetype milestones.
 */
export function getMilestoneStatuses(unlocked: Set<string>): MilestoneStatus[] {
  return ARCHETYPE_MILESTONES.map((def) => ({
    definition: def,
    unlocked: unlocked.has(def.id),
  }));
}
