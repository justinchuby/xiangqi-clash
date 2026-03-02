/**
 * Game controls — speed selector, pause/resume, reset.
 *
 * Ported from Chess Clash with minimal adaptation.
 */

import type { SpeedSetting } from "../types";

export interface GameControlsProps {
  speed: SpeedSetting;
  isPaused: boolean;
  isPlaying: boolean;
  onSetSpeed: (speed: SpeedSetting) => void;
  onTogglePause: () => void;
  onReset: () => void;
}

export function GameControls({
  speed,
  isPaused,
  isPlaying,
  onSetSpeed,
  onTogglePause,
  onReset,
}: GameControlsProps) {
  if (!isPlaying) return null;

  return (
    <div className="flex items-center gap-3">
      {/* Speed Controls */}
      <div className="flex gap-1">
        {(["slow", "medium", "fast"] as SpeedSetting[]).map((s) => (
          <button
            key={s}
            onClick={() => onSetSpeed(s)}
            className={`px-3 py-1 rounded text-xs capitalize cursor-pointer transition-colors ${
              speed === s
                ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
                : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Pause/Resume */}
      <button
        onClick={onTogglePause}
        className="px-3 py-1 rounded text-xs cursor-pointer bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
      >
        {isPaused ? "▶ Resume" : "⏸ Pause"}
      </button>

      {/* Reset */}
      <button
        onClick={onReset}
        className="px-3 py-1 rounded text-xs cursor-pointer bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
      >
        ↻ New Game
      </button>
    </div>
  );
}
