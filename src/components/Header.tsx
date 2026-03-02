/**
 * Header — app title + game controls.
 */

import { GameControls } from "./GameControls";
import type { SpeedSetting } from "../types";

export interface HeaderProps {
  isPlaying: boolean;
  isPaused: boolean;
  speed: SpeedSetting;
  onSetSpeed: (speed: SpeedSetting) => void;
  onTogglePause: () => void;
  onReset: () => void;
  acpAvailable: boolean;
}

export function Header({
  isPlaying,
  isPaused,
  speed,
  onSetSpeed,
  onTogglePause,
  onReset,
  acpAvailable,
}: HeaderProps) {
  return (
    <div
      className="flex items-center justify-between px-4 py-2"
      style={{
        background: "var(--bg-secondary)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-bold text-[var(--text-primary)]">
          ⚔ Xiangqi Clash
        </h1>
        {!acpAvailable && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)] text-[var(--text-tertiary)]">
            ⚡ Engine-only mode
          </span>
        )}
      </div>

      <GameControls
        speed={speed}
        isPaused={isPaused}
        isPlaying={isPlaying}
        onSetSpeed={onSetSpeed}
        onTogglePause={onTogglePause}
        onReset={onReset}
      />
    </div>
  );
}
