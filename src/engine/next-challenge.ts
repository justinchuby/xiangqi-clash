/**
 * Next Challenge — personalized post-game hooks based on match history.
 *
 * Generates a motivational line for the game-over screen to drive replay.
 * Priority order: nemesis streak → milestone proximity → archetype collection → generic.
 */

import { ARCHETYPES, ARCHETYPE_IDS, type ArchetypeId } from "../archetypes";
import type { MatchEntry } from "../hooks/useMatchHistory";
import { getLossStreakAgainst } from "../hooks/useMatchHistory";
import { computeMilestones } from "./milestones";
import { DIFFICULTY_LEVELS, DIFFICULTY_META } from "../types";
import type { Difficulty } from "../types";

/** Generate a "Next Challenge" line from match history */
export function getNextChallenge(entries: MatchEntry[]): string | null {
  if (entries.length === 0) return null;

  // 1. Nemesis streak — "X has beaten you N times. Break the streak?"
  const nemesisChallenge = getNemesisChallenge(entries);
  if (nemesisChallenge) return nemesisChallenge;

  // 2. Milestone proximity — "One more win for Rising Warrior!"
  const milestoneChallenge = getMilestoneChallenge(entries);
  if (milestoneChallenge) return milestoneChallenge;

  // 3. Archetype collection — "You haven't beaten The Trickster yet."
  const collectionChallenge = getCollectionChallenge(entries);
  if (collectionChallenge) return collectionChallenge;

  // 4. Time control progression — nudge untimed winners toward timed play
  const timeChallenge = getTimeChallenge(entries);
  if (timeChallenge) return timeChallenge;

  // 5. Difficulty progression — nudge winning players up the difficulty curve
  const difficultyChallenge = getDifficultyChallenge(entries);
  if (difficultyChallenge) return difficultyChallenge;

  // 6. Generic encouragement
  const playCount = entries.filter((e) => e.mode === "play").length;
  if (playCount < 5) return "Every battle sharpens the blade. Play again?";
  return null;
}

function getNemesisChallenge(entries: MatchEntry[]): string | null {
  // Find the AI archetype with the longest active loss streak
  let worstArch: ArchetypeId | null = null;
  let worstStreak = 0;

  for (const id of ARCHETYPE_IDS) {
    const streak = getLossStreakAgainst(entries, id);
    if (streak >= 2 && streak > worstStreak) {
      worstStreak = streak;
      worstArch = id;
    }
  }

  if (worstArch) {
    const name = ARCHETYPES[worstArch].name;
    return `${name} has beaten you ${worstStreak} times. Ready to break the streak?`;
  }
  return null;
}

function getMilestoneChallenge(entries: MatchEntry[]): string | null {
  const { unachieved } = computeMilestones(entries);

  // Check for near-milestones
  const playEntries = entries.filter((e) => e.mode === "play");
  const wins = entries.filter(
    (e) => e.mode === "play" && e.humanSide && e.winner === e.humanSide,
  );

  for (const m of unachieved) {
    if (m.id === "first-win" && wins.length === 0 && playEntries.length > 0) {
      return "Your first victory awaits. One more battle?";
    }
    if (m.id === "collector" && playEntries.length >= 45) {
      return `${50 - playEntries.length} more games to earn The Collector!`;
    }
  }

  return null;
}

function getCollectionChallenge(entries: MatchEntry[]): string | null {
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

  if (beaten.size > 0 && beaten.size < ARCHETYPE_IDS.length) {
    const unbeaten = ARCHETYPE_IDS.filter((id) => !beaten.has(id));
    if (unbeaten.length <= 2) {
      const names = unbeaten.map((id) => ARCHETYPES[id].name).join(" and ");
      return `You haven't beaten ${names} yet. Complete the collection!`;
    }
  }

  return null;
}

/** Suggest time control progression based on match history */
function getTimeChallenge(entries: MatchEntry[]): string | null {
  const last = entries[entries.length - 1];
  if (!last || last.mode !== "play" || !last.humanSide) return null;

  const isTimedGame = last.timeControl != null && last.timeControl.preset !== "none";
  const isWin = last.winner === last.humanSide;
  const isTimeout = last.isTimeout === true;

  // After timeout loss: suggest more time
  if (isTimeout && !isWin) {
    return "You ran out of time. Try Rapid for more breathing room!";
  }

  // After untimed win: suggest trying timed play (only if never tried time controls and 3+ wins)
  if (!isTimedGame && isWin) {
    const hasPlayedTimed = entries.some(
      (e) => e.timeControl != null && e.timeControl.preset !== "none",
    );
    if (!hasPlayedTimed) {
      const playEntries = entries.filter((e) => e.mode === "play" && e.humanSide);
      const wins = playEntries.filter((e) => e.winner === e.humanSide);
      if (wins.length >= 3) {
        return "Ready for a timed challenge? Try Rapid!";
      }
    }
  }

  // After timed win with lots of time remaining: suggest faster preset
  if (isTimedGame && isWin && last.humanTimeRemainingMs != null) {
    const totalMs = last.timeControl!.initialMs;
    if (totalMs > 0 && last.humanTimeRemainingMs > totalMs * 0.5) {
      if (last.timeControl!.preset !== "blitz") {
        return "You won with time to spare. Ready for Blitz?";
      }
    }
  }

  return null;
}

/** Suggest difficulty progression based on win streaks per difficulty level */
function getDifficultyChallenge(entries: MatchEntry[]): string | null {
  const last = entries[entries.length - 1];
  if (!last || last.mode !== "play" || !last.humanSide) return null;

  const lastDiff: Difficulty = (last.difficulty ?? "standard") as Difficulty;
  const isWin = last.winner === last.humanSide;
  const isTimeout = last.isTimeout === true;
  const lastIdx = DIFFICULTY_LEVELS.indexOf(lastDiff);

  // Win on Master → celebration
  if (isWin && lastDiff === "master") {
    return "You beat the AI at its best. You ARE the Master. 👑";
  }

  // Timeout on Master → suggest stepping down (check before general loss)
  if (isTimeout && lastDiff === "master") {
    return "Master is unforgiving. Try Challenging?";
  }

  // Loss after stepping up → consolation (suggest going back down)
  if (!isWin && lastIdx > 0) {
    const prevLevel = DIFFICULTY_LEVELS[lastIdx - 1];
    const meta = DIFFICULTY_META[prevLevel];
    return `${DIFFICULTY_META[lastDiff].label} lives up to its name! Warm up on ${meta.label}?`;
  }

  // 3+ consecutive wins at current difficulty → suggest stepping up
  if (isWin && lastIdx < DIFFICULTY_LEVELS.length - 1) {
    const recentPlay = entries
      .filter((e) => e.mode === "play" && e.humanSide)
      .slice(-3);
    if (recentPlay.length >= 3) {
      const allWins = recentPlay.every((e) => e.winner === e.humanSide);
      const allSameDiff = recentPlay.every(
        (e) => (e.difficulty ?? "standard") === lastDiff,
      );
      if (allWins && allSameDiff) {
        const nextLevel = DIFFICULTY_LEVELS[lastIdx + 1];
        const meta = DIFFICULTY_META[nextLevel];
        return `You're dominating ${DIFFICULTY_META[lastDiff].label}. Ready for ${meta.label}?`;
      }
    }
  }

  return null;
}
