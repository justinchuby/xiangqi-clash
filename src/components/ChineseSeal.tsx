/**
 * Chinese seal avatar — SVG circle with a single Chinese character.
 *
 * Used on PlayerCard (32×32) and archetype picker cards (48×48).
 * Renders the archetype's seal character in Noto Serif SC font
 * with the archetype's aura color as background.
 */

interface ChineseSealProps {
  /** Chinese character to display (e.g. 智, 勇, 文, 變, 將) */
  character: string;
  /** Aura color (hex) for the seal background */
  color: string;
  /** Size in pixels (default 32) */
  size?: number;
}

export function ChineseSeal({ character, color, size = 32 }: ChineseSealProps) {
  const fontSize = size * 0.5;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Seal: ${character}`}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={size / 2 - 1}
        fill={`${color}20`}
        stroke={color}
        strokeWidth={1.5}
      />
      <text
        x={size / 2}
        y={size / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color}
        fontSize={fontSize}
        fontFamily="'Noto Serif SC', serif"
        fontWeight={700}
      >
        {character}
      </text>
    </svg>
  );
}
