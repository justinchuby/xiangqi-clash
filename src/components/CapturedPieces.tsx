/**
 * Captured pieces display — Xiangqi piece characters with material advantage.
 *
 * Displays captured pieces sorted by value (Chariot > Cannon > Horse > ...).
 * Shows material advantage in centipawns.
 */

import type { Side, PieceType } from "../types";
import { RED_CHARS, BLACK_CHARS } from "../types";

/** Material values in centipawns — matches heuristic-eval.ts scale */
const PIECE_VALUES: Record<PieceType, number> = {
  r: 90,
  c: 45,
  n: 40,
  a: 20,
  b: 20,
  p: 10,
  k: 0,
};

export interface CapturedPiecesProps {
  side: Side;
  pieces: string[];
  materialAdvantage: number;
}

export function calculateMaterialAdvantage(
  redCaptured: string[],
  blackCaptured: string[],
): number {
  const redValue = redCaptured.reduce(
    (sum, p) => sum + (PIECE_VALUES[p as PieceType] ?? 0),
    0,
  );
  const blackValue = blackCaptured.reduce(
    (sum, p) => sum + (PIECE_VALUES[p as PieceType] ?? 0),
    0,
  );
  return redValue - blackValue;
}

export function CapturedPieces({
  side,
  pieces,
  materialAdvantage,
}: CapturedPiecesProps) {
  if (pieces.length === 0) return null;

  // Captured BY this side means opponent's pieces — show opponent's characters
  const charMap = side === "red" ? BLACK_CHARS : RED_CHARS;
  const sorted = [...pieces].sort(
    (a, b) =>
      (PIECE_VALUES[b as PieceType] ?? 0) -
      (PIECE_VALUES[a as PieceType] ?? 0),
  );

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {sorted.map((p, i) => (
        <span
          key={`${p}-${i}`}
          className="text-sm"
          style={{ color: "var(--text-secondary)" }}
        >
          {charMap[p as PieceType] ?? p}
        </span>
      ))}
      {materialAdvantage !== 0 && (
        <span
          className="text-xs ml-1"
          style={{
            color:
              materialAdvantage > 0
                ? "var(--mood-confident)"
                : "var(--mood-desperate)",
          }}
        >
          {materialAdvantage > 0 ? "+" : ""}
          {materialAdvantage}
        </span>
      )}
    </div>
  );
}
