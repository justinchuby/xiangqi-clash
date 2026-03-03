/**
 * useBoardSize — responsive board width based on viewport.
 *
 * Returns the optimal board width in pixels for the current viewport:
 * - Mobile (<640px):  100vw - 32px (16px padding each side)
 * - Tablet (640-1023px): min(100vw - 64px, 500px)
 * - Desktop (≥1024px): 450px
 *
 * Uses ResizeObserver on the board container (or window resize fallback)
 * with 150ms debounce to avoid layout thrashing.
 *
 * Phase 18.
 */

import { useCallback, useEffect, useRef, useState } from "react";

// === Constants ===

/** Tailwind sm breakpoint */
const MOBILE_BREAKPOINT = 640;
/** Tailwind lg breakpoint */
const DESKTOP_BREAKPOINT = 1024;
/** Minimum usable board width (pieces remain legible) */
const MIN_BOARD_WIDTH = 288;
/** Maximum board width */
const MAX_BOARD_WIDTH = 500;
/** Desktop board width (unchanged from pre-responsive) */
const DESKTOP_BOARD_WIDTH = 450;
/** Debounce delay for resize events */
const DEBOUNCE_MS = 150;

export { MOBILE_BREAKPOINT, DESKTOP_BREAKPOINT, MIN_BOARD_WIDTH, MAX_BOARD_WIDTH, DESKTOP_BOARD_WIDTH };

// === Breakpoint Detection ===

export type Breakpoint = "mobile" | "tablet" | "desktop";

export function getBreakpoint(viewportWidth: number): Breakpoint {
  if (viewportWidth < MOBILE_BREAKPOINT) return "mobile";
  if (viewportWidth < DESKTOP_BREAKPOINT) return "tablet";
  return "desktop";
}

export function calculateBoardWidth(viewportWidth: number): number {
  const bp = getBreakpoint(viewportWidth);

  let width: number;
  switch (bp) {
    case "mobile":
      width = viewportWidth - 32; // 16px padding each side
      break;
    case "tablet":
      width = Math.min(viewportWidth - 64, MAX_BOARD_WIDTH); // 32px padding each side
      break;
    case "desktop":
      width = DESKTOP_BOARD_WIDTH;
      break;
  }

  return Math.max(MIN_BOARD_WIDTH, Math.min(width, MAX_BOARD_WIDTH));
}

// === Hook ===

export interface UseBoardSizeReturn {
  /** Board width in px */
  boardWidth: number;
  /** Current breakpoint */
  breakpoint: Breakpoint;
  /** Ref to attach to the board container (optional, for container-based sizing) */
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export function useBoardSize(): UseBoardSizeReturn {
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : DESKTOP_BREAKPOINT,
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleResize = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setViewportWidth(window.innerWidth);
      timerRef.current = null;
    }, DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    // Use ResizeObserver if container ref is set, otherwise window resize
    if (typeof window === "undefined") return;

    const observer =
      typeof ResizeObserver !== "undefined" && containerRef.current
        ? new ResizeObserver(handleResize)
        : null;

    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    } else {
      window.addEventListener("resize", handleResize);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener("resize", handleResize);
      }
    };
  }, [handleResize]);

  const boardWidth = calculateBoardWidth(viewportWidth);
  const breakpoint = getBreakpoint(viewportWidth);

  return { boardWidth, breakpoint, containerRef };
}
