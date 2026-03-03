/**
 * TournamentResumePrompt — detect and resume in-progress tournaments.
 *
 * On mount, checks localStorage for saved tournament state.
 * Shows context: completed results + next match info.
 * SC #46: Resume prompt shows tournament context.
 */

import { useEffect, useState } from "react";
import { ARCHETYPES } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import type { TournamentState, MatchId } from "../data/tournament-types";
import { TOURNAMENT_STATE_KEY } from "../data/tournament-types";

export interface TournamentResumePromptProps {
  onResume: (state: TournamentState) => void;
  onStartNew: () => void;
  onDismiss: () => void;
}

/** Load saved tournament state from localStorage */
export function loadTournamentState(): TournamentState | null {
  try {
    const raw = localStorage.getItem(TOURNAMENT_STATE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as TournamentState;
    // Only resumable if in playing or between_matches phase
    if (state.phase === "config" || state.phase === "champion") return null;
    return state;
  } catch {
    return null;
  }
}

/** Save tournament state to localStorage */
export function saveTournamentState(state: TournamentState): void {
  try {
    localStorage.setItem(TOURNAMENT_STATE_KEY, JSON.stringify(state));
  } catch { /* localStorage unavailable */ }
}

/** Clear saved tournament state */
export function clearTournamentState(): void {
  try {
    localStorage.removeItem(TOURNAMENT_STATE_KEY);
  } catch { /* ignore */ }
}

const MATCH_LABELS: Record<MatchId, string> = {
  semi1: "Semi-Final 1",
  semi2: "Semi-Final 2",
  final: "Final",
};

export function TournamentResumePrompt({ onResume, onStartNew, onDismiss }: TournamentResumePromptProps) {
  const [savedState, setSavedState] = useState<TournamentState | null>(null);

  useEffect(() => {
    const state = loadTournamentState();
    if (state) {
      setSavedState(state);
    } else {
      onDismiss();
    }
  }, [onDismiss]);

  if (!savedState) return null;

  const completedMatches = (["semi1", "semi2", "final"] as MatchId[]).filter(
    id => savedState.matches[id].status === "complete",
  );

  const nextMatch = savedState.currentMatch;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      data-testid="tournament-resume-prompt"
      onClick={onDismiss}
    >
      <div
        className="bg-[var(--bg-secondary)] rounded-lg p-6 max-w-md mx-4 border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm text-[var(--text-primary)] mb-3 font-medium">
          🏆 Resume Tournament?
        </p>

        {/* Completed matches summary */}
        {completedMatches.length > 0 && (
          <div className="mb-3 space-y-1.5" data-testid="resume-completed">
            {completedMatches.map(id => {
              const match = savedState.matches[id];
              if (!match.result) return null;
              const winnerArch = ARCHETYPES[match.result.winner];
              const loserArch = ARCHETYPES[match.result.loser];
              return (
                <div key={id} className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-tertiary)] w-20">{MATCH_LABELS[id]}:</span>
                  <ChineseSeal character={winnerArch.seal} color={winnerArch.auraColor} size={14} />
                  <span className="text-[var(--text-primary)] font-medium">{winnerArch.title}</span>
                  <span className="text-[var(--text-tertiary)]">beat</span>
                  <span className="text-[var(--text-secondary)]">{loserArch.title}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Next match preview */}
        {nextMatch && (
          <div className="mb-4 p-2 rounded bg-[var(--bg-tertiary)] text-xs" data-testid="resume-next-match">
            <span className="text-[var(--text-tertiary)]">Next: </span>
            <span className="text-[var(--text-primary)] font-medium">
              {MATCH_LABELS[nextMatch]} — {ARCHETYPES[savedState.matches[nextMatch].red].title} vs {ARCHETYPES[savedState.matches[nextMatch].black].title}
            </span>
          </div>
        )}

        <div className="flex gap-3 justify-end">
          <button
            onClick={() => {
              clearTournamentState();
              onStartNew();
            }}
            className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
            data-testid="resume-start-new"
          >
            Start New
          </button>
          <button
            onClick={() => onResume(savedState)}
            className="px-4 py-2 rounded-lg text-sm bg-[var(--accent-primary)] text-white font-medium cursor-pointer hover:opacity-90"
            data-testid="resume-continue"
          >
            Resume
          </button>
        </div>
      </div>
    </div>
  );
}
