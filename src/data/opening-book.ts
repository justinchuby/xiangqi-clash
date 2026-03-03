/**
 * Xiangqi Opening Book — ~40 essential openings with archetype affinities.
 *
 * Static TypeScript module. Each entry includes:
 * - English + Chinese names
 * - Classification (aggressive/positional/defensive/flexible/unorthodox)
 * - Move sequence (UCCI format, Red perspective unless noted)
 * - Archetype affinities (0.0-1.0 per archetype)
 * - Description + cultural context
 *
 * Used by:
 * - Client: trie-based detection (opening-detection.ts)
 * - Server: prompt injection for archetype opening preferences
 *
 * Phase 16.
 */

import type { ArchetypeId } from "../archetypes";

// === Types ===

export type OpeningClassification =
  | "aggressive"
  | "positional"
  | "defensive"
  | "flexible"
  | "unorthodox";

export interface OpeningEntry {
  /** Unique identifier */
  id: string;
  /** English name */
  name: string;
  /** Chinese name */
  nameCN: string;
  /** Opening classification */
  classification: OpeningClassification;
  /** Move sequence in UCCI format (from starting position) */
  moves: string[];
  /** Per-archetype affinity (0.0 = avoid, 1.0 = signature) */
  affinities: Record<ArchetypeId, number>;
  /** Short description of the opening's character */
  description: string;
  /** Cultural/historical context */
  culturalNote: string;
  /** Parent opening ID (for sub-variations) */
  parentId?: string;
}

// === Opening Database ===

export const OPENINGS: OpeningEntry[] = [
  // ============================================================
  // RED OPENINGS — Central Cannon Systems (中炮)
  // ============================================================
  {
    id: "central-cannon",
    name: "Central Cannon",
    nameCN: "中炮",
    classification: "aggressive",
    moves: ["h2e2"],
    affinities: { philosopher: 0.3, tactician: 0.9, scholar: 0.2, trickster: 0.4, general: 0.6 },
    description: "Red's most aggressive opening — the cannon immediately targets the center.",
    culturalNote: "The Central Cannon (中炮) is the most popular opening in professional Xiangqi, dating back centuries.",
  },
  {
    id: "central-cannon-left-horse",
    name: "Central Cannon with Left Horse",
    nameCN: "中炮左马",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "b0c2"],
    affinities: { philosopher: 0.3, tactician: 0.8, scholar: 0.3, trickster: 0.3, general: 0.6 },
    description: "Central Cannon followed by developing the left horse — a tempo-focused attack setup.",
    culturalNote: "Left horse development after Central Cannon is the classical attacking sequence.",
    parentId: "central-cannon",
  },
  {
    id: "central-cannon-right-horse",
    name: "Central Cannon with Right Horse",
    nameCN: "中炮右马",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "h0g2"],
    affinities: { philosopher: 0.4, tactician: 0.7, scholar: 0.3, trickster: 0.5, general: 0.5 },
    description: "Central Cannon with right horse — a flexible attacking approach.",
    culturalNote: "The right horse variant gives Red more flexibility in choosing the attack direction.",
    parentId: "central-cannon",
  },
  {
    id: "central-cannon-chariot-patrol",
    name: "Central Cannon Chariot Patrol",
    nameCN: "中炮巡河车",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "i0h0"],
    affinities: { philosopher: 0.2, tactician: 0.9, scholar: 0.2, trickster: 0.3, general: 0.5 },
    description: "Rapid chariot development following the central cannon — maximum tempo.",
    culturalNote: "The Chariot Patrol (巡河车) positions the chariot at the river, a classic aggressive formation.",
    parentId: "central-cannon",
  },
  {
    id: "central-cannon-ranked-chariot",
    name: "Central Cannon with Ranked Chariot",
    nameCN: "中炮横车",
    classification: "aggressive",
    moves: ["h2e2", "b9c7", "i0h0", "h9g7", "h0h4"],
    affinities: { philosopher: 0.3, tactician: 0.8, scholar: 0.2, trickster: 0.4, general: 0.6 },
    description: "Chariot moves horizontally along the 4th rank to support the central cannon attack.",
    culturalNote: "The Ranked Chariot (横车) is one of the most aggressive Central Cannon formations.",
    parentId: "central-cannon",
  },

  // ============================================================
  // RED OPENINGS — Pawn Opening Systems (仙人指路)
  // ============================================================
  {
    id: "pawn-opening",
    name: "Pawn Opening",
    nameCN: "仙人指路",
    classification: "flexible",
    moves: ["g3g4"],
    affinities: { philosopher: 0.5, tactician: 0.4, scholar: 0.5, trickster: 0.6, general: 0.8 },
    description: "The Immortal's Guide — a flexible opening that tests the opponent's intent.",
    culturalNote: "仙人指路 literally means 'The Immortal Points the Way.' One of Xiangqi's oldest openings, prized for flexibility.",
  },
  {
    id: "pawn-opening-central-cannon",
    name: "Pawn Opening into Central Cannon",
    nameCN: "仙人指路转中炮",
    classification: "flexible",
    moves: ["g3g4", "c9e7", "h2e2"],
    affinities: { philosopher: 0.4, tactician: 0.7, scholar: 0.3, trickster: 0.5, general: 0.7 },
    description: "The pawn probe followed by central cannon — testing before committing.",
    culturalNote: "A transposition that lets Red see Black's intent before choosing the cannon path.",
    parentId: "pawn-opening",
  },
  {
    id: "pawn-opening-horse",
    name: "Pawn Opening into Horse Defense",
    nameCN: "仙人指路对马",
    classification: "flexible",
    moves: ["g3g4", "h9g7"],
    affinities: { philosopher: 0.5, tactician: 0.4, scholar: 0.5, trickster: 0.4, general: 0.7 },
    description: "Black responds to the pawn probe with the horse — a natural developing move.",
    culturalNote: "One of the most common response sequences, leading to complex middlegame positions.",
    parentId: "pawn-opening",
  },

  // ============================================================
  // RED OPENINGS — Elephant Opening (飞象局)
  // ============================================================
  {
    id: "elephant-opening",
    name: "Elephant Opening",
    nameCN: "飞象局",
    classification: "positional",
    moves: ["c0e2"],
    affinities: { philosopher: 0.9, tactician: 0.1, scholar: 0.7, trickster: 0.2, general: 0.5 },
    description: "A patient, positional opening — the elephant reinforces the center before committing.",
    culturalNote: "飞象局 — 'Flying Elephant' opening. Popularized in the 20th century as a solid alternative to the Central Cannon.",
  },
  {
    id: "elephant-opening-left",
    name: "Left Elephant Opening",
    nameCN: "左象飞",
    classification: "defensive",
    moves: ["g0e2"],
    affinities: { philosopher: 0.7, tactician: 0.1, scholar: 0.9, trickster: 0.2, general: 0.4 },
    description: "The left elephant develops first — a conservative, defensive approach.",
    culturalNote: "Left elephant development emphasizes king safety over initiative.",
  },

  // ============================================================
  // RED OPENINGS — Side Cannon Systems (偏炮)
  // ============================================================
  {
    id: "side-cannon-right",
    name: "Right Side Cannon",
    nameCN: "过宫炮",
    classification: "unorthodox",
    moves: ["h2f2"],
    affinities: { philosopher: 0.3, tactician: 0.4, scholar: 0.3, trickster: 0.8, general: 0.4 },
    description: "The Cross-Palace Cannon — an unusual opening that creates asymmetric positions.",
    culturalNote: "过宫炮 — 'Cross-Palace Cannon.' Less common at the top level but full of creative possibilities.",
  },
  {
    id: "side-cannon-left",
    name: "Left Side Cannon",
    nameCN: "金钩炮",
    classification: "unorthodox",
    moves: ["h2d2"],
    affinities: { philosopher: 0.2, tactician: 0.3, scholar: 0.2, trickster: 0.9, general: 0.3 },
    description: "The Gold Hook Cannon — a rare and tricky opening that surprises opponents.",
    culturalNote: "金钩炮 — 'Gold Hook Cannon.' Named for the cannon's path resembling a hook. Rarely seen in professional play.",
  },
  {
    id: "palcorner-cannon",
    name: "Palace Corner Cannon",
    nameCN: "士角炮",
    classification: "unorthodox",
    moves: ["h2f2"],
    affinities: { philosopher: 0.3, tactician: 0.3, scholar: 0.4, trickster: 0.7, general: 0.4 },
    description: "Cannon positioned at the advisor's corner — a modern strategic concept.",
    culturalNote: "士角炮 — Positions the cannon at the advisor's intersection, a flexible modern variation.",
    parentId: "side-cannon-right",
  },

  // ============================================================
  // RED OPENINGS — Reverse/Counter Cannon (逆手炮 / 顺手炮)
  // ============================================================
  {
    id: "reverse-cannon",
    name: "Reverse Cannon",
    nameCN: "逆手炮",
    classification: "unorthodox",
    moves: ["b2e2", "h9g7", "h2e5"],
    affinities: { philosopher: 0.4, tactician: 0.3, scholar: 0.3, trickster: 0.9, general: 0.3 },
    description: "Double cannon on the center file — a rare and aggressive formation.",
    culturalNote: "逆手炮 — 'Reverse Hand Cannon.' Both cannons on the central file creates maximum central pressure.",
  },
  {
    id: "same-direction-cannon",
    name: "Same Direction Cannon",
    nameCN: "顺手炮",
    classification: "aggressive",
    moves: ["h2e2", "b9e7"],
    affinities: { philosopher: 0.3, tactician: 0.7, scholar: 0.4, trickster: 0.5, general: 0.6 },
    description: "Both cannons face the same center — creates sharp tactical play.",
    culturalNote: "顺手炮 — 'Following Hand Cannon.' Both sides aim cannons at the center, leading to sharp play.",
  },
  {
    id: "opposite-direction-cannon",
    name: "Opposite Direction Cannon",
    nameCN: "列手炮",
    classification: "positional",
    moves: ["h2e2", "h9e7"],
    affinities: { philosopher: 0.6, tactician: 0.5, scholar: 0.6, trickster: 0.4, general: 0.5 },
    description: "Cannons face opposite directions — a more positional double-cannon approach.",
    culturalNote: "列手炮 — 'Arranged Hand Cannon.' Creates a more balanced, positional game.",
  },

  // ============================================================
  // RED OPENINGS — Horse Systems
  // ============================================================
  {
    id: "single-horse",
    name: "Single Horse Opening",
    nameCN: "单马开局",
    classification: "flexible",
    moves: ["b0c2"],
    affinities: { philosopher: 0.5, tactician: 0.3, scholar: 0.4, trickster: 0.5, general: 0.8 },
    description: "Horse develops first — a flexible approach that delays cannon commitment.",
    culturalNote: "单马开局 emphasizes flexibility. The horse develops before revealing the cannon plan.",
  },
  {
    id: "screen-horse",
    name: "Screen Horse Defense",
    nameCN: "屏风马",
    classification: "positional",
    moves: ["h2e2", "h9g7", "b0c2", "b9c7"],
    affinities: { philosopher: 0.9, tactician: 0.2, scholar: 0.6, trickster: 0.2, general: 0.5 },
    description: "Black's most solid defense — both horses guard the center like a screen.",
    culturalNote: "屏风马 — 'Screen Horse.' The double-horse formation creates a fortress. One of the most studied defenses.",
  },
  {
    id: "screen-horse-left-cannon",
    name: "Screen Horse with Left Cannon",
    nameCN: "屏风马左炮",
    classification: "positional",
    moves: ["h2e2", "h9g7", "b0c2", "b9c7", "a0b0", "a9b9"],
    affinities: { philosopher: 0.8, tactician: 0.3, scholar: 0.6, trickster: 0.3, general: 0.5 },
    description: "Screen Horse with chariot development — a complete positional system.",
    culturalNote: "The full Screen Horse setup with flank development is considered Black's strongest system.",
    parentId: "screen-horse",
  },

  // ============================================================
  // BLACK DEFENSES — Specialized Responses
  // ============================================================
  {
    id: "counter-cannon",
    name: "Counter Central Cannon",
    nameCN: "对中炮",
    classification: "aggressive",
    moves: ["h2e2", "b9e7"],
    affinities: { philosopher: 0.3, tactician: 0.8, scholar: 0.3, trickster: 0.5, general: 0.5 },
    description: "Black mirrors the central cannon — fighting fire with fire.",
    culturalNote: "The Counter Cannon is Black's most aggressive response, leading to sharp tactical play.",
  },
  {
    id: "sandwiched-horse",
    name: "Sandwiched Horse",
    nameCN: "夹马",
    classification: "defensive",
    moves: ["h2e2", "h9g7", "b0c2", "i9h9"],
    affinities: { philosopher: 0.5, tactician: 0.2, scholar: 0.7, trickster: 0.3, general: 0.4 },
    description: "The horse is 'sandwiched' between defending pieces — a solid defensive formation.",
    culturalNote: "夹马 — 'Clamped Horse.' Creates a tight defensive structure against the Central Cannon.",
  },
  {
    id: "left-elephant-defense",
    name: "Left Elephant Defense",
    nameCN: "左象防御",
    classification: "defensive",
    moves: ["h2e2", "g9e7"],
    affinities: { philosopher: 0.6, tactician: 0.1, scholar: 0.8, trickster: 0.1, general: 0.4 },
    description: "Black develops the elephant early — prioritizing center control and king safety.",
    culturalNote: "The elephant defense emphasizes patience and center control over counter-attack.",
  },
  {
    id: "half-way-counter",
    name: "Half-Way Counter",
    nameCN: "半途列炮",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "b0c2", "c9e7"],
    affinities: { philosopher: 0.3, tactician: 0.6, scholar: 0.5, trickster: 0.6, general: 0.5 },
    description: "Black develops the elephant to counter the cannon from the flank.",
    culturalNote: "A modern defensive idea that combines development with counter-attacking potential.",
  },

  // ============================================================
  // ADVANCED SYSTEMS — Multi-Move Setups
  // ============================================================
  {
    id: "dragon-opening",
    name: "Dragon Opening",
    nameCN: "龙形开局",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "i0h0", "i9h9", "h0h6"],
    affinities: { philosopher: 0.2, tactician: 0.8, scholar: 0.2, trickster: 0.6, general: 0.5 },
    description: "The Chariot rushes to the 6th rank — aggressive piece activity.",
    culturalNote: "Named for the Chariot's serpentine path, like a dragon crossing the river.",
  },
  {
    id: "iron-bolt",
    name: "Iron Bolt Defense",
    nameCN: "铁门栓",
    classification: "defensive",
    moves: ["h2e2", "h9g7", "b0c2", "b9c7", "a0b0", "c9e7"],
    affinities: { philosopher: 0.7, tactician: 0.1, scholar: 0.9, trickster: 0.1, general: 0.4 },
    description: "A fortress defense — all pieces coordinate to lock down the center.",
    culturalNote: "铁门栓 — 'Iron Door Bolt.' One of Black's most solid defensive formations.",
  },
  {
    id: "three-step-tiger",
    name: "Three-Step Tiger",
    nameCN: "三步虎",
    classification: "aggressive",
    moves: ["g3g4", "c9e7", "b0c2", "h9g7", "c2d4"],
    affinities: { philosopher: 0.3, tactician: 0.7, scholar: 0.2, trickster: 0.6, general: 0.6 },
    description: "Horse advances three steps to the attack point — like a tiger pouncing.",
    culturalNote: "三步虎 — 'Three-Step Tiger.' The horse charges forward aggressively in three moves.",
  },
  {
    id: "cannon-head-pawn",
    name: "Cannon Head Pawn",
    nameCN: "当头炮",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "e3e4"],
    affinities: { philosopher: 0.2, tactician: 0.8, scholar: 0.2, trickster: 0.4, general: 0.5 },
    description: "The pawn advances in front of the cannon — creating a battering ram.",
    culturalNote: "当头炮 with pawn support is one of the most direct attacking formations.",
    parentId: "central-cannon",
  },

  // ============================================================
  // TRICKSTER SPECIALS — Unorthodox Systems
  // ============================================================
  {
    id: "turtle-back-cannon",
    name: "Turtle Back Cannon",
    nameCN: "龟背炮",
    classification: "unorthodox",
    moves: ["b2d2"],
    affinities: { philosopher: 0.1, tactician: 0.2, scholar: 0.2, trickster: 0.9, general: 0.2 },
    description: "The cannon retreats to an unusual square — confusing and unorthodox.",
    culturalNote: "龟背炮 — 'Turtle Back Cannon.' Extremely rare, designed to confuse opponents who expect standard play.",
  },
  {
    id: "double-headed-snake",
    name: "Double-Headed Snake",
    nameCN: "双头蛇",
    classification: "unorthodox",
    moves: ["b0c2", "h9g7", "h0g2"],
    affinities: { philosopher: 0.4, tactician: 0.5, scholar: 0.3, trickster: 0.8, general: 0.5 },
    description: "Both horses develop before any cannon — a flexible, unusual setup.",
    culturalNote: "双头蛇 — 'Double-Headed Snake.' Two knights moving simultaneously creates unpredictable positions.",
  },
  {
    id: "angel-sword",
    name: "Angel Sword",
    nameCN: "天仙剑",
    classification: "unorthodox",
    moves: ["g3g4", "c6c5", "b0c2", "h9g7", "c2d4"],
    affinities: { philosopher: 0.2, tactician: 0.5, scholar: 0.2, trickster: 0.8, general: 0.4 },
    description: "A surprise knight thrust after the pawn exchange — like a heavenly blade.",
    culturalNote: "天仙剑 — 'Heavenly Angel Sword.' A bold opening that aims for early tactical complications.",
  },
  {
    id: "ghost-head-knife",
    name: "Ghost Head Knife",
    nameCN: "鬼头刀",
    classification: "unorthodox",
    moves: ["h2e2", "h9g7", "b0c2", "i9h9", "c2d4"],
    affinities: { philosopher: 0.2, tactician: 0.5, scholar: 0.2, trickster: 0.9, general: 0.3 },
    description: "Knight leaps forward aggressively against the sandwiched horse — a bold disruption.",
    culturalNote: "鬼头刀 — 'Ghost Head Knife.' Named for the terrifying knight thrust that slashes through defenses.",
  },

  // ============================================================
  // GENERAL/BALANCED — Flexible Systems
  // ============================================================
  {
    id: "slow-chariot",
    name: "Slow Chariot Opening",
    nameCN: "缓开车",
    classification: "flexible",
    moves: ["a0b0"],
    affinities: { philosopher: 0.5, tactician: 0.3, scholar: 0.5, trickster: 0.3, general: 0.7 },
    description: "Chariot develops first — a modern, flexible approach.",
    culturalNote: "缓开车 — 'Slow Chariot.' Developing the chariot before choosing the cannon plan is a modern trend.",
  },
  {
    id: "edge-pawn-opening",
    name: "Edge Pawn Opening",
    nameCN: "边兵开局",
    classification: "unorthodox",
    moves: ["a3a4"],
    affinities: { philosopher: 0.2, tactician: 0.2, scholar: 0.1, trickster: 0.7, general: 0.3 },
    description: "The edge pawn advances first — a rare and provocative opening.",
    culturalNote: "边兵开局 — Extremely rare at the professional level. Tests the opponent's reactions.",
  },
  {
    id: "central-pawn-opening",
    name: "Central Pawn Opening",
    nameCN: "中兵开局",
    classification: "flexible",
    moves: ["e3e4"],
    affinities: { philosopher: 0.4, tactician: 0.5, scholar: 0.3, trickster: 0.5, general: 0.6 },
    description: "The central pawn advances — creating immediate tension in the center.",
    culturalNote: "直接推中兵 — 'Direct Central Pawn.' Less common than the soldier pawn but creates immediate confrontation.",
  },
  {
    id: "advisor-opening",
    name: "Advisor Opening",
    nameCN: "上仕局",
    classification: "defensive",
    moves: ["d0e1"],
    affinities: { philosopher: 0.6, tactician: 0.1, scholar: 0.8, trickster: 0.1, general: 0.4 },
    description: "The advisor develops first — an ultra-conservative defensive approach.",
    culturalNote: "上仕局 — 'Raise Advisor.' Extremely defensive, strengthens the palace before any piece development.",
  },

  // ============================================================
  // COMPLEX SYSTEMS — Extended Sequences
  // ============================================================
  {
    id: "central-cannon-vs-screen-horse",
    name: "Central Cannon vs Screen Horse",
    nameCN: "中炮对屏风马",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "b0c2", "b9c7"],
    affinities: { philosopher: 0.5, tactician: 0.7, scholar: 0.5, trickster: 0.4, general: 0.6 },
    description: "The most studied opening complex in Xiangqi — cannon attacks, horses defend.",
    culturalNote: "中炮对屏风马 is the main line of Xiangqi opening theory. Thousands of books have been written about this system.",
  },
  {
    id: "five-seven-cannon",
    name: "Five-Seven Cannon",
    nameCN: "五七炮",
    classification: "aggressive",
    moves: ["h2e2", "h9g7", "b0c2", "b9c7", "b2d2"],
    affinities: { philosopher: 0.3, tactician: 0.8, scholar: 0.3, trickster: 0.6, general: 0.5 },
    description: "Red positions both cannons on the 5th and 7th files — maximum pressure.",
    culturalNote: "五七炮 — 'Five-Seven Cannon.' One of the most potent attacking formations in modern Xiangqi.",
  },
  {
    id: "nine-tail-turtle",
    name: "Nine-Tail Turtle",
    nameCN: "九尾龟",
    classification: "defensive",
    moves: ["h2e2", "h9g7", "b0c2", "b9c7", "a0b0", "a9b9", "b0b4"],
    affinities: { philosopher: 0.6, tactician: 0.3, scholar: 0.7, trickster: 0.3, general: 0.5 },
    description: "A slow, developing system with chariot on the 4th rank — patient and solid.",
    culturalNote: "九尾龟 — 'Nine-Tail Turtle.' Named for the patient, multi-pronged approach.",
  },
];

// === Convenience Exports ===

/** Total opening count */
export const OPENING_COUNT = OPENINGS.length;

/** Get opening by ID */
export function getOpeningById(id: string): OpeningEntry | undefined {
  return OPENINGS.find((o) => o.id === id);
}

/** Get openings by classification */
export function getOpeningsByClassification(
  classification: OpeningClassification,
): OpeningEntry[] {
  return OPENINGS.filter((o) => o.classification === classification);
}

/**
 * Get preferred openings for an archetype (affinity ≥ threshold).
 * Sorted by affinity descending.
 */
export function getPreferredOpenings(
  archetypeId: ArchetypeId,
  threshold = 0.7,
): OpeningEntry[] {
  return OPENINGS
    .filter((o) => o.affinities[archetypeId] >= threshold)
    .sort((a, b) => b.affinities[archetypeId] - a.affinities[archetypeId]);
}

/**
 * Get top N opening names for prompt injection (English + Chinese).
 * Used by server to build archetype opening preference prompts.
 */
export function getOpeningNamesForPrompt(
  archetypeId: ArchetypeId,
  count = 3,
): string[] {
  return getPreferredOpenings(archetypeId)
    .slice(0, count)
    .map((o) => `${o.name} (${o.nameCN})`);
}
