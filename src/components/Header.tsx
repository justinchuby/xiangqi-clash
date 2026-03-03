/**
 * Header — app title + game controls + sound toggle + voice toggle.
 */

import { GameControls } from "./GameControls";
import { VoiceToggle } from "./VoiceToggle";
import type { SpeedSetting } from "../types";

export interface HeaderProps {
  isPlaying: boolean;
  isPaused: boolean;
  speed: SpeedSetting;
  onSetSpeed: (speed: SpeedSetting) => void;
  onTogglePause: () => void;
  onReset: () => void;
  acpAvailable: boolean;
  /** Open the stats dashboard overlay */
  onOpenStats?: () => void;
  /** Sound mute state */
  isMuted?: boolean;
  /** Toggle sound mute/unmute */
  onToggleMute?: () => void;
  /** Current difficulty level (shown as badge when ≠ standard) */
  difficultyBadge?: string;
  /** Voice enabled state */
  isVoiceEnabled?: boolean;
  /** Voice currently speaking */
  isVoiceSpeaking?: boolean;
  /** Voice API available in browser */
  isVoiceAvailable?: boolean;
  /** Toggle voice on/off */
  onToggleVoice?: () => void;
  /** Called on first voice enable (for toast) */
  onVoiceFirstEnable?: () => void;
}

export function Header({
  isPlaying,
  isPaused,
  speed,
  onSetSpeed,
  onTogglePause,
  onReset,
  acpAvailable,
  onOpenStats,
  isMuted,
  onToggleMute,
  difficultyBadge,
  isVoiceEnabled = false,
  isVoiceSpeaking = false,
  isVoiceAvailable = true,
  onToggleVoice,
  onVoiceFirstEnable,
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
        {difficultyBadge && (
          <span
            className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
            style={{ opacity: 0.6 }}
            data-testid="difficulty-badge"
          >
            {difficultyBadge}
          </span>
        )}
        {onOpenStats && (
          <button
            onClick={onOpenStats}
            className="text-sm px-2 py-1 rounded cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors"
            aria-label="View battle stats"
            title="Battle Stats"
          >
            📊 Stats
          </button>
        )}
        {onToggleMute && (
          <button
            onClick={onToggleMute}
            className="text-sm px-2 py-1 rounded cursor-pointer transition-colors hover:bg-[var(--bg-tertiary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-secondary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-secondary)]"
            style={{ opacity: isMuted ? 0.5 : 1 }}
            aria-label="Toggle sound"
            aria-pressed={!isMuted}
            title={isMuted ? "Unmute sound" : "Mute sound"}
          >
            <span className="text-base">{isMuted ? "🔇" : "🔊"}</span>
          </button>
        )}
        {onToggleVoice && (
          <VoiceToggle
            isEnabled={isVoiceEnabled}
            isSpeaking={isVoiceSpeaking}
            isAvailable={isVoiceAvailable}
            onToggle={onToggleVoice}
            onFirstEnable={onVoiceFirstEnable}
          />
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
