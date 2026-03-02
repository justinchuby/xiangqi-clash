// @vitest-environment jsdom
/**
 * Tests for useChessClock hook.
 * Covers: init, start, tick, increment, pause/resume, stop, reset, timeout.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useChessClock,
  TIME_PRESETS,
  type TimeControlConfig,
} from "../useChessClock";

// Mock RAF
let rafCallbacks: Map<number, FrameRequestCallback> = new Map();
let nextRafId = 1;

function mockRaf(cb: FrameRequestCallback): number {
  const id = nextRafId++;
  rafCallbacks.set(id, cb);
  return id;
}

function mockCancelRaf(id: number) {
  rafCallbacks.delete(id);
}

function flushRaf(now: number) {
  const cbs = [...rafCallbacks.values()];
  rafCallbacks.clear();
  for (const cb of cbs) cb(now);
}

// Mock performance.now
let mockNow = 0;

beforeEach(() => {
  vi.useFakeTimers();
  mockNow = 1000;
  rafCallbacks = new Map();
  nextRafId = 1;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(mockRaf);
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(mockCancelRaf);
  vi.spyOn(performance, "now").mockImplementation(() => mockNow);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const BLITZ: TimeControlConfig = { initialTime: 180, increment: 2 };
const RAPID: TimeControlConfig = { initialTime: 600, increment: 5 };
const NONE: TimeControlConfig = { initialTime: 0, increment: 0 };

describe("useChessClock", () => {
  // --- Initialization ---

  describe("initialization", () => {
    it("starts in idle state with correct initial time", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      const [snapshot] = result.current;
      expect(snapshot.state).toBe("idle");
      expect(snapshot.humanTimeMs).toBe(180_000);
      expect(snapshot.aiElapsedMs).toBe(0);
      expect(snapshot.isEnabled).toBe(true);
      expect(snapshot.lastIncrement).toBeNull();
    });

    it("disabled when initialTime is 0", () => {
      const { result } = renderHook(() =>
        useChessClock(NONE, "red", "red"),
      );
      const [snapshot] = result.current;
      expect(snapshot.isEnabled).toBe(false);
      expect(snapshot.humanTimeMs).toBe(0);
    });

    it("exports TIME_PRESETS with correct values", () => {
      expect(TIME_PRESETS.blitz).toEqual({ initialTime: 180, increment: 2 });
      expect(TIME_PRESETS.rapid).toEqual({ initialTime: 600, increment: 5 });
      expect(TIME_PRESETS.classical).toEqual({ initialTime: 1800, increment: 0 });
      expect(TIME_PRESETS.none).toEqual({ initialTime: 0, increment: 0 });
    });
  });

  // --- Start ---

  describe("start", () => {
    it("transitions from idle to running", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      expect(result.current[0].state).toBe("running");
    });

    it("does nothing when disabled (no time control)", () => {
      const { result } = renderHook(() =>
        useChessClock(NONE, "red", "red"),
      );
      act(() => result.current[1].start());
      expect(result.current[0].state).toBe("idle");
    });

    it("starts RAF loop", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      expect(window.requestAnimationFrame).toHaveBeenCalled();
    });
  });

  // --- Tick / Countdown ---

  describe("countdown", () => {
    it("counts down human time on human turn", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());

      // Simulate 1 second passing
      mockNow = 2000;
      act(() => flushRaf(mockNow));

      expect(result.current[0].humanTimeMs).toBeLessThan(180_000);
      expect(result.current[0].humanTimeMs).toBeGreaterThanOrEqual(179_000);
    });

    it("does NOT count down human time on AI turn", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "black"),
      );
      act(() => result.current[1].start());

      mockNow = 2000;
      act(() => flushRaf(mockNow));

      // Human time should remain unchanged
      expect(result.current[0].humanTimeMs).toBe(180_000);
    });

    it("counts AI elapsed time on AI turn", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "black"),
      );
      act(() => result.current[1].start());

      mockNow = 2000;
      act(() => flushRaf(mockNow));

      expect(result.current[0].aiElapsedMs).toBeGreaterThan(0);
    });

    it("clamps delta to 200ms to handle tab backgrounding", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());

      // Simulate huge gap (5 seconds — tab was backgrounded)
      mockNow = 6000;
      act(() => flushRaf(mockNow));

      // Should only subtract ~200ms, not 5000ms
      expect(result.current[0].humanTimeMs).toBeGreaterThanOrEqual(179_800);
    });

    it("never goes below 0", () => {
      const shortConfig: TimeControlConfig = { initialTime: 1, increment: 0 };
      const { result } = renderHook(() =>
        useChessClock(shortConfig, "red", "red"),
      );
      act(() => result.current[1].start());

      // Drain the clock
      for (let i = 0; i < 10; i++) {
        mockNow += 200;
        act(() => flushRaf(mockNow));
      }

      expect(result.current[0].humanTimeMs).toBe(0);
    });
  });

  // --- Timeout ---

  describe("timeout", () => {
    it("calls onTimeout when time reaches 0", () => {
      const onTimeout = vi.fn();
      const shortConfig: TimeControlConfig = { initialTime: 1, increment: 0 };
      const { result } = renderHook(() =>
        useChessClock(shortConfig, "red", "red", onTimeout),
      );
      act(() => result.current[1].start());

      // Drain clock
      for (let i = 0; i < 10; i++) {
        mockNow += 200;
        act(() => flushRaf(mockNow));
      }

      expect(onTimeout).toHaveBeenCalledTimes(1);
      expect(result.current[0].state).toBe("stopped");
    });

    it("stops the RAF loop on timeout", () => {
      const shortConfig: TimeControlConfig = { initialTime: 1, increment: 0 };
      const { result } = renderHook(() =>
        useChessClock(shortConfig, "red", "red"),
      );
      act(() => result.current[1].start());

      for (let i = 0; i < 10; i++) {
        mockNow += 200;
        act(() => flushRaf(mockNow));
      }

      expect(result.current[0].state).toBe("stopped");
      // No more RAF callbacks should be scheduled
      expect(rafCallbacks.size).toBe(0);
    });
  });

  // --- Fischer Increment ---

  describe("Fischer increment", () => {
    it("adds increment after human move", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());

      // Simulate some time passing
      mockNow = 2000;
      act(() => flushRaf(mockNow));
      const timeBeforeIncrement = result.current[0].humanTimeMs;

      // Human makes a move
      act(() => result.current[1].onMove("red"));

      // Should add 2 seconds
      expect(result.current[0].humanTimeMs).toBe(timeBeforeIncrement + 2000);
    });

    it("sets lastIncrement for flash animation", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].onMove("red"));

      expect(result.current[0].lastIncrement).toBe(2);
    });

    it("clears lastIncrement after 1600ms", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].onMove("red"));

      expect(result.current[0].lastIncrement).toBe(2);

      act(() => vi.advanceTimersByTime(1600));
      expect(result.current[0].lastIncrement).toBeNull();
    });

    it("does NOT add increment on AI move", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());

      const timeBefore = result.current[0].humanTimeMs;
      act(() => result.current[1].onMove("black"));

      expect(result.current[0].humanTimeMs).toBe(timeBefore);
    });

    it("resets AI elapsed on each move", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "black"),
      );
      act(() => result.current[1].start());

      mockNow = 2000;
      act(() => flushRaf(mockNow));
      expect(result.current[0].aiElapsedMs).toBeGreaterThan(0);

      act(() => result.current[1].onMove("black"));
      expect(result.current[0].aiElapsedMs).toBe(0);
    });

    it("respects rapid increment (5s)", () => {
      const { result } = renderHook(() =>
        useChessClock(RAPID, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].onMove("red"));

      expect(result.current[0].humanTimeMs).toBe(600_000 + 5000);
      expect(result.current[0].lastIncrement).toBe(5);
    });

    it("does not add increment when no time control", () => {
      const { result } = renderHook(() =>
        useChessClock(NONE, "red", "red"),
      );
      act(() => result.current[1].onMove("red"));
      expect(result.current[0].humanTimeMs).toBe(0);
    });
  });

  // --- Pause / Resume ---

  describe("pause and resume", () => {
    it("pauses the clock", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].pause());

      expect(result.current[0].state).toBe("paused");
    });

    it("does not count down while paused", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].pause());

      const timeBefore = result.current[0].humanTimeMs;
      mockNow = 5000;
      act(() => flushRaf(mockNow));

      expect(result.current[0].humanTimeMs).toBe(timeBefore);
    });

    it("resumes from pause", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].pause());
      act(() => result.current[1].resume());

      expect(result.current[0].state).toBe("running");
    });

    it("resume only works from paused state", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      // In idle state, resume should be no-op
      act(() => result.current[1].resume());
      expect(result.current[0].state).toBe("idle");
    });

    it("pause only works from running state", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      // In idle state, pause should be no-op
      act(() => result.current[1].pause());
      expect(result.current[0].state).toBe("idle");
    });
  });

  // --- Stop ---

  describe("stop", () => {
    it("stops the clock", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].stop());

      expect(result.current[0].state).toBe("stopped");
    });

    it("prevents further moves", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      act(() => result.current[1].stop());

      const timeBefore = result.current[0].humanTimeMs;
      act(() => result.current[1].onMove("red"));
      expect(result.current[0].humanTimeMs).toBe(timeBefore);
    });
  });

  // --- Reset ---

  describe("reset", () => {
    it("resets to initial state", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      mockNow = 2000;
      act(() => flushRaf(mockNow));

      act(() => result.current[1].reset());

      expect(result.current[0].state).toBe("idle");
      expect(result.current[0].humanTimeMs).toBe(180_000);
      expect(result.current[0].aiElapsedMs).toBe(0);
      expect(result.current[0].lastIncrement).toBeNull();
    });

    it("accepts new config on reset", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());

      act(() => result.current[1].reset(RAPID));
      expect(result.current[0].humanTimeMs).toBe(600_000);
    });
  });

  // --- Unmount cleanup ---

  describe("cleanup", () => {
    it("cancels RAF on unmount", () => {
      const { result, unmount } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());
      expect(rafCallbacks.size).toBeGreaterThan(0);

      unmount();
      expect(rafCallbacks.size).toBe(0);
    });
  });

  // --- SC22: strictMode ---

  describe("strictMode (SC22)", () => {
    it("defaults to 200ms dt clamp without strictMode", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red"),
      );
      act(() => result.current[1].start());

      // Simulate a 500ms gap (tab backgrounded)
      mockNow += 500;
      act(() => flushRaf(mockNow));

      // With 200ms clamp: only 200ms deducted from 180000ms = 179800ms
      expect(result.current[0].humanTimeMs).toBe(179_800);
    });

    it("clamps to 50ms with strictMode: true", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red", undefined, { strictMode: true }),
      );
      act(() => result.current[1].start());

      // Simulate a 500ms gap
      mockNow += 500;
      act(() => flushRaf(mockNow));

      // With 50ms clamp: only 50ms deducted from 180000ms = 179950ms
      expect(result.current[0].humanTimeMs).toBe(179_950);
    });

    it("allows normal ticks below 50ms in strictMode", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red", undefined, { strictMode: true }),
      );
      act(() => result.current[1].start());

      // Normal 16ms tick (typical RAF interval)
      mockNow += 16;
      act(() => flushRaf(mockNow));

      expect(result.current[0].humanTimeMs).toBe(180_000 - 16);
    });

    it("strictMode: false behaves same as default", () => {
      const { result } = renderHook(() =>
        useChessClock(BLITZ, "red", "red", undefined, { strictMode: false }),
      );
      act(() => result.current[1].start());

      mockNow += 500;
      act(() => flushRaf(mockNow));

      expect(result.current[0].humanTimeMs).toBe(179_800);
    });
  });
});
