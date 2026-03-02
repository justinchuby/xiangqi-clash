/**
 * GameDetailOverlay — pre-replay summary card.
 *
 * Shows game metadata (difficulty, time, archetypes, result, highlights)
 * with "Watch Replay" and "Share" actions.
 *
 * Triggered by clicking a timeline entry with hasReplay in Stats.
 * Phase 11 — Replay & Analysis.
 */

import { useEffect, useRef, useCallback } from "react";
import { ARCHETYPES } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import { ShareButton } from "./ShareButton";
import type { MatchEntry } from "../hooks/useMatchHistory";
import { getDifficultyInfo } from "../difficulty";

export interface GameDetailOverlayProps {
  /** The match entry to display details for */
  entry: MatchEntry;
  /** Replay URL for sharing */
  replayUrl?: string;
  /** Called when user clicks "Watch Replay" */
  onWatchReplay?: () => void;
  /** Called to close the overlay */
  onClose: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function GameDetailOverlay({
  entry,
  replayUrl,
  onWatchReplay,
  onClose,
}: GameDetailOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  // Escape key close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  // Click-outside close
  const handleOverlayClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === overlayRef.current) onClose();
    },
    [onClose],
  );

  const redArch = ARCHETYPES[entry.redArchetype];
  const blackArch = ARCHETYPES[entry.blackArchetype];

  // Difficulty + time context line
  const diffInfo = entry.difficulty && entry.difficulty !== "standard"
    ? getDifficultyInfo(entry.difficulty)
    : null;
  const timeLabel = entry.timeControl?.preset
    ? entry.timeControl.preset.charAt(0).toUpperCase() + entry.timeControl.preset.slice(1)
    : null;

  // Human side context (SC36)
  const humanContext = entry.humanSide
    ? `You played as ${entry.humanSide === "red" ? "Red" : "Black"}`
    : "Watch mode";

  // Result line
  const resultText = entry.winner === "draw"
    ? "Draw"
    : `${entry.winner === "red" ? "Red" : "Black"} wins`;

  // Quality summary from highlights
  const highlights = entry.highlights;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={handleOverlayClick}
      data-testid="game-detail-overlay"
    >
      <div
        className="relative rounded-xl p-6 max-w-sm mx-auto"
        style={{
          background: "var(--bg-primary)",
          border: "1px solid var(--border-subtle)",
          animation: "slide-up 200ms ease-out",
        }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 w-6 h-6 flex items-center justify-center rounded-full cursor-pointer text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors"
          aria-label="Close"
          data-testid="game-detail-close"
        >
          ✕
        </button>

        {/* Context line: difficulty + time */}
        <p className="text-xs text-[var(--text-tertiary)] mb-1">
          {diffInfo && <span>{diffInfo.emoji} {diffInfo.label}</span>}
          {diffInfo && timeLabel && <span> · </span>}
          {timeLabel && <span>⚡ {timeLabel}</span>}
          {!diffInfo && !timeLabel && <span>Standard</span>}
        </p>

        {/* Human side context (SC36) */}
        <p className="text-xs text-[var(--text-tertiary)] mb-3" data-testid="human-context">
          {humanContext}
          {entry.duration != null && <span> · {formatDuration(entry.duration)}</span>}
        </p>

        {/* Archetypes matchup */}
        <div className="flex items-center justify-center gap-3 mb-3">
          <div className="flex flex-col items-center">
            <ChineseSeal
              character={redArch.seal}
              color={redArch.auraColor}
              size={36}
            />
            <span className="text-xs text-[var(--text-secondary)] mt-1">
              {redArch.name}
            </span>
          </div>

          <span className="text-sm text-[var(--text-tertiary)]">vs</span>

          <div className="flex flex-col items-center">
            <ChineseSeal
              character={blackArch.seal}
              color={blackArch.auraColor}
              size={36}
            />
            <span className="text-xs text-[var(--text-secondary)] mt-1">
              {blackArch.name}
            </span>
          </div>
        </div>

        {/* Result */}
        <p className="text-sm font-bold text-[var(--text-primary)] text-center mb-1">
          {entry.winner === "draw" ? "🤝" : "✅"} {resultText}
          {entry.isTimeout ? " by timeout" : ""}
        </p>

        {/* Move count */}
        <p className="text-xs text-[var(--text-tertiary)] text-center mb-3">
          {entry.moveCount} moves
        </p>

        {/* Quality summary */}
        {highlights && (highlights.brilliantMoves > 0 || highlights.blunders > 0 || highlights.biggestSwing > 0) && (
          <div className="text-xs text-[var(--text-secondary)] text-center mb-4 space-x-2" data-testid="quality-summary">
            {highlights.brilliantMoves > 0 && (
              <span>✨ {highlights.brilliantMoves} Brilliant</span>
            )}
            {highlights.blunders > 0 && (
              <span>💥 {highlights.blunders} Blunder{highlights.blunders > 1 ? "s" : ""}</span>
            )}
            {highlights.biggestSwing > 0 && (
              <span>Biggest swing: +{highlights.biggestSwing}cp</span>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-2 justify-center items-start">
          {onWatchReplay && (
            <button
              onClick={onWatchReplay}
              className="px-5 py-2 rounded-full text-white font-bold text-sm cursor-pointer transition-transform hover:scale-105 active:scale-95"
              style={{
                background: "linear-gradient(135deg, var(--player-red-primary), var(--player-black-primary))",
                boxShadow: "0 4px 24px rgba(239, 68, 68, 0.3)",
              }}
              data-testid="watch-replay-btn"
            >
              ▶ Watch Replay
            </button>
          )}

          {replayUrl && (
            <ShareButton url={replayUrl} variant="compact" />
          )}
        </div>
      </div>
    </div>
  );
}
