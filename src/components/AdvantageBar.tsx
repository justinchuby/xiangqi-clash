/**
 * Advantage bar — vertical eval indicator beside the board.
 *
 * 12px wide, no text labels. Center line marks equal position.
 * Hover tooltip shows eval value. Sigmoid compression for readability.
 * Accessible: aria-label announces eval, reduced motion supported.
 */

import { useEffect, useRef, useState } from "react";
import type { Side } from "../types";

/** Compute glow intensity from eval delta magnitude */
function glowIntensity(absDelta: number): number {
  if (absDelta >= 400) return 0.7;
  if (absDelta >= 200) return 0.5;
  if (absDelta >= 100) return 0.3;
  return 0;
}

export interface AdvantageBarProps {
  evaluation: number; // centipawns (positive = Red advantage)
  isGameOver?: boolean;
  winner?: Side | "draw";
  /** Eval delta from last move (centipawns, signed: positive = Red gained) */
  lastEvalDelta?: number;
}

/** Sigmoid mapping: compress eval into [0, 1] range */
function evalToPercent(evalCp: number): number {
  const sigmoid = 1 / (1 + Math.exp(-evalCp / 400));
  return Math.max(5, Math.min(95, sigmoid * 100));
}

function formatEval(evalCp: number): string {
  const val = (evalCp / 100).toFixed(1);
  return evalCp >= 0 ? `+${val}` : val;
}

export function AdvantageBar({ evaluation, isGameOver, winner, lastEvalDelta }: AdvantageBarProps) {
  // Game over: snap to definitive position (no animation)
  const redPercent = isGameOver
    ? winner === "red" ? 100 : winner === "black" ? 0 : 50
    : evalToPercent(evaluation);
  const [showTooltip, setShowTooltip] = useState(false);

  // Momentum glow on significant eval swings (>100cp)
  const [glowState, setGlowState] = useState<{ color: string; intensity: number } | null>(null);
  const prevDeltaRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (lastEvalDelta === undefined || lastEvalDelta === prevDeltaRef.current) return;
    prevDeltaRef.current = lastEvalDelta;
    const absDelta = Math.abs(lastEvalDelta);
    const intensity = glowIntensity(absDelta);
    if (intensity === 0) return;
    // Positive delta = Red benefited, negative = Black benefited
    const color = lastEvalDelta > 0
      ? "var(--player-red-primary)"
      : "var(--player-black-primary)";
    setGlowState({ color, intensity });
    const timer = setTimeout(() => setGlowState(null), 1500);
    return () => clearTimeout(timer);
  }, [lastEvalDelta]);

  const evalLabel = isGameOver
    ? winner === "red"
      ? "Red wins"
      : winner === "black"
        ? "Black wins"
        : "Draw"
    : Math.abs(evaluation) < 10
      ? "Even position"
      : evaluation > 0
        ? `Red advantage: ${formatEval(evaluation)}`
        : `Black advantage: ${formatEval(evaluation)}`;

  return (
    <div
      className="relative flex items-center h-full"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      role="meter"
      aria-label={evalLabel}
      aria-valuenow={evaluation}
      aria-valuemin={-1000}
      aria-valuemax={1000}
    >
      <div
        className="h-full overflow-hidden relative"
        style={{
          width: 12,
          borderRadius: 6,
          background: "var(--player-black-primary)",
          boxShadow: glowState
            ? `0 0 12px ${glowState.color}`
            : undefined,
          animation: glowState ? "advantage-glow 1500ms ease-out forwards" : undefined,
          // @ts-expect-error CSS custom property for glow intensity
          "--glow-intensity": glowState ? glowState.intensity : undefined,
        }}
      >
        {/* Red fills from bottom */}
        <div
          className="absolute bottom-0 left-0 right-0"
          style={{
            height: `${redPercent}%`,
            background: "var(--player-red-primary)",
            borderRadius: 6,
            transition: isGameOver ? "none" : "height 300ms ease-out",
          }}
        />
        {/* Center line at 50% */}
        <div
          className="absolute left-0 right-0"
          style={{
            top: "50%",
            height: 1,
            background: "var(--border-subtle)",
            opacity: 0.8,
          }}
        />
      </div>

      {/* Hover tooltip */}
      {showTooltip && (
        <div
          className="absolute left-5 px-2 py-1 rounded text-xs font-mono whitespace-nowrap z-10"
          style={{
            top: "50%",
            transform: "translateY(-50%)",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {formatEval(evaluation)}
        </div>
      )}
    </div>
  );
}
