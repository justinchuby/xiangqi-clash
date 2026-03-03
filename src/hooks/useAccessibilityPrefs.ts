/**
 * useAccessibilityPrefs — manages high-contrast + color-blind mode preferences.
 *
 * High-contrast: auto-detects prefers-contrast: more, or manual toggle via
 * data-theme="high-contrast" on <html>. CSS custom properties switch via index.css.
 *
 * Color-blind: data-color-blind="true" on <html> enables geometric shape
 * indicators on pieces (circles for Red, rounded squares for Black).
 *
 * Both persisted to localStorage.
 *
 * Phase 19.
 */

import { useState, useEffect, useCallback } from "react";

// === Constants ===

export const HIGH_CONTRAST_KEY = "xiangqi-clash-high-contrast";
export const COLOR_BLIND_KEY = "xiangqi-clash-color-blind";

// === Helpers ===

export function loadBoolPref(key: string, fallback: boolean): boolean {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    return stored === "true";
  } catch {
    return fallback;
  }
}

function saveBoolPref(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch { /* ignore */ }
}

function prefersHighContrast(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-contrast: more)").matches;
}

// === Hook ===

export interface UseAccessibilityPrefsReturn {
  /** High-contrast mode active (auto or manual) */
  isHighContrast: boolean;
  /** Toggle high-contrast mode */
  toggleHighContrast: () => void;
  /** Color-blind mode active */
  isColorBlind: boolean;
  /** Toggle color-blind mode */
  toggleColorBlind: () => void;
}

export function useAccessibilityPrefs(): UseAccessibilityPrefsReturn {
  const [isHighContrast, setIsHighContrast] = useState(() =>
    loadBoolPref(HIGH_CONTRAST_KEY, prefersHighContrast())
  );
  const [isColorBlind, setIsColorBlind] = useState(() =>
    loadBoolPref(COLOR_BLIND_KEY, false)
  );

  // Apply high-contrast data attribute to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isHighContrast) {
      root.setAttribute("data-theme", "high-contrast");
    } else {
      root.removeAttribute("data-theme");
    }
  }, [isHighContrast]);

  // Apply color-blind data attribute to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isColorBlind) {
      root.setAttribute("data-color-blind", "true");
    } else {
      root.removeAttribute("data-color-blind");
    }
  }, [isColorBlind]);

  const toggleHighContrast = useCallback(() => {
    setIsHighContrast(prev => {
      const next = !prev;
      saveBoolPref(HIGH_CONTRAST_KEY, next);
      return next;
    });
  }, []);

  const toggleColorBlind = useCallback(() => {
    setIsColorBlind(prev => {
      const next = !prev;
      saveBoolPref(COLOR_BLIND_KEY, next);
      return next;
    });
  }, []);

  return { isHighContrast, toggleHighContrast, isColorBlind, toggleColorBlind };
}
