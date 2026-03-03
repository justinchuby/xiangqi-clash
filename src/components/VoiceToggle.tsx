/**
 * VoiceToggle — voice narration on/off toggle button.
 *
 * 4 states: OFF (0.5 opacity), ON-idle (1.0), ON-speaking (1.0 + bars),
 * Unavailable (0.3, cursor not-allowed, tooltip).
 *
 * Sits immediately RIGHT of the Sound toggle in Header.tsx.
 * Matches Sound toggle styling exactly.
 *
 * localStorage key: "xiangqi-clash-voice"
 * Phase 17.
 */

import { useTranslation } from "react-i18next";
import { SpeakingIndicator } from "./SpeakingIndicator";

// === Constants ===

export const VOICE_STORAGE_KEY = "xiangqi-clash-voice";
export const VOICE_FIRST_ENABLE_KEY = "xiangqi-clash-voice-first-enable";

// === Types ===

export type VoiceState = "off" | "on-idle" | "on-speaking" | "unavailable";

export interface VoiceToggleProps {
  /** Whether voice is currently enabled */
  isEnabled: boolean;
  /** Whether the engine is currently speaking */
  isSpeaking: boolean;
  /** Whether the Web Speech API is available in this browser */
  isAvailable: boolean;
  /** Toggle voice on/off */
  onToggle: () => void;
  /** Callback when voice is enabled for the first time (for toast) */
  onFirstEnable?: () => void;
  /** Mobile compact mode: larger touch target */
  compact?: boolean;
}

// === Helpers ===

export function getVoiceState(
  isEnabled: boolean,
  isSpeaking: boolean,
  isAvailable: boolean,
): VoiceState {
  if (!isAvailable) return "unavailable";
  if (!isEnabled) return "off";
  if (isSpeaking) return "on-speaking";
  return "on-idle";
}

function getAriaLabelKey(state: VoiceState): string {
  switch (state) {
    case "off": return "voice.enable";
    case "on-idle": return "voice.disable";
    case "on-speaking": return "voice.speaking";
    case "unavailable": return "voice.unavailable";
  }
}

function getTitleKey(state: VoiceState): string {
  switch (state) {
    case "off": return "voice.enableTitle";
    case "on-idle": return "voice.disableTitle";
    case "on-speaking": return "voice.speakingTitle";
    case "unavailable": return "voice.unavailableTitle";
  }
}

function getOpacity(state: VoiceState): number {
  switch (state) {
    case "off": return 0.5;
    case "on-idle": return 1.0;
    case "on-speaking": return 1.0;
    case "unavailable": return 0.3;
  }
}

// === Load/save helpers ===

export function loadVoicePreference(): boolean {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

export function saveVoicePreference(enabled: boolean): void {
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, enabled ? "on" : "off");
  } catch { /* localStorage not available */ }
}

export function isFirstEnable(): boolean {
  try {
    return localStorage.getItem(VOICE_FIRST_ENABLE_KEY) !== "done";
  } catch {
    return true;
  }
}

export function markFirstEnable(): void {
  try {
    localStorage.setItem(VOICE_FIRST_ENABLE_KEY, "done");
  } catch { /* localStorage not available */ }
}

// === Component ===

export function VoiceToggle({
  isEnabled,
  isSpeaking,
  isAvailable,
  onToggle,
  onFirstEnable,
  compact = false,
}: VoiceToggleProps) {
  const { t } = useTranslation();
  const state = getVoiceState(isEnabled, isSpeaking, isAvailable);
  const isDisabled = state === "unavailable";

  const handleClick = () => {
    if (isDisabled) return;
    // First-enable toast trigger
    if (!isEnabled && onFirstEnable && isFirstEnable()) {
      markFirstEnable();
      onFirstEnable();
    }
    onToggle();
  };

  return (
    <button
      onClick={handleClick}
      className={`rounded cursor-pointer transition-colors hover:bg-[var(--bg-tertiary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-secondary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-secondary)] ${
        compact
          ? "min-w-[44px] min-h-[44px] flex items-center justify-center"
          : "text-sm px-2 py-1"
      }`}
      style={{
        opacity: getOpacity(state),
        cursor: isDisabled ? "not-allowed" : "pointer",
        pointerEvents: isDisabled ? "none" : "auto",
      }}
      aria-label={t(getAriaLabelKey(state))}
      aria-pressed={isEnabled && isAvailable}
      title={t(getTitleKey(state))}
      disabled={isDisabled}
      data-testid="voice-toggle"
      data-voice-state={state}
    >
      {state === "on-speaking" ? (
        <SpeakingIndicator size={14} />
      ) : (
        <span className="text-base">🗣️</span>
      )}
    </button>
  );
}
