/**
 * SVG advantage chart for ReplayViewer.
 *
 * Polyline of eval values over moves, midline at 0 (clamped ±500cp),
 * gradient fills (red/indigo), quality dots, current-move marker,
 * click-to-jump, hover tooltip.
 *
 * Designer spec: h-24 (96px) desktop, h-20 (80px) mobile. No chart library.
 */

import { useCallback, useId, useMemo, useRef, useState } from "react";
import type { ReplayMove } from "../data/replay-types";
import type { MoveQuality } from "../engine/heuristic-eval";

interface AdvantageChartProps {
  moves: ReplayMove[];
  currentMove: number;
  onJumpTo: (moveIndex: number) => void;
}

const CHART_HEIGHT = 96;
const CHART_PADDING_Y = 4;
const EVAL_CLAMP = 500;

const QUALITY_DOT_COLORS: Partial<Record<MoveQuality, string>> = {
  brilliant: "#FFD700",
  great: "#34D399",
  mistake: "#F59E0B",
  blunder: "#EF4444",
};

const QUALITY_DOT_RADIUS: Partial<Record<MoveQuality, number>> = {
  brilliant: 3,
  great: 2.5,
  mistake: 2.5,
  blunder: 3,
};

function clampEval(evalCp: number): number {
  return Math.max(-EVAL_CLAMP, Math.min(EVAL_CLAMP, evalCp));
}

function evalToY(evalCp: number): number {
  const clamped = clampEval(evalCp);
  const mid = CHART_HEIGHT / 2;
  return mid - (clamped / EVAL_CLAMP) * (mid - CHART_PADDING_Y);
}

export function AdvantageChart({ moves, currentMove, onJumpTo }: AdvantageChartProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = useId(); // Unique prefix for SVG clipPath IDs (Phase 11 carryover)
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    moveNum: number;
    evalCp: number;
    quality?: MoveQuality;
  } | null>(null);

  const totalMoves = moves.length;

  const getX = useCallback(
    (moveIdx: number, width: number) => {
      if (totalMoves <= 1) return width / 2;
      return (moveIdx / (totalMoves - 1)) * width;
    },
    [totalMoves],
  );

  const points = useMemo(() => {
    if (totalMoves === 0) return "";
    // Use fixed width reference — SVG viewBox handles scaling
    const w = 400;
    return moves
      .map((m, i) => `${getX(i, w)},${evalToY(m.eval)}`)
      .join(" ");
  }, [moves, totalMoves, getX]);

  // Closed fill path: midline start → eval line → midline end
  // This ensures gradient fills close properly to y=48 (midline)
  const fillPoints = useMemo(() => {
    if (totalMoves === 0) return "";
    const w = 400;
    const m = CHART_HEIGHT / 2;
    const first = getX(0, w);
    const last = getX(totalMoves - 1, w);
    const evalLine = moves
      .map((mv, i) => `${getX(i, w)},${evalToY(mv.eval)}`)
      .join(" ");
    return `${first},${m} ${evalLine} ${last},${m}`;
  }, [moves, totalMoves, getX]);

  const handleClick = useCallback(
    (e: React.MouseEvent<SVGRectElement>) => {
      if (totalMoves === 0 || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const ratio = relX / rect.width;
      const idx = Math.round(ratio * (totalMoves - 1));
      const clampedIdx = Math.max(0, Math.min(totalMoves - 1, idx));
      onJumpTo(clampedIdx + 1); // move numbers are 1-indexed
    },
    [totalMoves, onJumpTo],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGRectElement>) => {
      if (totalMoves === 0 || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const ratio = relX / rect.width;
      const idx = Math.round(ratio * (totalMoves - 1));
      const clampedIdx = Math.max(0, Math.min(totalMoves - 1, idx));
      const move = moves[clampedIdx];
      if (move) {
        setTooltip({
          x: relX,
          y: e.clientY - rect.top - 20,
          moveNum: clampedIdx + 1,
          evalCp: move.eval,
          quality: move.quality,
        });
      }
    },
    [moves, totalMoves],
  );

  if (totalMoves === 0) {
    return null; // Don't render chart with 0 moves
  }

  const W = 400; // viewBox width
  const mid = CHART_HEIGHT / 2;

  // Current move marker x position
  const currentIdx = Math.max(0, Math.min(currentMove - 1, totalMoves - 1));
  const markerX = getX(currentIdx, W);

  return (
    <div
      className="relative bg-[var(--bg-secondary)] rounded-lg p-2"
      data-testid="advantage-chart"
    >
      {/* Axis labels */}
      <span className="absolute top-1 left-2 text-[8px] text-[var(--text-tertiary)]">
        Red
      </span>
      <span className="absolute bottom-1 left-2 text-[8px] text-[var(--text-tertiary)]">
        Black
      </span>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${CHART_HEIGHT}`}
        className="w-full"
        style={{ height: CHART_HEIGHT }}
        preserveAspectRatio="none"
      >
        <defs>
          {/* Red advantage gradient fill (above midline) */}
          <clipPath id={`${clipId}-red`}>
            <rect x={0} y={0} width={W} height={mid} />
          </clipPath>
          <clipPath id={`${clipId}-black`}>
            <rect x={0} y={mid} width={W} height={mid} />
          </clipPath>
        </defs>

        {/* Midline */}
        <line
          x1={0}
          y1={mid}
          x2={W}
          y2={mid}
          stroke="var(--border-subtle)"
          strokeWidth={1}
          strokeDasharray="4 2"
          data-testid="chart-midline"
        />

        {/* Red fill (above midline) — closed to midline */}
        <polygon
          points={fillPoints}
          fill="rgba(239, 68, 68, 0.08)"
          stroke="none"
          clipPath={`url(#${clipId}-red)`}
        />

        {/* Black fill (below midline) — closed to midline */}
        <polygon
          points={fillPoints}
          fill="rgba(99, 102, 241, 0.08)"
          stroke="none"
          clipPath={`url(#${clipId}-black)`}
        />

        {/* Main polyline */}
        <polyline
          points={points}
          fill="none"
          stroke="var(--text-secondary)"
          strokeWidth={1.5}
          strokeLinejoin="round"
          data-testid="chart-line"
        />

        {/* Quality dots */}
        {moves.map((m, i) => {
          if (!m.quality || !QUALITY_DOT_COLORS[m.quality]) return null;
          return (
            <circle
              key={`dot-${i}`}
              cx={getX(i, W)}
              cy={evalToY(m.eval)}
              r={QUALITY_DOT_RADIUS[m.quality] ?? 2.5}
              fill={QUALITY_DOT_COLORS[m.quality]}
              data-testid={`quality-dot-${i + 1}`}
            >
              <title>
                Move {i + 1}: {m.eval >= 0 ? "+" : ""}{m.eval}cp
                {m.quality ? ` (${m.quality})` : ""}
              </title>
            </circle>
          );
        })}

        {/* Current move vertical marker */}
        {currentMove > 0 && (
          <>
            <line
              x1={markerX}
              y1={0}
              x2={markerX}
              y2={CHART_HEIGHT}
              stroke="var(--player-red-primary)"
              strokeWidth={1}
              data-testid="chart-marker"
            />
            <circle
              cx={markerX}
              cy={evalToY(moves[currentIdx]?.eval ?? 0)}
              r={4}
              fill="var(--player-red-primary)"
              stroke="white"
              strokeWidth={1.5}
              data-testid="chart-marker-dot"
            />
          </>
        )}

        {/* Click overlay */}
        <rect
          x={0}
          y={0}
          width={W}
          height={CHART_HEIGHT}
          fill="transparent"
          style={{ cursor: "crosshair" }}
          onClick={handleClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setTooltip(null)}
          data-testid="chart-click-area"
        />
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="absolute bg-[var(--bg-primary)] text-[10px] text-[var(--text-primary)] px-2 py-1 rounded border border-[var(--border-subtle)] pointer-events-none whitespace-nowrap z-10"
          style={{ left: tooltip.x, top: tooltip.y }}
          data-testid="chart-tooltip"
        >
          Move {tooltip.moveNum}: {tooltip.evalCp >= 0 ? "+" : ""}{tooltip.evalCp}cp
          {tooltip.quality ? ` (${tooltip.quality})` : ""}
        </div>
      )}
    </div>
  );
}
