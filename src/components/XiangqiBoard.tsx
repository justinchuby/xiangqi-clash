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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoardLines } from "./BoardLines";
import { XiangqiPiece } from "./XiangqiPiece";
import { ParticleCanvas, type ParticleCanvasHandle } from "./ParticleCanvas";
import { ScreenReaderAnnouncer } from "./ScreenReaderAnnouncer";
import { useBoardCursor } from "../hooks/useBoardCursor";
import { FEN_TO_PIECE, STARTING_FEN } from "../types";
import type { Side, BoardSquare } from "../types";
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
  /** Whether board is interactive (human's turn in play mode) */
  isInteractive?: boolean;
  /** Which side the human plays */
  humanSide?: Side;
  /** Legal moves in UCCI format (for destination highlighting) */
  legalMoves?: string[];
  /** Called when human clicks a legal destination */
  onHumanMove?: (ucciMove: string) => boolean;
  /** Flip board so Black is at bottom (for human playing Black) */
  flipped?: boolean;
  /** Current momentum alert for visual effects (particles, shake, glow) */
  momentumAlert?: { type: string; player: Side } | null;
}

/** Padding around the board for labels */
const PADDING = 32;

/** Entrance animation duration before we stop assigning delays */
const ENTRANCE_DURATION_MS = 850;

/** Minimum touch target size (WCAG 2.5.8) */
const MIN_TOUCH_TARGET = 44;

export function XiangqiBoard({
  fen = STARTING_FEN,
  lastMove = null,
  width = 450,
  isCheck = false,
  isCheckmate = false,
  loser = null,
  redAuraColor,
  blackAuraColor,
  isInteractive = false,
  humanSide,
  legalMoves = [],
  onHumanMove,
  flipped = false,
  momentumAlert,
}: XiangqiBoardProps) {
  // Board aspect ratio: 9 files × 10 ranks → 8 gaps × 9 gaps
  const innerWidth = width - PADDING * 2;
  const cellW = innerWidth / 8;
  const cellH = cellW; // Square cells
  const innerHeight = cellH * 9;
  const height = innerHeight + PADDING * 2;

  // Coordinate mapping for board flip (Black at bottom when flipped)
  const displayFile = (fileIdx: number) => flipped ? 8 - fileIdx : fileIdx;
  const displayRank = (rankIdx: number) => flipped ? 9 - rankIdx : rankIdx;

  const { board } = useMemo(() => parseFen(fen), [fen]);

  const lastMoveSquares = useMemo(() => {
    if (!lastMove) return null;
    return parseUcciMove(lastMove);
  }, [lastMove]);

  // Track last-move changes to trigger one-shot place-bounce on destination piece
  const [bounceMove, setBounceMove] = useState<string | null>(null);
  useEffect(() => {
    if (lastMove) {
      setBounceMove(lastMove);
      const timer = setTimeout(() => setBounceMove(null), 150);
      return () => clearTimeout(timer);
    }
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

  // --- Piece selection + interaction state ---
  const [selectedSquare, setSelectedSquare] = useState<BoardSquare | null>(null);
  const [hoveredSquare, setHoveredSquare] = useState<BoardSquare | null>(null);
  const [shakeSquare, setShakeSquare] = useState<BoardSquare | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear selection when FEN changes (new move applied) or interactivity changes
  useEffect(() => {
    setSelectedSquare(null);
    setHoveredSquare(null);
  }, [fen, isInteractive]);

  // Parse legal moves from selected piece into destination squares
  const selectedLegalDestinations = useMemo(() => {
    if (!selectedSquare || !isInteractive) return new Map<string, string>();
    const fromStr = String.fromCharCode("a".charCodeAt(0) + selectedSquare.file) + selectedSquare.rank;
    const destinations = new Map<string, string>();
    for (const move of legalMoves) {
      if (move.startsWith(fromStr)) {
        const parsed = parseUcciMove(move);
        destinations.set(`${parsed.to.file},${parsed.to.rank}`, move);
      }
    }
    return destinations;
  }, [selectedSquare, isInteractive, legalMoves]);

  const playerColor = humanSide === "red"
    ? "var(--player-red-primary)"
    : "var(--player-black-primary)";

  // Handle square click
  const handleSquareClick = useCallback((file: number, rank: number) => {
    if (!isInteractive || !onHumanMove) return;

    const fenChar = board[9 - rank]?.[file];
    const piece = fenChar ? FEN_TO_PIECE[fenChar] : null;
    const isOwnPiece = piece && piece.color === humanSide;

    // If a piece is already selected...
    if (selectedSquare) {
      // Click same piece → deselect
      if (selectedSquare.file === file && selectedSquare.rank === rank) {
        setSelectedSquare(null);
        return;
      }

      // Click another own piece → switch selection
      if (isOwnPiece) {
        setSelectedSquare({ file, rank });
        return;
      }

      // Click a legal destination → execute move
      const destKey = `${file},${rank}`;
      const ucciMove = selectedLegalDestinations.get(destKey);
      if (ucciMove) {
        const accepted = onHumanMove(ucciMove);
        if (accepted) {
          setSelectedSquare(null);
        }
        return;
      }

      // Click illegal square → deselect + shake
      triggerShake(selectedSquare);
      setSelectedSquare(null);
      return;
    }

    // No selection yet — click own piece → select
    if (isOwnPiece) {
      setSelectedSquare({ file, rank });
    }
  }, [isInteractive, onHumanMove, board, humanSide, selectedSquare, selectedLegalDestinations]);

  const triggerShake = useCallback((square: BoardSquare) => {
    // Respect prefers-reduced-motion
    if (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setShakeSquare(square);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      setShakeSquare(null);
      shakeTimerRef.current = null;
    }, 200);
  }, []);

  // Cleanup shake timer on unmount
  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  // Right-click to deselect
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (isInteractive && selectedSquare) {
      e.preventDefault();
      setSelectedSquare(null);
    }
  }, [isInteractive, selectedSquare]);

  // --- Keyboard cursor for accessibility (Phase 19) ---
  const boardCursor = useBoardCursor(
    fen,
    isInteractive,
    flipped,
    handleSquareClick,
    () => setSelectedSquare(null),
  );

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
            const px = PADDING + displayFile(fileIdx) * cellW;
            const py = PADDING + displayRank(rankIdx) * cellH;
            particleRef.current.emitParticles(px, py, 24, "#FFD700");
          }
        }
      }
    }
    prevCheckmateRef.current = isCheckmate;
  }, [isCheckmate, loser, board, cellW, cellH]);

  // --- Momentum visual effects ---
  const [boardShake, setBoardShake] = useState(false);
  const [blunderFlash, setBlunderFlash] = useState(false);
  const [greatGlowSquare, setGreatGlowSquare] = useState<{ file: number; rank: number } | null>(null);
  const prevMomentumRef = useRef<typeof momentumAlert>(null);

  useEffect(() => {
    if (!momentumAlert || momentumAlert === prevMomentumRef.current) return;
    prevMomentumRef.current = momentumAlert;

    const df = (f: number) => flipped ? 8 - f : f;
    const dr = (r: number) => flipped ? 9 - r : r;

    if (momentumAlert.type === "brilliant" && particleRef.current && lastMove) {
      const move = parseUcciMove(lastMove);
      if (move) {
        const px = PADDING + df(move.to.file) * cellW;
        const py = PADDING + dr(9 - move.to.rank) * cellH;
        particleRef.current.emitBrilliant(px, py);
      }
    }

    if (momentumAlert.type === "blunder") {
      const prefersReduced = typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        // Reduced-motion fallback: brief red flash instead of shake
        setBlunderFlash(true);
        const timer = setTimeout(() => setBlunderFlash(false), 200);
        return () => clearTimeout(timer);
      }
      setBoardShake(true);
      const timer = setTimeout(() => setBoardShake(false), 400);
      return () => clearTimeout(timer);
    }

    if (momentumAlert.type === "great" && lastMove) {
      const move = parseUcciMove(lastMove);
      if (move) {
        setGreatGlowSquare({ file: move.to.file, rank: move.to.rank });
        const timer = setTimeout(() => setGreatGlowSquare(null), 600);
        return () => clearTimeout(timer);
      }
    }
  }, [momentumAlert, lastMove, cellW, cellH, flipped]);

  // File labels (a-i) — reversed when flipped
  const fileLabels = flipped ? "ihgfedcba".split("") : "abcdefghi".split("");
  // Rank labels: 10 at top (row 0) to 1 at bottom (row 9) for Red perspective
  // When flipped: 1 at top to 10 at bottom
  const rankLabels = flipped
    ? Array.from({ length: 10 }, (_, i) => (i + 1).toString())
    : Array.from({ length: 10 }, (_, i) => (10 - i).toString());

  // Piece entrance delay counter
  let pieceIndex = 0;

  return (
    <div
      className="relative inline-block"
      id="main-board"
      data-atmosphere={atmosphere}
      data-testid="xiangqi-board"
      role={isInteractive ? "application" : undefined}
      aria-label={isInteractive ? "Xiangqi board — use arrow keys to navigate, Enter to select" : "Xiangqi board"}
      tabIndex={isInteractive ? 0 : undefined}
      onContextMenu={handleContextMenu}
      onKeyDown={boardCursor.handleKeyDown}
      onMouseDown={boardCursor.handlePointerDown}
      onTouchStart={boardCursor.handlePointerDown}
      style={{
        width,
        height,
        background: "var(--xq-board-bg)",
        borderRadius: 12,
        overflow: "visible",
        boxShadow:
          "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)",
        border: "2px solid var(--xq-board-border)",
        // Slight dim on checkmate
        filter: isCheckmate ? "brightness(0.85)" : undefined,
        transition: "filter 0.6s ease",
        cursor: isInteractive ? "default" : undefined,
      }}
    >
      {/* Vignette overlay */}
      <div className="board-vignette" />

      {/* Reduced-motion blunder flash — brief red tint instead of shake */}
      {blunderFlash && (
        <div
          data-testid="blunder-flash"
          className="absolute inset-0 rounded-xl pointer-events-none"
          style={{ background: "rgba(239,68,68,0.1)", zIndex: 10 }}
        />
      )}

      {/* Archetype side tinting — 4% opacity on each half */}
      {/* Top half: black when normal, red when flipped */}
      {(flipped ? redAuraColor : blackAuraColor) && (
        <div
          className="absolute left-0 right-0 pointer-events-none"
          style={{
            top: 0,
            height: "50%",
            background: `linear-gradient(to bottom, ${(flipped ? redAuraColor : blackAuraColor)}0A, transparent)`,
            borderRadius: "12px 12px 0 0",
          }}
        />
      )}
      {/* Bottom half: red when normal, black when flipped */}
      {(flipped ? blackAuraColor : redAuraColor) && (
        <div
          className="absolute left-0 right-0 pointer-events-none"
          style={{
            bottom: 0,
            height: "50%",
            background: `linear-gradient(to top, ${(flipped ? blackAuraColor : redAuraColor)}0A, transparent)`,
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
          animation: boardShake ? "board-shake 400ms ease-out" : undefined,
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

            // Display coordinates (flipped when human plays Black)
            const dx = displayFile(fileIdx) * cellW;
            const dy = displayRank(rankIdx) * cellH;

            const isHighlighted =
              lastMoveSquares != null &&
              ((lastMoveSquares.from.file === fileIdx &&
                lastMoveSquares.from.rank === 9 - rankIdx) ||
                (lastMoveSquares.to.file === fileIdx &&
                  lastMoveSquares.to.rank === 9 - rankIdx));

            // Place-bounce: fires once when a piece arrives at its destination
            const isPlaceBounce = bounceMove != null &&
              lastMoveSquares != null &&
              lastMoveSquares.to.file === fileIdx &&
              lastMoveSquares.to.rank === 9 - rankIdx;

            const pieceRadius = Math.min(cellW, cellH) * 0.4;

            const isCheckmatedGeneral =
              isCheckmate && piece.type === "k" && piece.color === loser;

            // Entrance: 20ms stagger per piece, only on first render
            const delay = entranceComplete ? undefined : pieceIndex * 20;
            pieceIndex++;

            // Selection state
            const rank = 9 - rankIdx;
            const isSelected = selectedSquare?.file === fileIdx && selectedSquare?.rank === rank;
            const isOwnPiece = isInteractive && piece.color === humanSide;
            const isHovered = hoveredSquare?.file === fileIdx && hoveredSquare?.rank === rank;
            const isShaking = shakeSquare?.file === fileIdx && shakeSquare?.rank === rank;
            const isGreatGlow = greatGlowSquare?.file === fileIdx && greatGlowSquare?.rank === rank;

            return (
              <g key={`${rankIdx}-${fileIdx}`}>
                {/* Hover affordance glow for own pieces */}
                {isOwnPiece && isHovered && !isSelected && (
                  <circle
                    cx={dx}
                    cy={dy}
                    r={pieceRadius + 4}
                    fill="none"
                    stroke={playerColor}
                    strokeWidth={2}
                    opacity={0.3}
                  />
                )}

                {/* Selection glow ring */}
                {isSelected && (
                  <circle
                    cx={dx}
                    cy={dy}
                    r={pieceRadius + 5}
                    fill="none"
                    stroke={playerColor}
                    strokeWidth={3}
                    opacity={0.8}
                    style={{ filter: `drop-shadow(0 0 8px ${playerColor})` }}
                  />
                )}

                {/* GREAT move aura glow — archetype color, 600ms fade */}
                {isGreatGlow && (
                  <circle
                    cx={dx}
                    cy={dy}
                    r={pieceRadius + 6}
                    fill="none"
                    stroke={piece.color === "red" ? (redAuraColor ?? playerColor) : (blackAuraColor ?? playerColor)}
                    strokeWidth={3}
                    style={{
                      filter: `drop-shadow(0 0 16px ${piece.color === "red" ? (redAuraColor ?? playerColor) : (blackAuraColor ?? playerColor)})`,
                      animation: "great-glow-fade 600ms ease-out forwards",
                    }}
                  />
                )}

                <g
                  style={{
                    // Selection: scale up 1.12
                    transform: isSelected
                      ? `translate(${dx}px, ${dy}px) scale(1.12) translate(${-dx}px, ${-dy}px)`
                      : isOwnPiece && isHovered
                        ? `translate(${dx}px, ${dy}px) scale(1.08) translate(${-dx}px, ${-dy}px)`
                        : isShaking
                          ? undefined // shake handled by CSS animation
                          : undefined,
                    transition: "transform 150ms ease",
                    cursor: isOwnPiece ? "pointer" : undefined,
                    // Shake or place-bounce animation
                    animation: isShaking
                      ? "piece-shake 200ms ease"
                      : isPlaceBounce
                        ? "place-bounce 100ms ease-out"
                        : undefined,
                    transformOrigin: isPlaceBounce ? `${dx}px ${dy}px` : undefined,
                  }}
                  onMouseEnter={() => {
                    if (isOwnPiece) setHoveredSquare({ file: fileIdx, rank });
                  }}
                  onMouseLeave={() => {
                    if (isOwnPiece) setHoveredSquare(null);
                  }}
                  onClick={() => handleSquareClick(fileIdx, rank)}
                >
                  {/* Invisible touch target overlay — ensures 44×44px minimum on mobile (WCAG 2.5.8) */}
                  {cellW < MIN_TOUCH_TARGET && (
                    <rect
                      x={dx - MIN_TOUCH_TARGET / 2}
                      y={dy - MIN_TOUCH_TARGET / 2}
                      width={MIN_TOUCH_TARGET}
                      height={MIN_TOUCH_TARGET}
                      fill="transparent"
                      data-testid={`touch-target-${fileIdx}-${rank}`}
                    />
                  )}
                  <XiangqiPiece
                    type={piece.type}
                    color={piece.color}
                    cx={dx}
                    cy={dy}
                    radius={pieceRadius}
                    highlighted={isHighlighted}
                    entranceDelay={delay}
                    checkmated={isCheckmatedGeneral}
                  />
                </g>
              </g>
            );
          }),
        )}

        {/* Legal move destinations — dots for empty, rings for captures */}
        {isInteractive && selectedSquare && Array.from(selectedLegalDestinations.entries()).map(
          ([key, _move]) => {
            const [file, rank] = key.split(",").map(Number);
            const cx = displayFile(file) * cellW;
            const cy = displayRank(9 - rank) * cellH;
            const targetFenChar = board[9 - rank]?.[file];
            const isCapture = targetFenChar != null && FEN_TO_PIECE[targetFenChar] != null;
            const isHoveredDest = hoveredSquare?.file === file && hoveredSquare?.rank === rank;
            const pieceRadius = Math.min(cellW, cellH) * 0.4;

            return (
              <g
                key={`dest-${key}`}
                style={{ cursor: "pointer" }}
                onClick={() => handleSquareClick(file, rank)}
                onMouseEnter={() => setHoveredSquare({ file, rank })}
                onMouseLeave={() => setHoveredSquare(null)}
              >
                {/* Hover tint background */}
                {isHoveredDest && (
                  <rect
                    x={cx - cellW / 2}
                    y={cy - cellH / 2}
                    width={cellW}
                    height={cellH}
                    fill={playerColor}
                    opacity={0.08}
                    rx={4}
                  />
                )}

                {isCapture ? (
                  // Capture ring: pulsing solid ring around enemy piece
                  <circle
                    cx={cx}
                    cy={cy}
                    r={pieceRadius + 3}
                    fill="none"
                    stroke={playerColor}
                    strokeWidth={2}
                    opacity={0.6}
                    style={{ animation: "capture-pulse 800ms ease-in-out infinite" }}
                  />
                ) : (
                  // Empty destination: dot (12px diameter = r=6)
                  <circle
                    cx={cx}
                    cy={cy}
                    r={6}
                    fill={playerColor}
                    opacity={0.4}
                  />
                )}

                {/* Invisible click target for easier clicking */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={cellW / 2}
                  fill="transparent"
                />
              </g>
            );
          },
        )}

        {/* Keyboard cursor ring — pulsing circle at cursor position (Phase 19) */}
        {boardCursor.isKeyboardActive && boardCursor.cursor && (() => {
          const cursorDisplayFile = displayFile(boardCursor.cursor.file);
          const cursorDisplayRank = 9 - boardCursor.cursor.rank;
          const cx = cursorDisplayFile * cellW;
          const cy = cursorDisplayRank * cellH;
          const r = Math.min(cellW, cellH) * 0.4 + 5;
          return (
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke="var(--player-red-primary)"
              strokeWidth={2}
              style={{ animation: "cursor-pulse 1.5s ease-in-out infinite" }}
              data-testid="board-cursor"
            />
          );
        })()}
      </svg>

      {/* Particle canvas overlay */}
      <ParticleCanvas ref={particleRef} width={width} height={height} />

      {/* Screen reader announcements for board navigation */}
      <ScreenReaderAnnouncer message={boardCursor.announcement} />
    </div>
  );
}
