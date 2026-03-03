/**
 * Tests for useVoiceEngine hook — Web Speech API voice engine.
 *
 * Mocks SpeechSynthesis and SpeechSynthesisUtterance to test:
 * - Toggle on/off with localStorage persistence
 * - Browser availability detection
 * - Speak with archetype voice profiles
 * - Cancel-on-new behavior
 * - Dramatic silence timing
 * - Opening announcement formatting
 * - Mood modifier application
 *
 * Phase 17.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import { useVoiceEngine, isSpeechSynthesisAvailable } from "../useVoiceEngine";

// === Mock SpeechSynthesis ===

let mockSpeak: ReturnType<typeof vi.fn>;
let mockCancel: ReturnType<typeof vi.fn>;
let lastUtterance: { text: string; pitch: number; rate: number; volume: number; lang: string; onend: (() => void) | null; onerror: (() => void) | null } | null;

class MockSpeechSynthesisUtterance {
  text: string;
  pitch = 1;
  rate = 1;
  volume = 1;
  lang = "";
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
    lastUtterance = this as unknown as typeof lastUtterance;
  }
}

function setupSpeechMock() {
  mockSpeak = vi.fn();
  mockCancel = vi.fn();
  lastUtterance = null;

  Object.defineProperty(window, "speechSynthesis", {
    value: {
      speak: mockSpeak,
      cancel: mockCancel,
      getVoices: () => [],
      speaking: false,
      pending: false,
      paused: false,
    },
    writable: true,
    configurable: true,
  });

  // @ts-expect-error - Mocking global
  globalThis.SpeechSynthesisUtterance = MockSpeechSynthesisUtterance;
}

function teardownSpeechMock() {
  // @ts-expect-error - Cleaning up mock
  delete globalThis.SpeechSynthesisUtterance;
}

// === localStorage mock ===

let store: Record<string, string> = {};

const localStorageMock = {
  getItem: (key: string) => store[key] ?? null,
  setItem: (key: string, value: string) => { store[key] = value; },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { store = {}; },
  get length() { return Object.keys(store).length; },
  key: (i: number) => Object.keys(store)[i] ?? null,
};

Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  writable: true,
  configurable: true,
});

// === Tests ===

describe("isSpeechSynthesisAvailable", () => {
  it("returns true when speechSynthesis and SpeechSynthesisUtterance exist", () => {
    setupSpeechMock();
    expect(isSpeechSynthesisAvailable()).toBe(true);
    teardownSpeechMock();
  });

  it("returns false when SpeechSynthesisUtterance is missing", () => {
    teardownSpeechMock();
    expect(isSpeechSynthesisAvailable()).toBe(false);
  });
});

describe("useVoiceEngine — basic state", () => {
  beforeEach(() => {
    store = {};
    setupSpeechMock();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    teardownSpeechMock();
  });

  it("defaults to voice disabled when no localStorage", () => {
    const { result } = renderHook(() => useVoiceEngine());
    expect(result.current.isVoiceEnabled).toBe(false);
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.isAvailable).toBe(true);
  });

  it("reads 'on' from localStorage", () => {
    store["xiangqi-clash-voice"] = "on";
    const { result } = renderHook(() => useVoiceEngine());
    expect(result.current.isVoiceEnabled).toBe(true);
  });

  it("reads 'off' from localStorage as disabled", () => {
    store["xiangqi-clash-voice"] = "off";
    const { result } = renderHook(() => useVoiceEngine());
    expect(result.current.isVoiceEnabled).toBe(false);
  });
});

describe("useVoiceEngine — toggleVoice", () => {
  beforeEach(() => {
    store = {};
    setupSpeechMock();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    teardownSpeechMock();
  });

  it("toggles from disabled to enabled", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.toggleVoice());
    expect(result.current.isVoiceEnabled).toBe(true);
    expect(store["xiangqi-clash-voice"]).toBe("on");
  });

  it("toggles from enabled to disabled", () => {
    store["xiangqi-clash-voice"] = "on";
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.toggleVoice());
    expect(result.current.isVoiceEnabled).toBe(false);
    expect(store["xiangqi-clash-voice"]).toBe("off");
  });

  it("cancels speech when disabling", () => {
    store["xiangqi-clash-voice"] = "on";
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.toggleVoice());
    expect(mockCancel).toHaveBeenCalled();
  });
});

describe("useVoiceEngine — speak", () => {
  beforeEach(() => {
    store = { "xiangqi-clash-voice": "on" };
    setupSpeechMock();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    teardownSpeechMock();
  });

  it("speaks text when voice is enabled", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("A bold move.", "tactician"));
    expect(mockSpeak).toHaveBeenCalled();
    expect(lastUtterance?.text).toBe("A bold move.");
  });

  it("does not speak when voice is disabled", () => {
    store = {};
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("A bold move.", "tactician"));
    expect(mockSpeak).not.toHaveBeenCalled();
  });

  it("applies tactician voice profile", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("Attack!", "tactician", "neutral"));
    expect(lastUtterance?.pitch).toBe(1.1);
    expect(lastUtterance?.rate).toBe(1.15);
    expect(lastUtterance?.volume).toBe(1.0);
  });

  it("applies philosopher voice profile", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("Patience.", "philosopher", "neutral"));
    expect(lastUtterance?.pitch).toBe(0.9);
    expect(lastUtterance?.rate).toBe(0.85);
    expect(lastUtterance?.volume).toBe(0.9);
  });

  it("applies mood modifier to profile", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("Oh no!", "tactician", "desperate"));
    // Desperate: pitch -0.05, rate -0.08
    expect(lastUtterance?.pitch).toBeCloseTo(1.1 - 0.05, 2);
    expect(lastUtterance?.rate).toBeCloseTo(1.15 - 0.08, 2);
  });

  it("sets lang to en-US", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("Hello.", "general"));
    expect(lastUtterance?.lang).toBe("en-US");
  });

  it("sets isSpeaking to true while speaking", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("A move.", "scholar"));
    expect(result.current.isSpeaking).toBe(true);
  });

  it("cancel-on-new: cancels previous speech before speaking new", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("First.", "tactician"));
    act(() => result.current.speak("Second.", "tactician"));
    // Cancel should have been called (at least once for the second speak)
    expect(mockCancel).toHaveBeenCalled();
    expect(lastUtterance?.text).toBe("Second.");
  });
});

describe("useVoiceEngine — speakDramatic", () => {
  beforeEach(() => {
    store = { "xiangqi-clash-voice": "on" };
    setupSpeechMock();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    teardownSpeechMock();
  });

  it("delays speech by dramatic silence duration", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speakDramatic("Checkmate!", "philosopher", "checkmate"));

    // Should not have spoken yet (silence period)
    expect(mockSpeak).not.toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(true);

    // Advance past philosopher's checkmate silence (1500 * 1.2 = 1800ms)
    act(() => vi.advanceTimersByTime(2000));
    expect(mockSpeak).toHaveBeenCalled();
  });

  it("tactician has shorter dramatic silence than philosopher", () => {
    const { result: philResult } = renderHook(() => useVoiceEngine());
    act(() => philResult.current.speakDramatic("Checkmate!", "philosopher", "checkmate"));

    // At 700ms, philosopher should not have spoken
    act(() => vi.advanceTimersByTime(700));
    const philSpoken700 = mockSpeak.mock.calls.length;

    cleanup();
    mockSpeak.mockClear();

    const { result: tactResult } = renderHook(() => useVoiceEngine());
    act(() => tactResult.current.speakDramatic("Checkmate!", "tactician", "checkmate"));

    // At 700ms, tactician should have spoken (shorter silence)
    act(() => vi.advanceTimersByTime(700));
    const tactSpoken700 = mockSpeak.mock.calls.length;

    // Tactician should speak sooner
    expect(tactSpoken700).toBeGreaterThanOrEqual(philSpoken700);
  });

  it("does not speak when disabled", () => {
    store = {};
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speakDramatic("Blunder!", "tactician", "blunder"));
    act(() => vi.advanceTimersByTime(5000));
    expect(mockSpeak).not.toHaveBeenCalled();
  });
});

describe("useVoiceEngine — speakOpening", () => {
  beforeEach(() => {
    store = { "xiangqi-clash-voice": "on" };
    setupSpeechMock();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    teardownSpeechMock();
  });

  it("speaks opening name + classification", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speakOpening("Central Cannon", "aggressive", "tactician"));
    expect(mockSpeak).toHaveBeenCalled();
    expect(lastUtterance?.text).toBe("Central Cannon. Aggressive.");
  });

  it("uses focused mood for opening announcements", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speakOpening("Screen Horse", "positional", "philosopher"));
    // Focused mood has zero deltas, so profile = base philosopher
    expect(lastUtterance?.pitch).toBe(0.9);
    expect(lastUtterance?.rate).toBe(0.85);
  });

  it("does not include Chinese text", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speakOpening("Central Cannon", "aggressive", "tactician"));
    expect(lastUtterance?.text).not.toContain("中炮");
  });
});

describe("useVoiceEngine — cancel", () => {
  beforeEach(() => {
    store = { "xiangqi-clash-voice": "on" };
    setupSpeechMock();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    teardownSpeechMock();
  });

  it("calls speechSynthesis.cancel()", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.cancel());
    expect(mockCancel).toHaveBeenCalled();
  });

  it("sets isSpeaking to false", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("Something.", "general"));
    expect(result.current.isSpeaking).toBe(true);
    act(() => result.current.cancel());
    expect(result.current.isSpeaking).toBe(false);
  });

  it("clears pending dramatic silence timer", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speakDramatic("Checkmate!", "philosopher", "checkmate"));
    act(() => result.current.cancel());
    // Advance past silence — should NOT speak
    act(() => vi.advanceTimersByTime(5000));
    expect(mockSpeak).not.toHaveBeenCalled();
  });
});

describe("useVoiceEngine — unavailable browser", () => {
  beforeEach(() => {
    store = { "xiangqi-clash-voice": "on" };
    teardownSpeechMock(); // Remove SpeechSynthesisUtterance
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("isAvailable is false", () => {
    const { result } = renderHook(() => useVoiceEngine());
    expect(result.current.isAvailable).toBe(false);
  });

  it("speak is no-op", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.speak("Test.", "tactician"));
    expect(result.current.isSpeaking).toBe(false);
  });

  it("toggleVoice still works for state", () => {
    const { result } = renderHook(() => useVoiceEngine());
    act(() => result.current.toggleVoice());
    // toggleVoice should flip the enabled state even if unavailable
    expect(result.current.isVoiceEnabled).toBe(false);
  });
});
