/**
 * Milestones — 8 safe milestones with unambiguous conditions.
 *
 * Each milestone has a clean, deterministic check function.
 * Heuristic-dependent milestones (brilliant moves, blunders) deferred to Phase 8.
 */

import type { ArchetypeId } from "../archetypes";
import { ARCHETYPE_IDS } from "../archetypes";
import type { MatchEntry } from "../hooks/useMatchHistory";

export interface Milestone {
  id: string;
  name: string;
  description: string;
  emoji: string;
  /** Check function — returns true if milestone is achieved */
  check: (entries: MatchEntry[]) => boolean;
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
