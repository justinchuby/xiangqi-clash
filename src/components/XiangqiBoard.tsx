/**
 * Xiangqi board component.
 *
 * SVG-based 9×10 board with:
 * - Grid lines, river, palace from BoardLines
 * - Circular pieces with Chinese characters from XiangqiPiece
 * - Last-move highlighting
 * - Smooth piece movement animation
 * - Dynamic atmosphere lighting (calm / check / checkmate)
 * - Board vignette for depth
 * - Particle effects overlay for captures and checkmate
 * - Opening ceremony entrance animation
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { BoardLines } from "./BoardLines";
import { XiangqiPiece } from "./XiangqiPiece";
import { ParticleCanvas, type ParticleCanvasHandle } from "./ParticleCanvas";
import { FEN_TO_PIECE, STARTING_FEN } from "../types";
import { parseFen, parseUcciMove } from "../engine/uci-protocol";
import "../styles/atmosphere.css";

type Atmosphere = "calm" | "check" | "checkmate";

interface XiangqiBoardProps {
  /** Current position in Xiangqi FEN */
  fen?: string;
  /** Last move in UCCI format (e.g. "h2e2") for highlighting */
  lastMove?: string | null;
  /** Board width in pixels */
  width?: number;
  /** Whether either side is in check */
  isCheck?: boolean;
  /** Whether the game ended in checkmate */
  isCheckmate?: boolean;
  /** Losing side (for checkmate General pulse) */
  loser?: "red" | "black" | null;
  /** Red side archetype aura color */
  redAuraColor?: string;
  /** Black side archetype aura color */
  blackAuraColor?: string;
}

/** Padding around the board for labels */
const PADDING = 32;

/** Entrance animation duration before we stop assigning delays */
const ENTRANCE_DURATION_MS = 850;

export function XiangqiBoard({
  fen = STARTING_FEN,
  lastMove = null,
  width = 450,
  isCheck = false,
  isCheckmate = false,
  loser = null,
  redAuraColor,
  blackAuraColor,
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

  // --- Entrance animation ---
  const [entranceComplete, setEntranceComplete] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setEntranceComplete(true), ENTRANCE_DURATION_MS);
    return () => clearTimeout(timer);
  }, []);

  // --- Atmosphere ---
  const atmosphere: Atmosphere = isCheckmate
    ? "checkmate"
    : isCheck
      ? "check"
      : "calm";

  // --- Particle system ref ---
  const particleRef = useRef<ParticleCanvasHandle>(null);

  // Emit capture particles when lastMove changes and is a capture
  const prevFenRef = useRef(fen);
  useEffect(() => {
    if (prevFenRef.current === fen || !lastMove) {
      prevFenRef.current = fen;
      return;
    }
    // Detect capture: compare piece counts
    const prevBoard = parseFen(prevFenRef.current).board;
    const currBoard = parseFen(fen).board;
    const prevCount = prevBoard.flat().filter(Boolean).length;
    const currCount = currBoard.flat().filter(Boolean).length;
    const isCapture = currCount < prevCount;

    if (isCapture && particleRef.current) {
      const move = parseUcciMove(lastMove);
      if (move) {
        const px = PADDING + move.to.file * cellW;
        const py = PADDING + (9 - move.to.rank) * cellH;
        if (isCheckmate) {
          // Enhanced checkmate: 24 gold particles
          particleRef.current.emitParticles(px, py, 24, "#FFD700");
        } else {
          // Normal capture: 8 particles in player color
          const capturedIsRed = prevBoard[9 - move.to.rank]?.[move.to.file];
          const color =
            capturedIsRed && capturedIsRed === capturedIsRed.toLowerCase()
              ? "#A78BFA"
              : "#EF4444";
          particleRef.current.emitParticles(px, py, 8, color);
        }
      }
    }

    prevFenRef.current = fen;
  }, [fen, lastMove, cellW, cellH, isCheckmate]);

  // Also emit checkmate particles even if the final move isn't a capture
  const prevCheckmateRef = useRef(false);
  useEffect(() => {
    if (isCheckmate && !prevCheckmateRef.current && particleRef.current && loser) {
      // Find the losing General's position
      const targetChar = loser === "red" ? "K" : "k";
      for (let rankIdx = 0; rankIdx < board.length; rankIdx++) {
        for (let fileIdx = 0; fileIdx < board[rankIdx].length; fileIdx++) {
          if (board[rankIdx][fileIdx] === targetChar) {
            const px = PADDING + fileIdx * cellW;
            const py = PADDING + rankIdx * cellH;
            particleRef.current.emitParticles(px, py, 24, "#FFD700");
          }
        }
      }
    }
    prevCheckmateRef.current = isCheckmate;
  }, [isCheckmate, loser, board, cellW, cellH]);

  // File labels (a-i)
  const fileLabels = "abcdefghi".split("");
  // Rank labels: 10 at top (row 0) to 1 at bottom (row 9) for Red perspective
  const rankLabels = Array.from({ length: 10 }, (_, i) => (10 - i).toString());

  // Piece entrance delay counter
  let pieceIndex = 0;

  return (
    <div
      className="relative inline-block"
      data-atmosphere={atmosphere}
      style={{
        width,
        height,
        background: "var(--xq-board-bg)",
        borderRadius: 12,
        boxShadow:
          "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)",
        border: "2px solid var(--xq-board-border)",
        // Slight dim on checkmate
        filter: isCheckmate ? "brightness(0.85)" : undefined,
        transition: "filter 0.6s ease",
      }}
    >
      {/* Vignette overlay */}
      <div className="board-vignette" />

      {/* Archetype side tinting — 4% opacity on each half */}
      {blackAuraColor && (
        <div
          className="absolute left-0 right-0 pointer-events-none"
          style={{
            top: 0,
            height: "50%",
            background: `linear-gradient(to bottom, ${blackAuraColor}0A, transparent)`,
            borderRadius: "12px 12px 0 0",
          }}
        />
      )}
      {redAuraColor && (
        <div
          className="absolute left-0 right-0 pointer-events-none"
          style={{
            bottom: 0,
            height: "50%",
            background: `linear-gradient(to top, ${redAuraColor}0A, transparent)`,
            borderRadius: "0 0 12px 12px",
          }}
        />
      )}

      {/* Atmosphere glow overlay */}
      <div className="board-atmosphere-glow" />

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
          <span
            key={i}
            style={{
              lineHeight: `${cellH}px`,
              textAlign: "center",
              width: 20,
            }}
          >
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

            const isHighlighted =
              lastMoveSquares != null &&
              ((lastMoveSquares.from.file === fileIdx &&
                lastMoveSquares.from.rank === 9 - rankIdx) ||
                (lastMoveSquares.to.file === fileIdx &&
                  lastMoveSquares.to.rank === 9 - rankIdx));

            const pieceRadius = Math.min(cellW, cellH) * 0.4;

            const isCheckmatedGeneral =
              isCheckmate && piece.type === "k" && piece.color === loser;

            // Entrance: 20ms stagger per piece, only on first render
            const delay = entranceComplete ? undefined : pieceIndex * 20;
            pieceIndex++;

            return (
              <XiangqiPiece
                key={`${rankIdx}-${fileIdx}`}
                type={piece.type}
                color={piece.color}
                cx={fileIdx * cellW}
                cy={rankIdx * cellH}
                radius={pieceRadius}
                highlighted={isHighlighted}
                entranceDelay={delay}
                checkmated={isCheckmatedGeneral}
              />
            );
          }),
        )}
      </svg>

      {/* Particle canvas overlay */}
      <ParticleCanvas ref={particleRef} width={width} height={height} />
    </div>
  );
}
