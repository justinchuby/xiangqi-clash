/**
 * submitTournamentMatch — auto-submit each tournament match to leaderboard.
 *
 * Reuses the existing POST /api/games endpoint via submitGameResult.
 * Each match in the tournament generates a standard GameSubmission.
 */

import type { ArchetypeId } from "../archetypes";
import type { DifficultyLevel } from "../difficulty";
import type { GameSubmission } from "../data/leaderboard-types";
import type { TournamentMatch } from "../data/tournament-types";
import { submitGameResult } from "./useLeaderboard";

/** Submit a completed tournament match to the leaderboard */
export function submitTournamentMatch(
  match: TournamentMatch,
  difficulty: DifficultyLevel,
): void {
  if (!match.result) return;

  const submission: GameSubmission = {
    id: `tournament-${match.id}-${Date.now()}`,
    timestamp: Date.now(),
    mode: "watch",
    redArchetype: match.red as ArchetypeId,
    blackArchetype: match.black as ArchetypeId,
    winner: match.result.reason === "coin_flip"
      ? (match.result.winner === match.red ? "red" : "black")
      : (match.result.winner === match.red ? "red" : "black"),
    reason: match.result.reason,
    moveCount: match.result.moveCount,
    difficulty,
  };

  submitGameResult(submission);
}
