/**
 * TournamentHeader — round indicator, match count, archetype matchup.
 *
 * Shows current tournament progress during a match.
 * Displays round name, bracket position, and archetype seals face-to-face.
 */

import { ARCHETYPES } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import type { MatchId, TournamentState } from "../data/tournament-types";
import type { RecognizedOpening } from "../data/opening-types";

interface TournamentHeaderProps {
  state: TournamentState;
  /** Callback to show abandon dialog */
  onAbandon: () => void;
  /** Current opening for compact display during tournament games */
  opening?: RecognizedOpening | null;
}

const ROUND_LABELS: Record<MatchId, string> = {
  semi1: "Semi-Final 1",
  semi2: "Semi-Final 2",
  final: "Grand Final",
};

export function TournamentHeader({ state, onAbandon, opening }: TournamentHeaderProps) {
  const { currentMatch, matches } = state;
  if (!currentMatch) return null;

  const match = matches[currentMatch];
  const redArch = ARCHETYPES[match.red];
  const blackArch = ARCHETYPES[match.black];

  const completedCount = (["semi1", "semi2", "final"] as MatchId[]).filter(
    id => matches[id].status === "complete",
  ).length;

  return (
    <div
      className="flex items-center justify-between px-4 py-2 bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)]"
      data-testid="tournament-header"
    >
      {/* Left: round info */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-[#FFD700]">🏆</span>
        <span className="text-xs font-medium text-[var(--text-primary)]">
          {ROUND_LABELS[currentMatch]}
        </span>
        <span className="text-[10px] text-[var(--text-tertiary)]" data-testid="match-count">
          Match {completedCount + 1}/3
        </span>
      </div>

      {/* Center: archetype matchup face-to-face */}
      <div className="flex items-center gap-2" data-testid="matchup-display">
        <ChineseSeal character={redArch.seal} color={redArch.auraColor} size={20} />
        <span className="text-xs font-medium text-[var(--text-primary)]">{redArch.title}</span>
        <span className="text-[10px] text-[var(--text-tertiary)] font-bold">VS</span>
        <span className="text-xs font-medium text-[var(--text-primary)]">{blackArch.title}</span>
        <ChineseSeal character={blackArch.seal} color={blackArch.auraColor} size={20} />
        {/* Compact opening name during tournament games */}
        {opening && (
          <span
            className="text-[9px] text-[var(--text-tertiary)] ml-1"
            data-testid="tournament-opening-name"
            lang="zh"
          >
            📖 {opening.entry.chineseName}
          </span>
        )}
      </div>

      {/* Right: quit button */}
      <button
        onClick={onAbandon}
        className="text-[10px] text-[var(--text-tertiary)] hover:text-[#F87171] cursor-pointer"
        data-testid="tournament-quit-btn"
      >
        ✕ Quit
      </button>
    </div>
  );
}
