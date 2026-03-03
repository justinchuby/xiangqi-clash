/**
 * Tests for useBoardSize hook — responsive board sizing.
 *
 * Phase 18.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import {
  useBoardSize,
  getBreakpoint,
  calculateBoardWidth,
  MOBILE_BREAKPOINT,
  DESKTOP_BREAKPOINT,
  MIN_BOARD_WIDTH,
  MAX_BOARD_WIDTH,
  DESKTOP_BOARD_WIDTH,
} from "../useBoardSize";

// === Pure function tests ===

describe("getBreakpoint", () => {
  it("returns 'mobile' below 640px", () => {
    expect(getBreakpoint(320)).toBe("mobile");
    expect(getBreakpoint(375)).toBe("mobile");
    expect(getBreakpoint(639)).toBe("mobile");
  });

  it("returns 'tablet' from 640px to 1023px", () => {
    expect(getBreakpoint(640)).toBe("tablet");
    expect(getBreakpoint(768)).toBe("tablet");
    expect(getBreakpoint(1023)).toBe("tablet");
  });

  it("returns 'desktop' at 1024px and above", () => {
    expect(getBreakpoint(1024)).toBe("desktop");
    expect(getBreakpoint(1440)).toBe("desktop");
    expect(getBreakpoint(1920)).toBe("desktop");
  });

  it("boundary: 640 is tablet not mobile", () => {
    expect(getBreakpoint(MOBILE_BREAKPOINT)).toBe("tablet");
  });

  it("boundary: 1024 is desktop not tablet", () => {
    expect(getBreakpoint(DESKTOP_BREAKPOINT)).toBe("desktop");
  });
});

describe("calculateBoardWidth", () => {
  // Mobile: 100vw - 32px
  it("mobile 320px viewport → 288px board", () => {
    expect(calculateBoardWidth(320)).toBe(288);
  });

  it("mobile 375px viewport → 343px board", () => {
    expect(calculateBoardWidth(375)).toBe(343);
  });

  it("mobile 414px viewport → 382px board", () => {
    expect(calculateBoardWidth(414)).toBe(382);
  });

  // Tablet: min(100vw - 64px, 500px)
  it("tablet 640px viewport → 500px (capped)", () => {
    // 640 - 64 = 576, but max is 500
    expect(calculateBoardWidth(640)).toBe(MAX_BOARD_WIDTH);
  });

  it("tablet 768px viewport → 500px (capped)", () => {
    expect(calculateBoardWidth(768)).toBe(MAX_BOARD_WIDTH);
  });

  // Desktop: fixed 450px
  it("desktop 1024px viewport → 450px", () => {
    expect(calculateBoardWidth(1024)).toBe(DESKTOP_BOARD_WIDTH);
  });

  it("desktop 1920px viewport → 450px", () => {
    expect(calculateBoardWidth(1920)).toBe(DESKTOP_BOARD_WIDTH);
  });

  // Minimum enforcement
  it("enforces minimum board width of 288px", () => {
    // Viewport 300px → 300-32 = 268, but min is 288
    expect(calculateBoardWidth(300)).toBe(MIN_BOARD_WIDTH);
  });

  it("very small viewport still returns MIN_BOARD_WIDTH", () => {
    expect(calculateBoardWidth(200)).toBe(MIN_BOARD_WIDTH);
  });

  // Max enforcement
  it("never exceeds MAX_BOARD_WIDTH", () => {
    for (const vw of [320, 640, 768, 1024, 1440, 1920]) {
      expect(calculateBoardWidth(vw)).toBeLessThanOrEqual(MAX_BOARD_WIDTH);
    }
  });
});

// === Hook tests ===

describe("useBoardSize", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Default to desktop
    Object.defineProperty(window, "innerWidth", { value: 1440, writable: true, configurable: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("returns desktop values for wide viewport", () => {
    Object.defineProperty(window, "innerWidth", { value: 1440 });
    const { result } = renderHook(() => useBoardSize());
    expect(result.current.breakpoint).toBe("desktop");
    expect(result.current.boardWidth).toBe(DESKTOP_BOARD_WIDTH);
  });

  it("returns mobile values for narrow viewport", () => {
    Object.defineProperty(window, "innerWidth", { value: 375 });
    const { result } = renderHook(() => useBoardSize());
    expect(result.current.breakpoint).toBe("mobile");
    expect(result.current.boardWidth).toBe(343);
  });

  it("returns tablet values for medium viewport", () => {
    Object.defineProperty(window, "innerWidth", { value: 768 });
    const { result } = renderHook(() => useBoardSize());
    expect(result.current.breakpoint).toBe("tablet");
    expect(result.current.boardWidth).toBe(MAX_BOARD_WIDTH);
  });

  it("updates on window resize (debounced)", () => {
    Object.defineProperty(window, "innerWidth", { value: 1440 });
    const { result } = renderHook(() => useBoardSize());
    expect(result.current.breakpoint).toBe("desktop");

    // Simulate resize to mobile
    Object.defineProperty(window, "innerWidth", { value: 375 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
      vi.advanceTimersByTime(200); // Past 150ms debounce
    });

    expect(result.current.breakpoint).toBe("mobile");
    expect(result.current.boardWidth).toBe(343);
  });

  it("debounces rapid resize events", () => {
    Object.defineProperty(window, "innerWidth", { value: 1440 });
    const { result } = renderHook(() => useBoardSize());

    // Fire multiple resizes
    Object.defineProperty(window, "innerWidth", { value: 800 });
    act(() => { window.dispatchEvent(new Event("resize")); });

    Object.defineProperty(window, "innerWidth", { value: 600 });
    act(() => { window.dispatchEvent(new Event("resize")); });

    Object.defineProperty(window, "innerWidth", { value: 375 });
    act(() => { window.dispatchEvent(new Event("resize")); });

    // Before debounce: still desktop
    expect(result.current.breakpoint).toBe("desktop");

    // After debounce: should be mobile (last value wins)
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current.breakpoint).toBe("mobile");
  });

  it("provides containerRef", () => {
    const { result } = renderHook(() => useBoardSize());
    expect(result.current.containerRef).toBeDefined();
    expect(result.current.containerRef.current).toBeNull();
  });
});
