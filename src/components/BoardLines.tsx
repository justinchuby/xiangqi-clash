/**
 * SVG lines, river, and palace for the Xiangqi board.
 *
 * Renders the 9×10 grid with:
 * - Horizontal and vertical grid lines
 * - River gap with calligraphy text
 * - Palace diagonal lines
 * - Intersection markers (small crosses at standard positions)
 */

interface BoardLinesProps {
  /** Width of the board drawing area (inside padding) */
  width: number;
  /** Height of the board drawing area (inside padding) */
  height: number;
}

export function BoardLines({ width, height }: BoardLinesProps) {
  const cellW = width / 8; // 9 files = 8 gaps
  const cellH = height / 9; // 10 ranks = 9 gaps
  const lineColor = "var(--xq-board-line)";
  const lineWidth = 1.5;
  const palaceColor = "var(--xq-palace-line)";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: "absolute", top: 0, left: 0 }}
    >
      {/* Glow filter for lines */}
      <defs>
        <filter id="line-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g filter="url(#line-glow)">
        {/* Horizontal lines */}
        {Array.from({ length: 10 }, (_, rank) => (
          <line
            key={`h-${rank}`}
            x1={0}
            y1={rank * cellH}
            x2={width}
            y2={rank * cellH}
            stroke={lineColor}
            strokeWidth={lineWidth}
          />
        ))}

        {/* Vertical lines — full height for edge files, split for inner files */}
        {Array.from({ length: 9 }, (_, file) => {
          if (file === 0 || file === 8) {
            // Edge files: full vertical line
            return (
              <line
                key={`v-${file}`}
                x1={file * cellW}
                y1={0}
                x2={file * cellW}
                y2={height}
                stroke={lineColor}
                strokeWidth={lineWidth}
              />
            );
          }
          // Inner files: split at river (between rank 4 and rank 5)
          return (
            <g key={`v-${file}`}>
              <line
                x1={file * cellW}
                y1={0}
                x2={file * cellW}
                y2={4 * cellH}
                stroke={lineColor}
                strokeWidth={lineWidth}
              />
              <line
                x1={file * cellW}
                y1={5 * cellH}
                x2={file * cellW}
                y2={height}
                stroke={lineColor}
                strokeWidth={lineWidth}
              />
            </g>
          );
        })}

        {/* Palace diagonals — Black palace (top, ranks 0-2, files 3-5) */}
        <line
          x1={3 * cellW} y1={0}
          x2={5 * cellW} y2={2 * cellH}
          stroke={palaceColor} strokeWidth={lineWidth}
        />
        <line
          x1={5 * cellW} y1={0}
          x2={3 * cellW} y2={2 * cellH}
          stroke={palaceColor} strokeWidth={lineWidth}
        />

        {/* Palace diagonals — Red palace (bottom, ranks 7-9, files 3-5) */}
        <line
          x1={3 * cellW} y1={7 * cellH}
          x2={5 * cellW} y2={9 * cellH}
          stroke={palaceColor} strokeWidth={lineWidth}
        />
        <line
          x1={5 * cellW} y1={7 * cellH}
          x2={3 * cellW} y2={9 * cellH}
          stroke={palaceColor} strokeWidth={lineWidth}
        />
      </g>

      {/* River text — calligraphy styled with shimmer animation */}
      <text
        x={width / 2}
        y={4.5 * cellH}
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#4A7FAA"
        fontSize={18}
        fontFamily="'Noto Serif SC', serif"
        fontWeight={400}
        letterSpacing="0.3em"
        className="river-shimmer"
      >
        楚河　　漢界
      </text>

      {/* Intersection markers (small crosses at cannon and soldier positions) */}
      {renderIntersectionMarkers(cellW, cellH)}
    </svg>
  );
}

/** Render small cross markers at standard Xiangqi intersection positions */
function renderIntersectionMarkers(cellW: number, cellH: number) {
  // Standard positions with cross markers
  const positions: [number, number][] = [
    // Soldier positions (Red side, rank 6)
    [0, 6], [2, 6], [4, 6], [6, 6], [8, 6],
    // Soldier positions (Black side, rank 3)
    [0, 3], [2, 3], [4, 3], [6, 3], [8, 3],
    // Cannon positions (Red side, rank 7)
    [1, 7], [7, 7],
    // Cannon positions (Black side, rank 2)
    [1, 2], [7, 2],
  ];

  const size = Math.min(cellW, cellH) * 0.12;
  const gap = 2;
  const color = "var(--xq-board-line)";

  return positions.map(([file, rank]) => {
    const x = file * cellW;
    const y = rank * cellH;
    const segments: React.ReactElement[] = [];

    // Draw 4 L-shaped corners (skip edges where they'd go off-board)
    if (file > 0) {
      // Top-left
      segments.push(
        <line key={`m-${file}-${rank}-tl-h`} x1={x - gap - size} y1={y - gap} x2={x - gap} y2={y - gap} stroke={color} strokeWidth={1} />,
        <line key={`m-${file}-${rank}-tl-v`} x1={x - gap} y1={y - gap - size} x2={x - gap} y2={y - gap} stroke={color} strokeWidth={1} />,
      );
      // Bottom-left
      segments.push(
        <line key={`m-${file}-${rank}-bl-h`} x1={x - gap - size} y1={y + gap} x2={x - gap} y2={y + gap} stroke={color} strokeWidth={1} />,
        <line key={`m-${file}-${rank}-bl-v`} x1={x - gap} y1={y + gap} x2={x - gap} y2={y + gap + size} stroke={color} strokeWidth={1} />,
      );
    }
    if (file < 8) {
      // Top-right
      segments.push(
        <line key={`m-${file}-${rank}-tr-h`} x1={x + gap} y1={y - gap} x2={x + gap + size} y2={y - gap} stroke={color} strokeWidth={1} />,
        <line key={`m-${file}-${rank}-tr-v`} x1={x + gap} y1={y - gap - size} x2={x + gap} y2={y - gap} stroke={color} strokeWidth={1} />,
      );
      // Bottom-right
      segments.push(
        <line key={`m-${file}-${rank}-br-h`} x1={x + gap} y1={y + gap} x2={x + gap + size} y2={y + gap} stroke={color} strokeWidth={1} />,
        <line key={`m-${file}-${rank}-br-v`} x1={x + gap} y1={y + gap} x2={x + gap} y2={y + gap + size} stroke={color} strokeWidth={1} />,
      );
    }

    return <g key={`marker-${file}-${rank}`}>{segments}</g>;
  });
}
