/**
 * Material display for ReplayViewer.
 *
 * Shows piece counts by type with Chinese piece names.
 * Red: 車馬相仕炮兵, Black: 車馬象士砲卒.
 * Hidden on mobile (md:block).
 *
 * Designer spec: text-[10px] font-mono, advantage-colored totals.
 */

import { useMemo } from "react";
import { type PieceType, FEN_TO_PIECE } from "../types";
import { parseFen } from "../engine/uci-protocol";

interface MaterialDisplayProps {
  fen: string;
}

/** Material values in centipawns */
const MATERIAL_VALUES: Record<PieceType, number> = {
  k: 0,
  a: 20,
  b: 20,
  n: 40,
  c: 45,
  r: 90,
  p: 10,
};

/** Chinese piece names: Red side */
const RED_NAMES: Record<PieceType, string> = {
  r: "車",
  n: "馬",
  b: "相",
  a: "仕",
  c: "炮",
  p: "兵",
  k: "帥",
};

/** Chinese piece names: Black side */
const BLACK_NAMES: Record<PieceType, string> = {
  r: "車",
  n: "馬",
  b: "象",
  a: "士",
  c: "砲",
  p: "卒",
  k: "將",
};

/** Display order for pieces (excluding king) */
const PIECE_ORDER: PieceType[] = ["r", "n", "b", "a", "c", "p"];

interface MaterialCount {
  counts: Record<PieceType, number>;
  total: number;
}

function countMaterial(fen: string): { red: MaterialCount; black: MaterialCount } {
  const { board } = parseFen(fen);
  const red: Record<PieceType, number> = { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 };
  const black: Record<PieceType, number> = { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 };
  let redTotal = 0;
  let blackTotal = 0;

  for (const row of board) {
    for (const ch of row) {
      if (!ch) continue;
      const piece = FEN_TO_PIECE[ch];
      if (!piece) continue;
      if (piece.color === "red") {
        red[piece.type]++;
        redTotal += MATERIAL_VALUES[piece.type];
      } else {
        black[piece.type]++;
        blackTotal += MATERIAL_VALUES[piece.type];
      }
    }
  }

  return {
    red: { counts: red, total: redTotal },
    black: { counts: black, total: blackTotal },
  };
}

function formatSide(
  counts: Record<PieceType, number>,
  names: Record<PieceType, string>,
): string {
  return PIECE_ORDER
    .filter((pt) => counts[pt] > 0)
    .map((pt) => `${names[pt]}${counts[pt]}`)
    .join(" ");
}

export function MaterialDisplay({ fen }: MaterialDisplayProps) {
  const { red, black } = useMemo(() => countMaterial(fen), [fen]);

  const redAdvantage = red.total > black.total;
  const blackAdvantage = black.total > red.total;

  return (
    <div
      className="hidden md:block text-[10px] font-mono text-[var(--text-tertiary)]"
      data-testid="material-display"
    >
      <div data-testid="material-red">
        Red: {formatSide(red.counts, RED_NAMES)}{" "}
        <span
          className="tabular-nums"
          style={{ color: redAdvantage ? "#EF4444" : undefined }}
          data-testid="material-red-total"
        >
          ({red.total})
        </span>
      </div>
      <div data-testid="material-black">
        Blk: {formatSide(black.counts, BLACK_NAMES)}{" "}
        <span
          className="tabular-nums"
          style={{ color: blackAdvantage ? "#6366F1" : undefined }}
          data-testid="material-black-total"
        >
          ({black.total})
        </span>
      </div>
    </div>
  );
}
