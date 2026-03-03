/**
 * BetweenMatchTransition — overlay between tournament matches.
 *
 * Shows result of completed match, preview of next match
 * (archetype seals face-to-face + VS), 5s countdown with rhythm,
 * and skip button.
 */

import { useState, useEffect, useRef } from "react";
import { ARCHETYPES, type ArchetypeId } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import { TRANSITION_COUNTDOWN_STEPS } from "../data/tournament-types";
import type { MatchResult, MatchId } from "../data/tournament-types";

interface BetweenMatchTransitionProps {
  /** Result of the match that just ended */
  result: MatchResult;
  /** The match that just ended */
  completedMatchId: MatchId;
  /** Archetypes for the next match */
  nextRed: ArchetypeId;
  nextBlack: ArchetypeId;
  nextMatchId: MatchId;
  /** Called when transition ends (auto or skip) */
  onContinue: () => void;
}

export function BetweenMatchTransition({
  result,
  completedMatchId,
  nextRed,
  nextBlack,
  nextMatchId,
  onContinue,
}: BetweenMatchTransitionProps) {
  const [countdown, setCountdown] = useState(TRANSITION_COUNTDOWN_STEPS);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          onContinue();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [onContinue]);

  const handleSkip = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    onContinue();
  };

  const winnerArch = ARCHETYPES[result.winner];
  const nextRedArch = ARCHETYPES[nextRed];
  const nextBlackArch = ARCHETYPES[nextBlack];
  const matchLabel = completedMatchId === "semi1" ? "Semi-Final 1" : completedMatchId === "semi2" ? "Semi-Final 2" : "Final";
  const nextLabel = nextMatchId === "final" ? "Final" : nextMatchId === "semi2" ? "Semi-Final 2" : "Semi-Final 1";

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-50"
      data-testid="between-match-transition"
    >
      <div className="text-center max-w-md px-6" data-testid="transition-content">
        {/* Completed match result */}
        <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">{matchLabel} Complete</p>
        <div className="flex items-center justify-center gap-2 mb-4">
          <ChineseSeal character={winnerArch.seal} color={winnerArch.auraColor} size={28} />
          <span className="text-lg font-bold text-white">{winnerArch.title} wins!</span>
        </div>
        <p className="text-xs text-gray-500 mb-6">
          {result.reason} · {result.moveCount} moves{result.wasRematch ? " (rematch)" : ""}
        </p>

        {/* Divider */}
        <div className="border-t border-gray-700 my-4" />

        {/* Next match preview — seals face-to-face */}
        <p className="text-xs text-gray-400 uppercase tracking-wider mb-3">Next: {nextLabel}</p>
        <div className="flex items-center justify-center gap-6 mb-6" data-testid="next-match-preview">
          <div className="flex flex-col items-center gap-1">
            <ChineseSeal character={nextRedArch.seal} color={nextRedArch.auraColor} size={40} />
            <span className="text-xs font-medium" style={{ color: nextRedArch.auraColor }}>
              {nextRedArch.title}
            </span>
          </div>
          <span className="text-2xl font-bold text-gray-500">VS</span>
          <div className="flex flex-col items-center gap-1">
            <ChineseSeal character={nextBlackArch.seal} color={nextBlackArch.auraColor} size={40} />
            <span className="text-xs font-medium" style={{ color: nextBlackArch.auraColor }}>
              {nextBlackArch.title}
            </span>
          </div>
        </div>

        {/* Countdown with rhythm — numbers get bolder */}
        <div
          className="mb-4"
          data-testid="transition-countdown"
        >
          <span
            className={`tabular-nums text-white transition-all duration-300 ${
              countdown <= 2 ? "text-4xl font-black" :
              countdown <= 3 ? "text-3xl font-bold" :
              "text-2xl font-semibold"
            } ${countdown === 1 ? "animate-pulse" : ""}`}
          >
            {countdown}
          </span>
        </div>

        {/* Skip button */}
        <button
          onClick={handleSkip}
          className="text-xs text-gray-500 hover:text-gray-300 cursor-pointer underline"
          data-testid="transition-skip"
        >
          Skip →
        </button>
      </div>
    </div>
  );
}
