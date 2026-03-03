/**
 * Header — app title + game controls + sound toggle + voice toggle.
 *
 * Responsive: desktop shows full title + text labels, mobile shows abbreviated
 * title "⚔ Xiangqi" with icon-only controls and larger touch targets.
 *
 * Phase 18: mobile compact mode.
 */

import { useTranslation } from "react-i18next";
import { GameControls } from "./GameControls";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { VoiceToggle } from "./VoiceToggle";
import type { SpeedSetting } from "../types";
import type { Breakpoint } from "../hooks/useBoardSize";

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
  /** High-contrast mode active */
  isHighContrast?: boolean;
  /** Toggle high-contrast mode */
  onToggleHighContrast?: () => void;
  /** Color-blind mode active */
  isColorBlind?: boolean;
  /** Toggle color-blind mode */
  onToggleColorBlind?: () => void;
  /** Current breakpoint for responsive rendering */
  breakpoint?: Breakpoint;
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
  isHighContrast = false,
  onToggleHighContrast,
  isColorBlind = false,
  onToggleColorBlind,
  breakpoint = "desktop",
}: HeaderProps) {
  const { t } = useTranslation();
  const isMobile = breakpoint === "mobile";

  return (
    <div
      className="flex items-center justify-between px-4 py-2"
      style={{
        background: "var(--bg-secondary)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-3">
        <h1 className={`font-bold text-[var(--text-primary)] ${isMobile ? "text-sm" : "text-lg"}`}>
          {isMobile ? t("app.titleShortWithIcon") : t("app.titleWithIcon")}
        </h1>
        {!isMobile && !acpAvailable && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)] text-[var(--text-tertiary)]">
            {t("header.engineOnly")}
          </span>
        )}
        {!isMobile && difficultyBadge && (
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
            className={`rounded cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors ${
              isMobile
                ? "text-base min-w-[44px] min-h-[44px] flex items-center justify-center"
                : "text-sm px-2 py-1"
            }`}
            aria-label={t("header.statsAriaLabel")}
            title={t("header.statsTitle")}
          >
            {isMobile ? "📊" : t("header.stats")}
          </button>
        )}
        {onToggleMute && (
          <button
            onClick={onToggleMute}
            className={`rounded cursor-pointer transition-colors hover:bg-[var(--bg-tertiary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-secondary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-secondary)] ${
              isMobile
                ? "min-w-[44px] min-h-[44px] flex items-center justify-center"
                : "text-sm px-2 py-1"
            }`}
            style={{ opacity: isMuted ? 0.5 : 1 }}
            aria-label={t("header.toggleSound")}
            aria-pressed={!isMuted}
            title={isMuted ? t("header.unmuteSound") : t("header.muteSound")}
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
            compact={isMobile}
          />
        )}
        <LanguageSwitcher compact={isMobile} />
        {onToggleHighContrast && (
          <button
            onClick={onToggleHighContrast}
            className={`rounded cursor-pointer transition-colors hover:bg-[var(--bg-tertiary)] ${
              isMobile
                ? "min-w-[44px] min-h-[44px] flex items-center justify-center"
                : "text-sm px-2 py-1"
            }`}
            style={{ opacity: isHighContrast ? 1 : 0.5 }}
            aria-label={t("a11y.toggleHighContrast")}
            aria-pressed={isHighContrast}
            title={t("a11y.highContrast")}
            data-testid="toggle-high-contrast"
          >
            <span className="text-base">◑</span>
          </button>
        )}
        {onToggleColorBlind && (
          <button
            onClick={onToggleColorBlind}
            className={`rounded cursor-pointer transition-colors hover:bg-[var(--bg-tertiary)] ${
              isMobile
                ? "min-w-[44px] min-h-[44px] flex items-center justify-center"
                : "text-sm px-2 py-1"
            }`}
            style={{ opacity: isColorBlind ? 1 : 0.5 }}
            aria-label={t("a11y.toggleColorBlind")}
            aria-pressed={isColorBlind}
            title={t("a11y.colorBlind")}
            data-testid="toggle-color-blind"
          >
            <span className="text-base">👁</span>
          </button>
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
