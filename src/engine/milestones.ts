/**
 * Milestones — 10 safe milestones + 7 heuristic milestones + 4 Phase 10 milestones.
 *
 * Safe milestones (Phase 7): deterministic conditions.
 * Heuristic milestones (Phase 8): depend on move quality classification.
 * Time milestones (Phase 9): time control conditions.
 * Difficulty milestones (Phase 10): difficulty-based conditions.
 * Legendary tier: ultra-hard milestones with special visual treatment.
 */

import type { ArchetypeId } from "../archetypes";
import { ARCHETYPE_IDS } from "../archetypes";
import type { MatchEntry } from "../hooks/useMatchHistory";
import { DIFFICULTY_LEVELS } from "../types";
import type { Difficulty } from "../types";

export type MilestoneTier = "normal" | "legendary";

export type ToastTiming = "per-move" | "per-game";

export interface Milestone {
  id: string;
  name: string;
  description: string;
  emoji: string;
  /** Check function — returns true if milestone is achieved */
  check: (entries: MatchEntry[]) => boolean;
  /** Tier — legendary milestones get special visual treatment */
  tier?: MilestoneTier;
  /** Whether this milestone depends on heuristic evaluation */
  isHeuristic?: boolean;
  /** When the toast fires: per-move (immediate) or per-game (at game-over) */
  toastTiming?: ToastTiming;
}

/** Get all play-mode entries where the human won */
function humanWins(entries: MatchEntry[]): MatchEntry[] {
  return entries.filter(
    (e) => e.mode === "play" && e.humanSide && e.winner === e.humanSide,
  );
}

/** Get the longest consecutive human-win streak from match history */
function longestWinStreak(entries: MatchEntry[]): number {
  let max = 0;
  let current = 0;
  // entries are newest-first, reverse for chronological order
  const chronological = [...entries].reverse();
  for (const entry of chronological) {
    if (entry.mode !== "play" || !entry.humanSide) continue;
    if (entry.winner === entry.humanSide) {
      current++;
      max = Math.max(max, current);
    } else {
      current = 0;
    }
  }
  return max;
}

/** Set of unique AI archetypes the human has beaten */
function beatenArchetypes(entries: MatchEntry[]): Set<ArchetypeId> {
  const beaten = new Set<ArchetypeId>();
  for (const entry of entries) {
    if (entry.mode !== "play" || !entry.humanSide) continue;
    if (entry.winner === entry.humanSide) {
      const aiArch = entry.humanSide === "red"
        ? entry.blackArchetype
        : entry.redArchetype;
      beaten.add(aiArch);
    }
  }
  return beaten;
}

/** Set of unique archetypes the human has won WITH */
function wonWithArchetypes(entries: MatchEntry[]): Set<ArchetypeId> {
  const won = new Set<ArchetypeId>();
  for (const entry of entries) {
    if (entry.mode !== "play" || !entry.humanSide) continue;
    if (entry.winner === entry.humanSide) {
      const humanArch = entry.humanSide === "red"
        ? entry.redArchetype
        : entry.blackArchetype;
      won.add(humanArch);
    }
  }
  return won;
}

/** Total brilliant moves across all play-mode games */
function totalBrilliants(entries: MatchEntry[]): number {
  let total = 0;
  for (const e of entries) {
    if (e.mode === "play" && e.highlights) {
      total += e.highlights.brilliantMoves;
    }
  }
  return total;
}

/** Get AI archetype for a play-mode entry */
function getAiArchetype(entry: MatchEntry): ArchetypeId | null {
  if (entry.mode !== "play" || !entry.humanSide) return null;
  return entry.humanSide === "red" ? entry.blackArchetype : entry.redArchetype;
}

/** Count human wins at a specific difficulty level */
function winsAtDifficulty(entries: MatchEntry[], diff: Difficulty): number {
  return humanWins(entries).filter((e) => (e.difficulty ?? "standard") === diff).length;
}

/** Get the set of difficulty levels the human has won on */
function wonDifficulties(entries: MatchEntry[]): Set<Difficulty> {
  const set = new Set<Difficulty>();
  for (const e of humanWins(entries)) {
    set.add((e.difficulty ?? "standard") as Difficulty);
  }
  return set;
}

export const MILESTONES: Milestone[] = [
  {
    id: "first-win",
    name: "First Victory",
    description: "Win your first game",
    emoji: "🏆",
    check: (entries) => humanWins(entries).length >= 1,
  },
  {
    id: "win-streak-3",
    name: "Rising Warrior",
    description: "Win 3 games in a row",
    emoji: "🔥",
    check: (entries) => longestWinStreak(entries) >= 3,
  },
  {
    id: "win-streak-5",
    name: "Unstoppable",
    description: "Win 5 games in a row",
    emoji: "⚡",
    check: (entries) => longestWinStreak(entries) >= 5,
  },
  {
    id: "beat-all",
    name: "Archetype Slayer",
    description: "Beat every archetype at least once",
    emoji: "🗡️",
    check: (entries) => beatenArchetypes(entries).size >= ARCHETYPE_IDS.length,
  },
  {
    id: "marathon",
    name: "Marathon Battle",
    description: "Win a game that lasts 60+ moves",
    emoji: "🏔️",
    check: (entries) =>
      humanWins(entries).some((e) => e.moveCount >= 60),
  },
  {
    id: "quick-victory",
    name: "Swift Conquest",
    description: "Win a game in under 20 moves",
    emoji: "⚔️",
    check: (entries) =>
      humanWins(entries).some((e) => e.moveCount < 20),
  },
  {
    id: "collector",
    name: "The Collector",
    description: "Play 50 games",
    emoji: "📚",
    check: (entries) => entries.filter((e) => e.mode === "play").length >= 50,
  },
  {
    id: "master-of-all",
    name: "Master of All",
    description: "Win with every archetype",
    emoji: "👑",
    check: (entries) => wonWithArchetypes(entries).size >= ARCHETYPE_IDS.length,
  },
  // === Phase 8: Heuristic milestones ===
  {
    id: "first-spark",
    name: "First Spark",
    description: "Play your first brilliant move",
    emoji: "✨",
    isHeuristic: true,
    toastTiming: "per-move",
    check: (entries) => totalBrilliants(entries) >= 1,
  },
  {
    id: "diamond-mind",
    name: "Diamond Mind",
    description: "Play 10 brilliant moves (lifetime)",
    emoji: "💎",
    isHeuristic: true,
    toastTiming: "per-move",
    check: (entries) => totalBrilliants(entries) >= 10,
  },
  {
    id: "flawless-victory",
    name: "Flawless Victory",
    description: "Win with 0 blunders",
    emoji: "🪷",
    isHeuristic: true,
    check: (entries) =>
      humanWins(entries).some(
        (e) => e.highlights && e.highlights.blunders === 0,
      ),
  },
  {
    id: "the-long-game",
    name: "The Long Game",
    description: "Win a 40+ move game vs The Philosopher",
    emoji: "🧘",
    isHeuristic: true,
    check: (entries) =>
      humanWins(entries).some(
        (e) => getAiArchetype(e) === "philosopher" && e.moveCount >= 40,
      ),
  },
  {
    id: "blitz-commander",
    name: "Blitz Commander",
    description: "Beat The Tactician in under 15 moves",
    emoji: "⚡",
    tier: "legendary",
    isHeuristic: true,
    check: (entries) =>
      humanWins(entries).some(
        (e) => getAiArchetype(e) === "tactician" && e.moveCount < 15,
      ),
  },
  {
    id: "minimal-losses",
    name: "Minimal Losses",
    description: "Beat The Scholar losing ≤ 2 pieces",
    emoji: "🛡️",
    tier: "legendary",
    isHeuristic: true,
    check: (entries) =>
      humanWins(entries).some(
        (e) =>
          getAiArchetype(e) === "scholar" &&
          e.highlights != null &&
          e.highlights.opponentCaptureCount <= 2,
      ),
  },
  {
    id: "controlled-chaos",
    name: "Controlled Chaos",
    description: "Win with 2+ blunders vs The Trickster",
    emoji: "🌪️",
    isHeuristic: true,
    check: (entries) =>
      humanWins(entries).some(
        (e) =>
          getAiArchetype(e) === "trickster" &&
          e.highlights != null &&
          e.highlights.blunders >= 2,
      ),
  },
  // === Phase 9: Time control milestone ===
  {
    id: "under-pressure",
    name: "Under Pressure",
    description: "Win a timed game",
    emoji: "🕐",
    check: (entries) =>
      humanWins(entries).some(
        (e) => e.timeControl != null && e.timeControl.preset !== "none",
      ),
  },
  // === Phase 10: Difficulty + time milestones ===
  {
    id: "speed-demon",
    name: "Speed Demon",
    description: "Win a Blitz game with ≥50% time remaining",
    emoji: "⚡",
    check: (entries) =>
      humanWins(entries).some(
        (e) =>
          e.timeControl != null &&
          e.timeControl.preset === "blitz" &&
          e.humanTimeRemainingMs != null &&
          e.humanTimeRemainingMs >= e.timeControl.initialMs * 0.5,
      ),
  },
  {
    id: "time-lord",
    name: "Time Lord",
    description: "Win 5 timed games",
    emoji: "⏳",
    check: (entries) =>
      humanWins(entries).filter(
        (e) => e.timeControl != null && e.timeControl.preset !== "none",
      ).length >= 5,
  },
  {
    id: "clutch-player",
    name: "Clutch Player",
    description: "Win with ≤10 seconds remaining",
    emoji: "😰",
    check: (entries) =>
      humanWins(entries).some(
        (e) =>
          e.timeControl != null &&
          e.timeControl.preset !== "none" &&
          e.humanTimeRemainingMs != null &&
          e.humanTimeRemainingMs <= 10000 &&
          e.humanTimeRemainingMs > 0,
      ),
  },
  {
    id: "difficulty-climber",
    name: "Difficulty Climber",
    description: "Win on every difficulty level",
    emoji: "🧗",
    check: (entries) => {
      const won = wonDifficulties(entries);
      return DIFFICULTY_LEVELS.every((d) => won.has(d));
    },
  },
  {
    id: "master-slayer",
    name: "Master Slayer",
    description: "Win 3 games on Master difficulty",
    emoji: "👑",
    tier: "legendary",
    check: (entries) => winsAtDifficulty(entries, "master") >= 3,
  },
];

/** Compute which milestones are achieved and which are new since last check */
export function computeMilestones(entries: MatchEntry[]): {
  achieved: Milestone[];
  unachieved: Milestone[];
} {
  const achieved: Milestone[] = [];
  const unachieved: Milestone[] = [];

  for (const milestone of MILESTONES) {
    if (milestone.check(entries)) {
      achieved.push(milestone);
    } else {
      unachieved.push(milestone);
    }
  }

  return { achieved, unachieved };
}
