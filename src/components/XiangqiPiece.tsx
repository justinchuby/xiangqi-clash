/**
 * Xiangqi piece component.
 *
 * Circular piece with Chinese character, colored by side.
 * Red pieces: crimson with gold border.
 * Black pieces: dark purple (per designer spec — NOT black).
 * Supports selection highlight and movement animation.
 */

import type { PieceType, Side } from "../types";
import { RED_CHARS, BLACK_CHARS } from "../types";

interface XiangqiPieceProps {
  type: PieceType;
  color: Side;
  /** Center x position on the board */
  cx: number;
  /** Center y position on the board */
  cy: number;
  /** Radius of the piece circle */
  radius: number;
  /** Whether this piece is highlighted (last move) */
  highlighted?: boolean;
  /** Whether this piece is being captured (animate out) */
  capturing?: boolean;
  /** Animation duration in ms */
  animationDuration?: number;
}

export function XiangqiPiece({
  type,
  color,
  cx,
  cy,
  radius,
  highlighted = false,
  capturing = false,
  animationDuration = 300,
}: XiangqiPieceProps) {
  const isRed = color === "red";
  const char = isRed ? RED_CHARS[type] : BLACK_CHARS[type];

  // Colors from CSS variables (fallback to hardcoded for SVG)
  const fillColor = isRed ? "#FEF3E2" : "#F5F0FF";
  const strokeColor = isRed ? "#C0392B" : "#6C3483";
  const textColor = isRed ? "#C0392B" : "#6C3483";
  const highlightColor = isRed ? "#E74C3C" : "#8E44AD";

  return (
    <g
      style={{
        transform: `translate(${cx}px, ${cy}px)`,
        transition: `transform ${animationDuration}ms ease-in-out`,
        opacity: capturing ? 0 : 1,
      }}
    >
      {/* Highlight ring */}
      {highlighted && (
        <circle
          cx={0}
          cy={0}
          r={radius + 3}
          fill="none"
          stroke={highlightColor}
          strokeWidth={2.5}
          opacity={0.7}
          className="animate-pulse"
        />
      )}

      {/* Shadow */}
      <circle
        cx={1.5}
        cy={2}
        r={radius}
        fill="rgba(0,0,0,0.15)"
      />

      {/* Outer ring */}
      <circle
        cx={0}
        cy={0}
        r={radius}
        fill={fillColor}
        stroke={strokeColor}
        strokeWidth={2}
      />

      {/* Inner ring (traditional double-circle) */}
      <circle
        cx={0}
        cy={0}
        r={radius * 0.78}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1}
      />

      {/* Chinese character */}
      <text
        x={0}
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fill={textColor}
        fontSize={radius * 1.15}
        fontFamily="'Noto Serif SC', 'SimSun', serif"
        fontWeight={700}
      >
        {char}
      </text>
    </g>
  );
}
