/**
 * Move history — scrollable list of moves in algebraic notation.
 *
 * Shows move number, red/black indicator, and UCCI move in human-readable
 * format (e.g. "H2-E2"). Auto-scrolls to the latest move.
 */

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { MoveRecord, Side } from "../types";
import { QUALITY_BADGE, QUALITY_LABEL, formatDelta, getDeltaColor, isNotableQuality } from "../engine/move-quality-display";

export interface MoveHistoryProps {
  moves: MoveRecord[];
}

/** Convert UCCI move "h2e2" to display format "H2-E2" */
function formatMove(ucci: string): string {
  if (ucci.length !== 4) return ucci.toUpperCase();
  const from = ucci.slice(0, 2).toUpperCase();
  const to = ucci.slice(2, 4).toUpperCase();
  return `${from}-${to}`;
}

function sideLabel(side: Side): string {
  return side === "red" ? "R" : "B";
}

export function MoveHistory({ moves }: MoveHistoryProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new moves
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [moves.length]);

  return (
    <div
      className="flex flex-col rounded-xl overflow-hidden"
      style={{
        background: "var(--bg-secondary)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      {/* Header */}
      <div
        className="px-3 py-2 text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-wider"
        style={{
          background: "var(--bg-tertiary)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        {t("moveHistory.title")}
      </div>

      {/* Move list */}
      <div
        ref={scrollRef}
        className="overflow-y-auto px-1 py-1"
        style={{ maxHeight: "280px" }}
      >
        {moves.length === 0 && (
          <p className="text-xs text-[var(--text-tertiary)] text-center py-4">
            {t("moveHistory.empty")}
          </p>
        )}

        {moves.map((move, i) => (
          <div
            key={i}
            className="flex items-center gap-2 px-2 py-1 rounded text-xs hover:bg-[var(--bg-tertiary)] transition-colors"
          >
            {/* Move number */}
            <span className="text-[var(--text-tertiary)] w-6 text-right tabular-nums">
              {move.moveNumber}.
            </span>

            {/* Side indicator */}
            <span
              className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0"
              style={{
                background: `var(--player-${move.player}-primary)`,
                color: move.player === "red" ? "#fff" : "#fff",
              }}
            >
              {sideLabel(move.player)}
            </span>

            {/* Move notation */}
            <span
              className="font-mono font-medium"
              style={{
                color: `var(--player-${move.player}-primary)`,
              }}
            >
              {formatMove(move.ucci)}
            </span>

            {/* Capture/Check indicators */}
            {move.isCapture && (
              <span className="text-[var(--mood-nervous)]" title={t("moveHistory.capture")}>
                ×
              </span>
            )}
            {move.isCheck && (
              <span className="text-[var(--mood-desperate)]" title={t("moveHistory.check")}>
                +
              </span>
            )}

            {/* Quality badge for notable moves */}
            {move.quality && isNotableQuality(move.quality) && (
              <span role="img" aria-label={QUALITY_LABEL[move.quality]} title={move.quality} className="text-sm">
                {QUALITY_BADGE[move.quality]}
              </span>
            )}

            {/* Eval delta */}
            {move.evalDelta !== undefined && (
              <span
                className="ml-auto font-mono text-[11px] tabular-nums"
                style={{ color: getDeltaColor(move.evalDelta) }}
              >
                {formatDelta(move.evalDelta)}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
