/**
 * Advantage bar — vertical eval indicator.
 *
 * Ported from Chess Clash, adapted for red/purple (black) colors.
 * Uses sigmoid mapping to compress extreme evals into a readable bar.
 */

export interface AdvantageBarProps {
  evaluation: number; // centipawns (positive = Red advantage)
}

/** Sigmoid mapping: compress eval into [0, 1] range */
function evalToPercent(evalCp: number): number {
  const sigmoid = 1 / (1 + Math.exp(-evalCp / 400));
  return Math.max(5, Math.min(95, sigmoid * 100));
}

export function AdvantageBar({ evaluation }: AdvantageBarProps) {
  const redPercent = evalToPercent(evaluation);
  const displayEval =
    Math.abs(evaluation) >= 1000
      ? `${(evaluation / 100).toFixed(1)}`
      : `${(evaluation / 100).toFixed(1)}`;

  return (
    <div className="flex flex-col items-center gap-1 h-full">
      <span className="text-[10px] text-[var(--text-tertiary)]">Black</span>
      <div
        className="flex-1 w-6 rounded-full overflow-hidden relative"
        style={{ background: "var(--player-black-primary)" }}
      >
        <div
          className="absolute bottom-0 left-0 right-0 rounded-full transition-all duration-500"
          style={{
            height: `${redPercent}%`,
            background: "var(--player-red-primary)",
          }}
        />
      </div>
      <span className="text-[10px] text-[var(--text-tertiary)]">Red</span>
      <span className="text-[10px] text-[var(--text-secondary)] font-mono">
        {evaluation >= 0 ? "+" : ""}
        {displayEval}
      </span>
    </div>
  );
}
