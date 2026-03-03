/**
 * Move list panel for ReplayViewer.
 *
 * Scrollable list with zebra stripes, left-border highlight for current move,
 * quality badges, eval display, click-to-jump, and auto-scroll.
 *
 * Designer spec: Red/Black alternating rows, border-l-2 highlight, auto-scroll.
 */

import { useEffect, useRef } from "react";
import type { ReplayMove } from "../data/replay-types";
import { QUALITY_BADGE } from "../engine/move-quality-display";

interface MoveListPanelProps {
  moves: ReplayMove[];
  currentMove: number;
  onJumpTo: (moveIndex: number) => void;
  /** Move number where game left opening book (null if still in book) — Phase 16 */
  bookDepartureMove?: number | null;
  /** Opening name for header display — Phase 16 */
  openingName?: string | null;
}

/** Format eval as "+12cp" or "-45cp" relative to Red */
function formatEval(evalCp: number): string {
  const sign = evalCp >= 0 ? "+" : "";
  return `${sign}${evalCp}cp`;
}

/** Eval text color: Red advantage = red, Black advantage = indigo, near-zero = tertiary */
function evalColor(evalCp: number): string {
  if (evalCp > 20) return "#EF4444";
  if (evalCp < -20) return "#6366F1";
  return "var(--text-tertiary)";
}

export function MoveListPanel({ moves, currentMove, onJumpTo, bookDepartureMove, openingName }: MoveListPanelProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to keep current move visible
  useEffect(() => {
    if (currentRef.current && typeof currentRef.current.scrollIntoView === "function") {
      currentRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [currentMove]);

  if (moves.length === 0) {
    return (
      <div
        className="flex-1 flex items-center justify-center text-xs text-[var(--text-tertiary)]"
        data-testid="move-list-empty"
      >
        No moves yet
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      className="flex-1 overflow-y-auto"
      data-testid="move-list"
      role="listbox"
      aria-label="Move list"
    >
      {/* Opening name header — Phase 16 */}
      {openingName && (
        <div
          className="px-2 py-1 text-[10px] text-[var(--text-tertiary)] bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)]"
          data-testid="opening-header"
        >
          📖 {openingName}
        </div>
      )}
      {moves.map((move, idx) => {
        const moveNum = idx + 1;
        const isCurrent = moveNum === currentMove;
        const isBlack = idx % 2 === 1;
        const badge = move.quality ? QUALITY_BADGE[move.quality] : null;
        const showBoundary = bookDepartureMove != null && moveNum === bookDepartureMove;

        return (
          <div key={idx}>
            {/* Opening book departure marker */}
            {showBoundary && (
              <div
                className="flex items-center px-2 py-0.5 text-[9px] text-[var(--text-tertiary)]"
                data-testid="book-departure-marker"
              >
                <div className="flex-1 h-px bg-[var(--border-subtle)] opacity-50" />
                <span className="px-2">Out of book</span>
                <div className="flex-1 h-px bg-[var(--border-subtle)] opacity-50" />
              </div>
            )}
            <div
            key={idx}
            ref={isCurrent ? currentRef : undefined}
            className={`flex items-center px-2 py-1 cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] ${
              isBlack ? "bg-[rgba(0,0,0,0.02)]" : ""
            } ${isCurrent ? "bg-[var(--bg-tertiary)] border-l-2 border-[var(--player-red-primary)]" : "border-l-2 border-transparent"}`}
            onClick={() => onJumpTo(moveNum)}
            role="option"
            aria-selected={isCurrent}
            data-testid={`move-row-${moveNum}`}
          >
            {/* Move number */}
            <span className="text-[10px] text-[var(--text-tertiary)] tabular-nums w-6 shrink-0">
              {moveNum}.
            </span>

            {/* UCCI notation */}
            <span className="text-xs text-[var(--text-primary)] font-mono flex-1">
              {move.ucci}
            </span>

            {/* Eval */}
            <span
              className="text-[10px] tabular-nums mr-2"
              style={{ color: evalColor(move.eval) }}
              data-testid={`move-eval-${moveNum}`}
            >
              {formatEval(move.eval)}
            </span>

            {/* Quality badge */}
            {badge && (
              <span className="text-xs" data-testid={`move-quality-${moveNum}`}>
                {badge}
              </span>
            )}
          </div>
          </div>
        );
      })}
    </div>
  );
}
