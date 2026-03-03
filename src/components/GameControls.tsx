/**
 * Game controls — speed selector, pause/resume, reset.
 *
 * Phase 18: touch-friendly (min-h-[44px] on mobile), speed cycle button on small screens.
 */

import { useTranslation } from "react-i18next";
import type { SpeedSetting } from "../types";

export interface GameControlsProps {
  speed: SpeedSetting;
  isPaused: boolean;
  isPlaying: boolean;
  onSetSpeed: (speed: SpeedSetting) => void;
  onTogglePause: () => void;
  onReset: () => void;
}

/** Speed cycle order for mobile single-button */
const SPEED_CYCLE: SpeedSetting[] = ["slow", "medium", "fast"];

/** Speed display labels with emoji */
const SPEED_LABELS: Record<SpeedSetting, string> = {
  slow: "🐢 Slow",
  medium: "🏃 Med",
  fast: "⚡ Fast",
};

export function GameControls({
  speed,
  isPaused,
  isPlaying,
  onSetSpeed,
  onTogglePause,
  onReset,
}: GameControlsProps) {
  const { t } = useTranslation();
  if (!isPlaying) return null;

  const cycleSpeed = () => {
    const idx = SPEED_CYCLE.indexOf(speed);
    const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    onSetSpeed(next);
  };

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {/* Speed Controls — desktop: 3 buttons, mobile: single cycle button */}
      <div className="hidden sm:flex gap-1">
        {SPEED_CYCLE.map((s) => (
          <button
            key={s}
            onClick={() => onSetSpeed(s)}
            className={`px-3 py-1 min-h-[44px] rounded text-xs capitalize cursor-pointer transition-colors ${
              speed === s
                ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
                : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Mobile speed cycle button */}
      <button
        onClick={cycleSpeed}
        className="sm:hidden px-3 min-h-[44px] rounded text-xs cursor-pointer transition-colors bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
        aria-label={t("controls.speedTapHint", { speed })}
        data-testid="speed-cycle-btn"
      >
        {SPEED_LABELS[speed]}
      </button>

      {/* Pause/Resume */}
      <button
        onClick={onTogglePause}
        className="px-3 py-1 min-h-[44px] rounded text-xs cursor-pointer bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
      >
        {isPaused ? t("controls.resume") : t("controls.pause")}
      </button>

      {/* Reset */}
      <button
        onClick={onReset}
        className="px-3 py-1 min-h-[44px] rounded text-xs cursor-pointer bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
      >
        {t("controls.newGame")}
      </button>
    </div>
  );
}
