/**
 * OfflineIndicator — shows when the app loses network connectivity.
 *
 * Subtle top banner: "⚡ Offline — some features unavailable"
 * Appears when navigator.onLine is false. Auto-hides on reconnect.
 * Does NOT block interaction (pointer-events: none on the banner).
 *
 * Phase 18 — SC#29.
 */

import { useState, useEffect } from "react";

// === Hook ===

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return isOnline;
}

// === Component ===

export interface OfflineIndicatorProps {
  /** Override online status (for testing) */
  isOnline?: boolean;
}

export function OfflineIndicator({ isOnline: isOnlineOverride }: OfflineIndicatorProps) {
  const hookOnline = useOnlineStatus();
  const isOnline = isOnlineOverride ?? hookOnline;

  if (isOnline) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 px-4 py-2 text-center text-xs font-medium pointer-events-none"
      style={{
        background: "var(--bg-tertiary)",
        color: "var(--text-secondary)",
        borderBottom: "1px solid var(--border-subtle)",
        animation: "install-slide-down 200ms ease-out",
      }}
      data-testid="offline-indicator"
      role="status"
      aria-live="polite"
    >
      ⚡ Offline — some features unavailable
    </div>
  );
}
