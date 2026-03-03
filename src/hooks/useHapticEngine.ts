/**
 * Haptic feedback engine for Xiangqi Clash.
 *
 * Uses the Vibration API (navigator.vibrate()) for tactile feedback on
 * supported devices. 7 event patterns mapped to game events.
 *
 * Behaviors:
 * - Auto-detect touch devices via 'ontouchstart' in window
 * - Default ON on touch devices, OFF on desktop
 * - Persisted to localStorage under "xiangqi-clash-haptic"
 * - Respects prefers-reduced-motion (disables vibration)
 * - No-op when Vibration API unavailable
 *
 * Phase 18.
 */

import { useCallback, useRef, useState } from "react";

// === Public Types ===

export type HapticEvent =
  | "move"
  | "capture"
  | "check"
  | "checkmate"
  | "gameStart"
  | "blunder"
  | "brilliant";

export interface UseHapticEngineReturn {
  /** Trigger haptic feedback for a game event. No-op if disabled or unavailable. */
  vibrate: (event: HapticEvent) => void;
  /** Whether haptic feedback is enabled (user preference) */
  isHapticEnabled: boolean;
  /** Whether the Vibration API is available */
  isAvailable: boolean;
  /** Toggle haptic on/off. Persists to localStorage. */
  toggleHaptic: () => void;
}

// === Constants ===

export const HAPTIC_STORAGE_KEY = "xiangqi-clash-haptic";

/**
 * Vibration patterns per event (milliseconds).
 * Single values = single vibration. Arrays = vibrate/pause/vibrate... alternating.
 */
export const HAPTIC_PATTERNS: Record<HapticEvent, number | number[]> = {
  move: 10,
  capture: [15, 30, 15],
  check: [20, 40, 20, 40, 20],
  checkmate: [30, 50, 30, 50, 50, 30],
  gameStart: 15,
  blunder: 40,
  brilliant: [10, 20, 10, 20, 10],
};

// === Helpers ===

/** Detect if device has touch capability */
export function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return "ontouchstart" in window || navigator.maxTouchPoints > 0;
}

/** Check if Vibration API is available */
export function isVibrationAvailable(): boolean {
  if (typeof navigator === "undefined") return false;
  return "vibrate" in navigator && typeof navigator.vibrate === "function";
}

/** Check if user prefers reduced motion */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
}

/** Load haptic preference from localStorage, defaulting to touch-device detection */
export function loadHapticPreference(): boolean {
  try {
    const stored = localStorage.getItem(HAPTIC_STORAGE_KEY);
    if (stored !== null) return stored === "on";
    // Default: ON for touch devices, OFF for desktop
    return isTouchDevice();
  } catch {
    return false;
  }
}

/** Save haptic preference to localStorage */
export function saveHapticPreference(enabled: boolean): void {
  try {
    localStorage.setItem(HAPTIC_STORAGE_KEY, enabled ? "on" : "off");
  } catch { /* localStorage not available */ }
}

// === Hook ===

export function useHapticEngine(): UseHapticEngineReturn {
  const [isHapticEnabled, setIsHapticEnabled] = useState(loadHapticPreference);
  const isHapticEnabledRef = useRef(isHapticEnabled);
  isHapticEnabledRef.current = isHapticEnabled;

  const available = isVibrationAvailable();

  const vibrate = useCallback(
    (event: HapticEvent) => {
      if (!isHapticEnabledRef.current) return;
      if (!isVibrationAvailable()) return;
      if (prefersReducedMotion()) return;

      const pattern = HAPTIC_PATTERNS[event];
      try {
        navigator.vibrate(pattern);
      } catch {
        // Vibration failed silently — no user impact
      }
    },
    [],
  );

  const toggleHaptic = useCallback(() => {
    const newEnabled = !isHapticEnabledRef.current;
    setIsHapticEnabled(newEnabled);
    isHapticEnabledRef.current = newEnabled;
    saveHapticPreference(newEnabled);
  }, []);

  return {
    vibrate,
    isHapticEnabled,
    isAvailable: available,
    toggleHaptic,
  };
}
