/**
 * ShareButton — reusable 3-state share button with clipboard fallback.
 *
 * State machine: "idle" → "copied" (2s) → "idle"
 *                "idle" → "error" (shows fallback input) → "idle"
 *
 * SC37: If navigator.clipboard.writeText fails, shows a readonly input
 * with the URL for manual copying.
 *
 * Used in 3 places: GameOverlay, ReplayViewer header, Stats timeline.
 * Phase 11 — Replay & Analysis.
 */

import { useState, useCallback, useRef, useEffect } from "react";

export type ShareButtonVariant = "default" | "compact" | "icon";

export interface ShareButtonProps {
  /** URL to copy to clipboard */
  url: string;
  /** Visual variant: default (game-over), compact (replay header), icon (timeline) */
  variant?: ShareButtonVariant;
  /** Additional CSS classes */
  className?: string;
}

type ShareState = "idle" | "copied" | "error";

export function ShareButton({ url, variant = "default", className = "" }: ShareButtonProps) {
  const [state, setState] = useState<ShareState>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Auto-select fallback input on error
  useEffect(() => {
    if (state === "error" && inputRef.current) {
      inputRef.current.select();
    }
  }, [state]);

  const handleCopy = useCallback(async () => {
    if (state === "copied") return;

    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      timerRef.current = setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("error");
    }
  }, [url, state]);

  const handleDismissError = useCallback(() => {
    setState("idle");
  }, []);

  // Icon-only variant for stats timeline
  if (variant === "icon") {
    return (
      <span className={`inline-flex items-center ${className}`}>
        <button
          onClick={handleCopy}
          className="text-xs cursor-pointer opacity-50 hover:opacity-100 transition-opacity"
          title="Copy replay link"
          data-testid="share-icon"
        >
          {state === "copied" ? "✅" : "📋"}
        </button>
        {state === "error" && (
          <div className="absolute right-0 top-full mt-1 z-50" data-testid="share-fallback">
            <div
              className="flex items-center gap-1 rounded-lg p-2 text-xs"
              style={{ background: "var(--bg-primary)", border: "1px solid var(--border-subtle)" }}
            >
              <input
                ref={inputRef}
                readOnly
                value={url}
                className="text-[10px] bg-transparent text-[var(--text-primary)] w-40 outline-none"
                onClick={(e) => (e.target as HTMLInputElement).select()}
                data-testid="share-fallback-input"
              />
              <button onClick={handleDismissError} className="text-[var(--text-tertiary)] cursor-pointer">✕</button>
            </div>
          </div>
        )}
      </span>
    );
  }

  // Compact variant for replay header
  if (variant === "compact") {
    return (
      <div className={`inline-flex flex-col items-center ${className}`}>
        <button
          onClick={handleCopy}
          className="px-3 py-1 rounded text-xs cursor-pointer transition-colors"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--border-subtle)",
            color: state === "copied" ? "#34D399" : "var(--text-secondary)",
          }}
          data-testid="share-button"
        >
          {state === "copied" ? "✅ Copied!" : "📋 Share"}
        </button>
        {state === "error" && (
          <div className="mt-1" data-testid="share-fallback">
            <div
              className="flex items-center gap-1 rounded-lg p-2 text-xs"
              style={{ background: "var(--bg-primary)", border: "1px solid var(--border-subtle)" }}
            >
              <span className="text-[var(--text-tertiary)]">Copy link:</span>
              <input
                ref={inputRef}
                readOnly
                value={url}
                className="text-[10px] bg-transparent text-[var(--text-primary)] w-40 outline-none"
                onClick={(e) => (e.target as HTMLInputElement).select()}
                data-testid="share-fallback-input"
              />
              <button onClick={handleDismissError} className="text-[var(--text-tertiary)] cursor-pointer">✕</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Default variant for game-over overlay
  return (
    <div className={`flex flex-col items-center ${className}`}>
      <button
        onClick={handleCopy}
        className="px-4 py-2 rounded-lg text-sm cursor-pointer transition-colors"
        style={{
          background: "var(--bg-secondary)",
          border: "1px solid var(--border-subtle)",
          color: state === "copied" ? "#34D399" : "var(--text-secondary)",
        }}
        data-testid="share-button"
      >
        {state === "copied" ? "✅ Copied!" : "📋 Share Game"}
      </button>
      {state === "error" && (
        <div className="mt-2 w-full max-w-xs" data-testid="share-fallback">
          <div
            className="flex items-center gap-2 rounded-lg p-3 text-xs"
            style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-subtle)" }}
          >
            <span className="text-[var(--text-tertiary)] whitespace-nowrap">Copy link:</span>
            <input
              ref={inputRef}
              readOnly
              value={url}
              className="text-xs bg-transparent text-[var(--text-primary)] flex-1 min-w-0 outline-none"
              onClick={(e) => (e.target as HTMLInputElement).select()}
              data-testid="share-fallback-input"
            />
            <button onClick={handleDismissError} className="text-[var(--text-tertiary)] cursor-pointer">✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
