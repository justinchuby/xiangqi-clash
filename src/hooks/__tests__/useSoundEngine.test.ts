// @vitest-environment jsdom
/**
 * Tests for useSoundEngine — Web Audio API sound system.
 *
 * Covers: mute toggle, localStorage persistence, volume hierarchy,
 * Watch mode gain, AudioContext lifecycle, sound event dispatch,
 * graceful fallback when AudioContext is unavailable.
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import { useSoundEngine, VOLUME, MODE_GAIN } from "../useSoundEngine";
import type { SoundEvent } from "../useSoundEngine";

// === localStorage mock (Node v25 compatibility) ===

const STORAGE_KEY = "xiangqi-clash-sound";
let store: Record<string, string> = {};

beforeAll(() => {
  const mock = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, val: string) => { store[key] = val; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
  try {
    globalThis.localStorage.setItem("__test__", "1");
    globalThis.localStorage.removeItem("__test__");
    globalThis.localStorage.clear();
  } catch {
    Object.defineProperty(globalThis, "localStorage", { value: mock, writable: true });
  }
});

// === Mock AudioContext ===

interface MockOscillator {
  type: string;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
  gain: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn>; linearRampToValueAtTime: ReturnType<typeof vi.fn>; value: number };
  connect: ReturnType<typeof vi.fn>;
}

function createMockGainNode(): MockGainNode {
  return {
    gain: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      value: 1,
    },
    connect: vi.fn(),
  };
}

function createMockOscillator(): MockOscillator {
  return {
    type: "sine",
    frequency: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
}

/** Tracks the last created MockAudioContext for test assertions */
let lastCreatedCtx: MockAudioContext | null = null;
let ctxCreateCount = 0;

class MockAudioContext {
  currentTime = 0;
  state = "running";
  destination = {};
  _oscillators: MockOscillator[] = [];
  _gainNodes: MockGainNode[] = [];

  constructor() {
    lastCreatedCtx = this;
    ctxCreateCount++;
  }

  createOscillator(): MockOscillator {
    const osc = createMockOscillator();
    this._oscillators.push(osc);
    return osc;
  }

  createGain(): MockGainNode {
    const gain = createMockGainNode();
    this._gainNodes.push(gain);
    return gain;
  }

  resume = vi.fn().mockResolvedValue(undefined);
  close = vi.fn().mockResolvedValue(undefined);
}

// === Setup ===

beforeEach(() => {
  lastCreatedCtx = null;
  ctxCreateCount = 0;
  (window as unknown as Record<string, unknown>).AudioContext = MockAudioContext;
  delete store[STORAGE_KEY];
});

afterEach(() => {
  cleanup();
  delete store[STORAGE_KEY];
  delete (window as unknown as Record<string, unknown>).AudioContext;
});

// === Tests ===

describe("useSoundEngine", () => {
  // --- Mute State ---

  describe("mute state", () => {
    it("defaults to muted when no localStorage value", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(true);
    });

    it("defaults to muted when localStorage is 'off'", () => {
      localStorage.setItem("xiangqi-clash-sound", "off");
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(true);
    });

    it("reads unmuted state from localStorage", () => {
      localStorage.setItem("xiangqi-clash-sound", "on");
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(false);
    });

    it("toggleMute switches from muted to unmuted", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(true);

      act(() => {
        result.current.toggleMute();
      });

      expect(result.current.isMuted).toBe(false);
      expect(localStorage.getItem("xiangqi-clash-sound")).toBe("on");
    });

    it("toggleMute switches from unmuted to muted", () => {
      localStorage.setItem("xiangqi-clash-sound", "on");
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(false);

      act(() => {
        result.current.toggleMute();
      });

      expect(result.current.isMuted).toBe(true);
      expect(localStorage.getItem("xiangqi-clash-sound")).toBe("off");
    });

    it("double toggle returns to original state", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(true);

      act(() => {
        result.current.toggleMute();
        result.current.toggleMute();
      });

      expect(result.current.isMuted).toBe(true);
    });
  });

  // --- AudioContext Lifecycle ---

  describe("AudioContext lifecycle", () => {
    it("does not create AudioContext on mount (lazy init)", () => {
      renderHook(() => useSoundEngine("watch"));
      expect(lastCreatedCtx).toBeNull();
    });

    it("creates AudioContext on first unmute (user gesture)", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));

      act(() => {
        result.current.toggleMute(); // unmute
      });

      expect(ctxCreateCount).toBe(1);
      expect(lastCreatedCtx).not.toBeNull();
    });

    it("does not create duplicate AudioContext on repeated unmutes", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));

      act(() => {
        result.current.toggleMute(); // unmute
        result.current.toggleMute(); // mute
        result.current.toggleMute(); // unmute again
      });

      expect(ctxCreateCount).toBe(1);
    });

    it("continues silently if AudioContext constructor throws", () => {
      (window as unknown as Record<string, unknown>).AudioContext = class {
        constructor() { throw new Error("Not supported"); }
      };

      const { result } = renderHook(() => useSoundEngine("watch"));

      act(() => {
        result.current.toggleMute(); // try to unmute
      });

      // Should not throw — graceful fallback
      expect(result.current.isMuted).toBe(false);

      // playSound should be a no-op without crashing
      act(() => {
        result.current.playSound("move");
      });
    });

    it("continues silently if AudioContext is not available", () => {
      delete (window as unknown as Record<string, unknown>).AudioContext;

      const { result } = renderHook(() => useSoundEngine("watch"));

      act(() => {
        result.current.toggleMute();
      });

      // Should not throw
      act(() => {
        result.current.playSound("move");
      });
    });
  });

  // --- Sound Playback ---

  describe("playSound", () => {
    /** Helper: unmute + return hook result */
    function setupUnmuted(mode: "play" | "watch" = "watch") {
      const hook = renderHook(() => useSoundEngine(mode));
      act(() => {
        hook.result.current.toggleMute();
      });
      return hook;
    }

    it("does not play when muted", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));
      expect(result.current.isMuted).toBe(true);

      act(() => {
        result.current.playSound("move");
      });

      // AudioContext never created when muted
      expect(lastCreatedCtx).toBeNull();
    });

    it("plays move sound (creates oscillator)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("move");
      });

      const ctx = lastCreatedCtx!;
      // Move = 1 oscillator
      expect(ctx._oscillators.length).toBe(1);
      expect(ctx._oscillators[0].start).toHaveBeenCalled();
      expect(ctx._oscillators[0].stop).toHaveBeenCalled();
    });

    it("plays capture sound (creates 2 oscillators: pulse + shimmer)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("capture");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(2);
    });

    it("plays check sound (creates 2 oscillators: dual-tone)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("check");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(2);
    });

    it("plays checkmate sound (creates 4 oscillators: arpeggio)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("checkmate");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(4);
    });

    it("plays brilliant sound (creates 3 oscillators: main + chorus + shimmer)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("brilliant");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(3);
    });

    it("plays blunder sound (creates 1 oscillator: sawtooth)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("blunder");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(1);
      expect(lastCreatedCtx!._oscillators[0].type).toBe("sawtooth");
    });

    it("plays great sound (creates 1 oscillator)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("great");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(1);
    });

    it("plays milestone sound (creates 4 oscillators: chime)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("milestone");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(4);
    });

    it("plays gameStart sound (creates 1 oscillator: sweep)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("gameStart");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(1);
    });

    it("plays draw sound (creates 2 oscillators: descending tones)", () => {
      const { result } = setupUnmuted();

      act(() => {
        result.current.playSound("draw");
      });

      expect(lastCreatedCtx!._oscillators.length).toBe(2);
    });

    it("resumes suspended AudioContext before playing", () => {
      const { result } = setupUnmuted();
      lastCreatedCtx!.state = "suspended";

      act(() => {
        result.current.playSound("move");
      });

      expect(lastCreatedCtx!.resume).toHaveBeenCalled();
    });

    it("does not resume running AudioContext", () => {
      const { result } = setupUnmuted();
      lastCreatedCtx!.state = "running";
      lastCreatedCtx!.resume.mockClear();

      act(() => {
        result.current.playSound("move");
      });

      expect(lastCreatedCtx!.resume).not.toHaveBeenCalled();
    });
  });

  // --- Volume Hierarchy ---

  describe("volume hierarchy", () => {
    it("milestone has highest volume", () => {
      expect(VOLUME.milestone).toBeGreaterThan(VOLUME.checkmate);
      expect(VOLUME.milestone).toBeGreaterThan(VOLUME.check);
      expect(VOLUME.milestone).toBeGreaterThan(VOLUME.brilliant);
      expect(VOLUME.milestone).toBeGreaterThan(VOLUME.capture);
      expect(VOLUME.milestone).toBeGreaterThan(VOLUME.move);
    });

    it("checkmate > check > brilliant/blunder > capture > move", () => {
      expect(VOLUME.checkmate).toBeGreaterThan(VOLUME.check);
      expect(VOLUME.check).toBeGreaterThanOrEqual(VOLUME.brilliant);
      expect(VOLUME.brilliant).toBeGreaterThan(VOLUME.capture);
      expect(VOLUME.capture).toBeGreaterThan(VOLUME.move);
    });

    it("brilliant and blunder have equal volume", () => {
      expect(VOLUME.brilliant).toBe(VOLUME.blunder);
    });

    it("move has lowest volume", () => {
      const allEvents: SoundEvent[] = [
        "move", "capture", "check", "checkmate", "draw",
        "brilliant", "blunder", "great", "milestone", "gameStart",
      ];
      for (const event of allEvents) {
        if (event !== "move") {
          expect(VOLUME[event]).toBeGreaterThanOrEqual(VOLUME.move);
        }
      }
    });
  });

  // --- Watch Mode Gain ---

  describe("Watch mode gain", () => {
    it("play mode has gain 1.0", () => {
      expect(MODE_GAIN.play).toBe(1.0);
    });

    it("watch mode has gain 0.6", () => {
      expect(MODE_GAIN.watch).toBe(0.6);
    });

    it("sets master gain to 0.6 in watch mode when unmuted", () => {
      const { result } = renderHook(() => useSoundEngine("watch"));

      act(() => {
        result.current.toggleMute(); // unmute
      });

      const masterGain = lastCreatedCtx!._gainNodes[0];
      expect(masterGain.gain.setValueAtTime).toHaveBeenCalledWith(0.6, 0);
    });

    it("sets master gain to 1.0 in play mode when unmuted", () => {
      const { result } = renderHook(() => useSoundEngine("play"));

      act(() => {
        result.current.toggleMute(); // unmute
      });

      const masterGain = lastCreatedCtx!._gainNodes[0];
      expect(masterGain.gain.setValueAtTime).toHaveBeenCalledWith(1.0, 0);
    });

    it("sets master gain to 0 when muted", () => {
      localStorage.setItem("xiangqi-clash-sound", "on");
      const { result } = renderHook(() => useSoundEngine("play"));

      // Start unmuted — need to init AudioContext first via a toggleMute cycle
      // Since localStorage says 'on', hook starts unmuted but ctx not yet created
      // Must create ctx first by toggling mute then back
      act(() => {
        result.current.toggleMute(); // mute (creates no ctx since going to muted)
      });
      act(() => {
        result.current.toggleMute(); // unmute (creates ctx)
      });
      act(() => {
        result.current.toggleMute(); // mute again
      });

      const masterGain = lastCreatedCtx!._gainNodes[0];
      const calls = masterGain.gain.setValueAtTime.mock.calls;
      const lastCall = calls[calls.length - 1];
      expect(lastCall[0]).toBe(0);
    });
  });

  // --- All 9 Sound Events Dispatch ---

  describe("all 10 sound events dispatch without error", () => {
    const allEvents: SoundEvent[] = [
      "move", "capture", "check", "checkmate", "draw",
      "brilliant", "blunder", "great", "milestone", "gameStart",
    ];

    for (const event of allEvents) {
      it(`plays '${event}' without throwing`, () => {
        const { result } = renderHook(() => useSoundEngine("play"));

        act(() => {
          result.current.toggleMute(); // unmute
        });

        expect(() => {
          act(() => {
            result.current.playSound(event);
          });
        }).not.toThrow();
      });
    }
  });

  // --- Oscillator Configuration ---

  describe("oscillator configuration", () => {
    function setupAndPlay(event: SoundEvent) {
      const hook = renderHook(() => useSoundEngine("play"));
      act(() => {
        hook.result.current.toggleMute();
      });
      act(() => {
        hook.result.current.playSound(event);
      });
      return lastCreatedCtx!;
    }

    it("move uses sine wave at 440Hz", () => {
      const ctx = setupAndPlay("move");
      const osc = ctx._oscillators[0];
      expect(osc.type).toBe("sine");
      expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(440, 0);
    });

    it("blunder uses sawtooth wave at 110Hz", () => {
      const ctx = setupAndPlay("blunder");
      const osc = ctx._oscillators[0];
      expect(osc.type).toBe("sawtooth");
      expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(110, 0);
    });

    it("gameStart sweeps from 200Hz to 800Hz", () => {
      const ctx = setupAndPlay("gameStart");
      const osc = ctx._oscillators[0];
      expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(200, 0);
      expect(osc.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(800, 0.3);
    });

    it("check creates two tones at 440Hz and 554Hz", () => {
      const ctx = setupAndPlay("check");
      expect(ctx._oscillators.length).toBe(2);
      expect(ctx._oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(440, 0);
      expect(ctx._oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(554, 0);
    });

    it("draw creates two descending tones at 440Hz and 330Hz", () => {
      const ctx = setupAndPlay("draw");
      expect(ctx._oscillators.length).toBe(2);
      expect(ctx._oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(440, 0);
      expect(ctx._oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(330, 0.12);
    });

    it("brilliant creates main + chorus detune + shimmer", () => {
      const ctx = setupAndPlay("brilliant");
      expect(ctx._oscillators.length).toBe(3);
      // Main 880Hz
      expect(ctx._oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(880, 0);
      // Chorus 885Hz
      expect(ctx._oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(885, 0);
      // Shimmer 1760Hz
      expect(ctx._oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(1760, 0);
    });
  });

  // --- Edge Cases ---

  describe("edge cases", () => {
    it("handles rapid successive playSound calls", () => {
      const { result } = renderHook(() => useSoundEngine("play"));
      act(() => {
        result.current.toggleMute();
      });

      expect(() => {
        act(() => {
          result.current.playSound("move");
          result.current.playSound("capture");
          result.current.playSound("check");
          result.current.playSound("brilliant");
        });
      }).not.toThrow();

      expect(lastCreatedCtx!._oscillators.length).toBeGreaterThan(0);
    });

    it("playSound after muting is a no-op", () => {
      const { result } = renderHook(() => useSoundEngine("play"));

      act(() => {
        result.current.toggleMute(); // unmute
      });

      act(() => {
        result.current.playSound("move"); // should play
      });
      const countAfterPlay = lastCreatedCtx!._oscillators.length;
      expect(countAfterPlay).toBe(1);

      act(() => {
        result.current.toggleMute(); // mute
      });

      act(() => {
        result.current.playSound("move"); // should NOT play
      });
      expect(lastCreatedCtx!._oscillators.length).toBe(countAfterPlay);
    });

    it("handles localStorage throwing", () => {
      const originalGetItem = localStorage.getItem;
      const originalSetItem = localStorage.setItem;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (localStorage as any).getItem = () => {
        throw new Error("Storage disabled");
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (localStorage as any).setItem = () => {
        throw new Error("Storage disabled");
      };

      try {
        const { result } = renderHook(() => useSoundEngine("watch"));
        // Should default to muted without crashing
        expect(result.current.isMuted).toBe(true);

        act(() => {
          result.current.toggleMute();
        });
        // Toggle should work even if persistence fails
        expect(result.current.isMuted).toBe(false);
      } finally {
        localStorage.getItem = originalGetItem;
        localStorage.setItem = originalSetItem;
      }
    });
  });
});
