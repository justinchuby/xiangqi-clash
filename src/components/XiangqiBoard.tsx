/**
 * Xiangqi board component.
 *
 * SVG-based 9×10 board with:
 * - Grid lines, river, palace from BoardLines
 * - Circular pieces with Chinese characters from XiangqiPiece
 * - Last-move highlighting
 * - Smooth piece movement animation
 */

import { useMemo } from "react";
import { BoardLines } from "./BoardLines";
import { XiangqiPiece } from "./XiangqiPiece";
import { FEN_TO_PIECE, STARTING_FEN } from "../types";
import { parseFen, parseUcciMove } from "../engine/uci-protocol";

interface XiangqiBoardProps {
  /** Current position in Xiangqi FEN */
  fen?: string;
  /** Last move in UCCI format (e.g. "h2e2") for highlighting */
  lastMove?: string | null;
  /** Board width in pixels */
  width?: number;
}

/** Padding around the board for labels */
const PADDING = 32;

export function XiangqiBoard({
  fen = STARTING_FEN,
  lastMove = null,
  width = 450,
}: XiangqiBoardProps) {
  // Board aspect ratio: 9 files × 10 ranks → 8 gaps × 9 gaps
  const innerWidth = width - PADDING * 2;
  const cellW = innerWidth / 8;
  const cellH = cellW; // Square cells
  const innerHeight = cellH * 9;
  const height = innerHeight + PADDING * 2;

  const { board } = useMemo(() => parseFen(fen), [fen]);

  const lastMoveSquares = useMemo(() => {
    if (!lastMove) return null;
    return parseUcciMove(lastMove);
  }, [lastMove]);

  // File labels (a-i)
  const fileLabels = "abcdefghi".split("");
  // Rank labels: 10 at top (row 0) to 1 at bottom (row 9) for Red perspective
  const rankLabels = Array.from({ length: 10 }, (_, i) => (10 - i).toString());

  return (
    <div
      className="relative inline-block"
      style={{
        width,
        height,
        background: "var(--xq-board-bg)",
        borderRadius: 12,
        boxShadow: "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)",
        border: "2px solid var(--xq-board-border)",
      }}
    >
      {/* File labels — bottom */}
      <div
        className="absolute flex justify-between"
        style={{
          left: PADDING,
          right: PADDING,
          bottom: 4,
          fontSize: 11,
          color: "var(--xq-river-text)",
          fontFamily: "monospace",
          opacity: 0.6,
        }}
      >
        {fileLabels.map((l) => (
          <span key={l} style={{ width: cellW, textAlign: "center" }}>
            {l}
          </span>
        ))}
      </div>

      {/* Rank labels — left */}
      <div
        className="absolute flex flex-col justify-between"
        style={{
          left: 4,
          top: PADDING,
          bottom: PADDING,
          fontSize: 11,
          color: "var(--xq-river-text)",
          fontFamily: "monospace",
          opacity: 0.6,
        }}
      >
        {rankLabels.map((l, i) => (
          <span key={i} style={{ lineHeight: `${cellH}px`, textAlign: "center", width: 20 }}>
            {l}
          </span>
        ))}
      </div>

      {/* Board SVG */}
      <svg
        width={innerWidth}
        height={innerHeight}
        viewBox={`0 0 ${innerWidth} ${innerHeight}`}
        style={{
          position: "absolute",
          left: PADDING,
          top: PADDING,
        }}
      >
        {/* Grid lines, river, palace */}
        <BoardLines width={innerWidth} height={innerHeight} />

        {/* Pieces */}
        {board.map((row, rankIdx) =>
          row.map((fenChar, fileIdx) => {
            if (!fenChar) return null;

            const piece = FEN_TO_PIECE[fenChar];
            if (!piece) return null;

            const isHighlighted = lastMoveSquares != null && (
              (lastMoveSquares.from.file === fileIdx && lastMoveSquares.from.rank === (9 - rankIdx)) ||
              (lastMoveSquares.to.file === fileIdx && lastMoveSquares.to.rank === (9 - rankIdx))
            );

            const pieceRadius = Math.min(cellW, cellH) * 0.4;

            return (
              <XiangqiPiece
                key={`${rankIdx}-${fileIdx}`}
                type={piece.type}
                color={piece.color}
                cx={fileIdx * cellW}
                cy={rankIdx * cellH}
                radius={pieceRadius}
                highlighted={isHighlighted}
              />
            );
          }),
        )}
      </svg>
    </div>
  );
}
