/**
 * Xiangqi piece component.
 *
 * Circular piece with Chinese character, colored by side.
 * Red pieces: crimson with gold border.
 * Black pieces: dark purple (per designer spec — NOT black).
 * Supports: selection highlight, movement animation, depth shadow,
 * General permanent aura, and staggered entrance animation.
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
  /** Entrance animation delay in ms (undefined = no entrance) */
  entranceDelay?: number;
  /** Whether this General is in checkmate (red pulse + fade) */
  checkmated?: boolean;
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
  entranceDelay,
  checkmated = false,
}: XiangqiPieceProps) {
  const isRed = color === "red";
  const char = isRed ? RED_CHARS[type] : BLACK_CHARS[type];
  const isGeneral = type === "k";

  // Colors from CSS variables (fallback to hardcoded for SVG)
  const fillColor = isRed ? "#FEF3E2" : "#F5F0FF";
  const strokeColor = isRed ? "#C0392B" : "#6C3483";
  const textColor = isRed ? "#C0392B" : "#6C3483";
  const highlightColor = isRed ? "#E74C3C" : "#8E44AD";
  const auraColor = isRed ? "rgba(220, 38, 38, 0.5)" : "rgba(139, 92, 246, 0.5)";

  const entranceStyle: React.CSSProperties =
    entranceDelay != null
      ? {
          animation: `piece-entrance 200ms ease-out ${entranceDelay}ms both`,
        }
      : {};

  return (
    <g
      style={{
        transform: `translate(${cx}px, ${cy}px)`,
        transition: `transform ${animationDuration}ms ease-in-out`,
        opacity: capturing ? 0 : 1,
      }}
    >
      {/* Inner group for entrance animation (separate from positioning) */}
      <g style={entranceStyle}>
        {/* General permanent aura */}
        {isGeneral && (
          <circle
            cx={0}
            cy={0}
            r={radius + 6}
            fill="none"
            stroke={auraColor}
            strokeWidth={3}
          >
            <animate
              attributeName="opacity"
              values="0.1;0.2;0.1"
              dur="2s"
              repeatCount="indefinite"
            />
          </circle>
        )}

        {/* Checkmate pulse on losing General */}
        {checkmated && (
          <circle
            cx={0}
            cy={0}
            r={radius + 8}
            fill="none"
            stroke="rgba(239, 68, 68, 0.8)"
            strokeWidth={4}
          >
            <animate
              attributeName="opacity"
              values="0.6;0"
              dur="1s"
              repeatCount="1"
              fill="freeze"
            />
            <animate
              attributeName="r"
              values={`${radius + 8};${radius + 16}`}
              dur="1s"
              repeatCount="1"
              fill="freeze"
            />
          </circle>
        )}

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

        {/* Drop shadow (depth effect) */}
        <circle cx={1.5} cy={2.5} r={radius} fill="rgba(0,0,0,0.3)" />

        {/* Outer ring */}
        <circle
          cx={0}
          cy={0}
          r={radius}
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth={2}
        />

        {/* Top-edge inner highlight (beveled depth) */}
        <ellipse
          cx={0}
          cy={-radius * 0.3}
          rx={radius * 0.55}
          ry={radius * 0.25}
          fill="rgba(255,255,255,0.15)"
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
    </g>
  );
}
