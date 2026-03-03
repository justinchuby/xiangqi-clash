/**
 * InstallPrompt — subtle PWA install banner.
 *
 * Listens for `beforeinstallprompt` event. Shows a bottom banner:
 * "Install Xiangqi Clash for the best experience" + [Install] + [✕]
 *
 * Rules:
 * - Once per session (show on first visit only)
 * - Not during active gameplay (isPlaying = false)
 * - 7-day dismiss cooldown (localStorage timestamp)
 * - 300ms slide-up animation, 3s delay after mount
 * - iOS: banner never shows (no beforeinstallprompt support)
 *
 * Phase 18 — SC#28.
 */

import { useState, useEffect, useRef, useCallback } from "react";

// === Constants ===

export const INSTALL_DISMISS_KEY = "xiangqi-clash-install-dismissed";
/** 7 days in milliseconds */
export const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
/** Delay before showing banner after mount (ms) */
export const SHOW_DELAY_MS = 3000;

// === Helpers ===

export function isDismissedRecently(): boolean {
  try {
    const dismissed = localStorage.getItem(INSTALL_DISMISS_KEY);
    if (!dismissed) return false;
    const timestamp = parseInt(dismissed, 10);
    if (isNaN(timestamp)) return false;
    return Date.now() - timestamp < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function saveDismissal(): void {
  try {
    localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
  } catch { /* localStorage unavailable */ }
}

// === Types ===

export interface InstallPromptProps {
  /** Whether game is actively playing (hide banner during gameplay) */
  isPlaying?: boolean;
}

// Extend Window for the install prompt event
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// === Component ===

export function InstallPrompt({ isPlaying = false }: InstallPromptProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Listen for beforeinstallprompt
  useEffect(() => {
    if (isDismissedRecently()) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
    };
  }, []);

  // Show banner after delay, not during gameplay
  useEffect(() => {
    if (!deferredPrompt || isPlaying || dismissed) {
      setVisible(false);
      return;
    }

    showTimerRef.current = setTimeout(() => {
      setVisible(true);
    }, SHOW_DELAY_MS);

    return () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
    };
  }, [deferredPrompt, isPlaying, dismissed]);

  const handleInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
    }
    setVisible(false);
    setDismissed(true);
  }, [deferredPrompt]);

  const handleDismiss = useCallback(() => {
    saveDismissal();
    setVisible(false);
    setDismissed(true);
  }, []);

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 px-4 py-3 flex items-center justify-between gap-3 border-t"
      style={{
        background: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        animation: "install-slide-up 300ms ease-out",
      }}
      data-testid="install-prompt"
      role="banner"
      aria-label="Install app prompt"
    >
      <p className="text-xs text-[var(--text-secondary)] flex-1">
        📱 Install <strong className="text-[var(--text-primary)]">Xiangqi Clash</strong> for the best experience
      </p>

      <button
        onClick={handleInstall}
        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer whitespace-nowrap"
        style={{ background: "var(--player-red-primary)" }}
        data-testid="install-button"
      >
        Install
      </button>

      <button
        onClick={handleDismiss}
        className="text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer px-1"
        aria-label="Dismiss install prompt"
        data-testid="install-dismiss"
      >
        ✕
      </button>
    </div>
  );
}
