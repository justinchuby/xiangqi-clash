/**
 * Tests for useHapticEngine hook.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useHapticEngine,
  HAPTIC_PATTERNS,
  HAPTIC_STORAGE_KEY,
  isTouchDevice,
  isVibrationAvailable,
  loadHapticPreference,
  saveHapticPreference,
  type HapticEvent,
} from "../useHapticEngine";

// === Mocks ===

const vibrateMock = vi.fn().mockReturnValue(true);
let localStorageData: Record<string, string> = {};

function setupVibrationAPI(available: boolean) {
  if (available) {
    Object.defineProperty(navigator, "vibrate", {
      value: vibrateMock,
      writable: true,
      configurable: true,
    });
  } else {
    Object.defineProperty(navigator, "vibrate", {
      value: undefined,
      writable: true,
      configurable: true,
    });
  }
}

function setupTouchDevice(isTouch: boolean) {
  if (isTouch) {
    Object.defineProperty(window, "ontouchstart", {
      value: null,
      writable: true,
      configurable: true,
    });
  } else {
    // Remove ontouchstart if exists
    delete (window as unknown as Record<string, unknown>).ontouchstart;
  }
  Object.defineProperty(navigator, "maxTouchPoints", {
    value: isTouch ? 2 : 0,
    writable: true,
    configurable: true,
  });
}

function setupReducedMotion(reduced: boolean) {
  Object.defineProperty(window, "matchMedia", {
    value: vi.fn().mockReturnValue({ matches: reduced }),
    writable: true,
    configurable: true,
  });
}

beforeEach(() => {
  vibrateMock.mockClear();
  localStorageData = {};
  Object.defineProperty(window, "localStorage", {
    value: {
      getItem: vi.fn((key: string) => localStorageData[key] ?? null),
      setItem: vi.fn((key: string, val: string) => { localStorageData[key] = val; }),
      removeItem: vi.fn((key: string) => { delete localStorageData[key]; }),
    },
    writable: true,
    configurable: true,
  });
  setupVibrationAPI(true);
  setupTouchDevice(false);
  setupReducedMotion(false);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// === Helper tests ===

describe("isTouchDevice", () => {
  it("returns false on desktop", () => {
    setupTouchDevice(false);
    expect(isTouchDevice()).toBe(false);
  });

  it("returns true when ontouchstart exists", () => {
    setupTouchDevice(true);
    expect(isTouchDevice()).toBe(true);
  });
});

describe("isVibrationAvailable", () => {
  it("returns true when navigator.vibrate exists", () => {
    setupVibrationAPI(true);
    expect(isVibrationAvailable()).toBe(true);
  });

  it("returns false when navigator.vibrate is missing", () => {
    setupVibrationAPI(false);
    expect(isVibrationAvailable()).toBe(false);
  });
});

describe("loadHapticPreference", () => {
  it("defaults to false on desktop (no touch)", () => {
    setupTouchDevice(false);
    expect(loadHapticPreference()).toBe(false);
  });

  it("defaults to true on touch device", () => {
    setupTouchDevice(true);
    expect(loadHapticPreference()).toBe(true);
  });

  it("reads stored 'on' preference", () => {
    localStorageData[HAPTIC_STORAGE_KEY] = "on";
    expect(loadHapticPreference()).toBe(true);
  });

  it("reads stored 'off' preference", () => {
    localStorageData[HAPTIC_STORAGE_KEY] = "off";
    expect(loadHapticPreference()).toBe(false);
  });
});

describe("saveHapticPreference", () => {
  it("stores 'on' to localStorage", () => {
    saveHapticPreference(true);
    expect(localStorageData[HAPTIC_STORAGE_KEY]).toBe("on");
  });

  it("stores 'off' to localStorage", () => {
    saveHapticPreference(false);
    expect(localStorageData[HAPTIC_STORAGE_KEY]).toBe("off");
  });
});

// === Hook tests ===

describe("useHapticEngine", () => {
  it("returns correct initial state on desktop", () => {
    setupTouchDevice(false);
    const { result } = renderHook(() => useHapticEngine());
    expect(result.current.isHapticEnabled).toBe(false);
    expect(result.current.isAvailable).toBe(true);
  });

  it("returns isAvailable: false when Vibration API missing", () => {
    setupVibrationAPI(false);
    const { result } = renderHook(() => useHapticEngine());
    expect(result.current.isAvailable).toBe(false);
  });

  it("defaults to enabled on touch device", () => {
    setupTouchDevice(true);
    const { result } = renderHook(() => useHapticEngine());
    expect(result.current.isHapticEnabled).toBe(true);
  });

  it("toggleHaptic switches state and persists", () => {
    const { result } = renderHook(() => useHapticEngine());
    expect(result.current.isHapticEnabled).toBe(false);

    act(() => result.current.toggleHaptic());
    expect(result.current.isHapticEnabled).toBe(true);
    expect(localStorageData[HAPTIC_STORAGE_KEY]).toBe("on");

    act(() => result.current.toggleHaptic());
    expect(result.current.isHapticEnabled).toBe(false);
    expect(localStorageData[HAPTIC_STORAGE_KEY]).toBe("off");
  });

  describe("vibrate()", () => {
    const ALL_EVENTS: HapticEvent[] = [
      "move", "capture", "check", "checkmate", "gameStart", "blunder", "brilliant",
    ];

    it("calls navigator.vibrate with correct pattern for each event", () => {
      // Enable haptic first
      localStorageData[HAPTIC_STORAGE_KEY] = "on";
      const { result } = renderHook(() => useHapticEngine());

      for (const event of ALL_EVENTS) {
        vibrateMock.mockClear();
        act(() => result.current.vibrate(event));
        expect(vibrateMock).toHaveBeenCalledWith(HAPTIC_PATTERNS[event]);
      }
    });

    it("does not vibrate when disabled", () => {
      const { result } = renderHook(() => useHapticEngine());
      expect(result.current.isHapticEnabled).toBe(false);

      act(() => result.current.vibrate("move"));
      expect(vibrateMock).not.toHaveBeenCalled();
    });

    it("does not vibrate when Vibration API unavailable", () => {
      setupVibrationAPI(false);
      localStorageData[HAPTIC_STORAGE_KEY] = "on";
      const { result } = renderHook(() => useHapticEngine());

      act(() => result.current.vibrate("move"));
      expect(vibrateMock).not.toHaveBeenCalled();
    });

    it("does not vibrate when prefers-reduced-motion is set", () => {
      setupReducedMotion(true);
      localStorageData[HAPTIC_STORAGE_KEY] = "on";
      const { result } = renderHook(() => useHapticEngine());

      act(() => result.current.vibrate("checkmate"));
      expect(vibrateMock).not.toHaveBeenCalled();
    });

    it("vibrates after toggle enables", () => {
      const { result } = renderHook(() => useHapticEngine());

      act(() => result.current.toggleHaptic());
      act(() => result.current.vibrate("capture"));
      expect(vibrateMock).toHaveBeenCalledWith(HAPTIC_PATTERNS.capture);
    });

    it("stops vibrating after toggle disables", () => {
      localStorageData[HAPTIC_STORAGE_KEY] = "on";
      const { result } = renderHook(() => useHapticEngine());

      act(() => result.current.toggleHaptic());
      vibrateMock.mockClear();
      act(() => result.current.vibrate("move"));
      expect(vibrateMock).not.toHaveBeenCalled();
    });
  });
});

// === Pattern correctness ===

describe("HAPTIC_PATTERNS", () => {
  it("has all 7 event patterns defined", () => {
    const events: HapticEvent[] = ["move", "capture", "check", "checkmate", "gameStart", "blunder", "brilliant"];
    for (const event of events) {
      expect(HAPTIC_PATTERNS[event]).toBeDefined();
    }
  });

  it("move is a single light tap (10ms)", () => {
    expect(HAPTIC_PATTERNS.move).toBe(10);
  });

  it("capture is a double tap pattern", () => {
    expect(HAPTIC_PATTERNS.capture).toEqual([15, 30, 15]);
  });

  it("check is a triple pulse pattern", () => {
    expect(HAPTIC_PATTERNS.check).toEqual([20, 40, 20, 40, 20]);
  });

  it("checkmate is a dramatic crescendo pattern", () => {
    expect(HAPTIC_PATTERNS.checkmate).toEqual([30, 50, 30, 50, 50, 30]);
  });

  it("brilliant is a quick sparkle pattern", () => {
    expect(HAPTIC_PATTERNS.brilliant).toEqual([10, 20, 10, 20, 10]);
  });

  it("blunder is a heavy single buzz (40ms)", () => {
    expect(HAPTIC_PATTERNS.blunder).toBe(40);
  });

  it("gameStart is a confirmation tap (15ms)", () => {
    expect(HAPTIC_PATTERNS.gameStart).toBe(15);
  });
});
