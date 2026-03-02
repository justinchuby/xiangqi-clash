// @vitest-environment jsdom
/**
 * Tests for useMatchHistory hook and utility functions.
 *
 * Covers: ring buffer, recording, clearing, getWinStreak, getNemesis,
 * getBestGame, getLossStreakAgainst, localStorage persistence.
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import {
  useMatchHistory,
  getWinStreak,
  getNemesis,
  getBestGame,
  getLossStreakAgainst,
} from "../../hooks/useMatchHistory";
import type { MatchEntry } from "../../hooks/useMatchHistory";
import type { ArchetypeId } from "../../archetypes";

const STORAGE_KEY = "xiangqi-clash-match-history";

// Node v25 experimental localStorage may not have .clear()
// Install a reliable mock if needed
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

/** Helper to create a match entry for testing */
function makeEntry(overrides: Partial<MatchEntry> = {}): Omit<MatchEntry, "id" | "timestamp"> {
  return {
    mode: "play",
    redArchetype: "philosopher" as ArchetypeId,
    blackArchetype: "tactician" as ArchetypeId,
    humanSide: "red",
    winner: "red",
    moveCount: 30,
    ...overrides,
  };
}

/** Helper to create a full MatchEntry with id/timestamp for utility tests */
function makeFullEntry(overrides: Partial<MatchEntry> = {}): MatchEntry {
  return {
    id: `test-${Math.random()}`,
    timestamp: Date.now(),
    mode: "play",
    redArchetype: "philosopher" as ArchetypeId,
    blackArchetype: "tactician" as ArchetypeId,
    humanSide: "red",
    winner: "red",
    moveCount: 30,
    ...overrides,
  };
}

beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    store = {};
  }
});

afterEach(() => {
  cleanup();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    delete store[STORAGE_KEY];
  }
});

describe("useMatchHistory", () => {
  it("starts with empty history", () => {
    const { result } = renderHook(() => useMatchHistory());
    expect(result.current.entries).toEqual([]);
  });

  it("records a match and adds it to entries", () => {
    const { result } = renderHook(() => useMatchHistory());
    act(() => {
      result.current.recordMatch(makeEntry());
    });
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0].winner).toBe("red");
    expect(result.current.entries[0].id).toBeTruthy();
    expect(result.current.entries[0].timestamp).toBeGreaterThan(0);
  });

  it("prepends new entries (most recent first)", () => {
    const { result } = renderHook(() => useMatchHistory());
    act(() => {
      result.current.recordMatch(makeEntry({ moveCount: 10 }));
    });
    act(() => {
      result.current.recordMatch(makeEntry({ moveCount: 20 }));
    });
    expect(result.current.entries[0].moveCount).toBe(20);
    expect(result.current.entries[1].moveCount).toBe(10);
  });

  it("caps entries at 50 (ring buffer)", () => {
    const { result } = renderHook(() => useMatchHistory());
    for (let i = 0; i < 55; i++) {
      act(() => {
        result.current.recordMatch(makeEntry({ moveCount: i }));
      });
    }
    expect(result.current.entries).toHaveLength(50);
    // Most recent (i=54) should be first
    expect(result.current.entries[0].moveCount).toBe(54);
  });

  it("persists to localStorage", () => {
    const { result } = renderHook(() => useMatchHistory());
    act(() => {
      result.current.recordMatch(makeEntry());
    });
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored).toHaveLength(1);
  });

  it("loads from localStorage on mount", () => {
    // Seed localStorage
    const seed: MatchEntry[] = [
      makeFullEntry({ moveCount: 42 }),
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));

    const { result } = renderHook(() => useMatchHistory());
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0].moveCount).toBe(42);
  });

  it("handles corrupted localStorage gracefully", () => {
    localStorage.setItem(STORAGE_KEY, "not-valid-json{{{");
    const { result } = renderHook(() => useMatchHistory());
    expect(result.current.entries).toEqual([]);
  });

  it("clears history", () => {
    const { result } = renderHook(() => useMatchHistory());
    act(() => {
      result.current.recordMatch(makeEntry());
      result.current.recordMatch(makeEntry());
    });
    act(() => {
      result.current.clearHistory();
    });
    expect(result.current.entries).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("records both Watch and Play mode entries", () => {
    const { result } = renderHook(() => useMatchHistory());
    act(() => {
      result.current.recordMatch(makeEntry({ mode: "watch" }));
    });
    act(() => {
      result.current.recordMatch(makeEntry({ mode: "play" }));
    });
    expect(result.current.entries).toHaveLength(2);
    expect(result.current.entries[0].mode).toBe("play");
    expect(result.current.entries[1].mode).toBe("watch");
  });
});

describe("getWinStreak", () => {
  it("returns 0 for empty history", () => {
    expect(getWinStreak([])).toBe(0);
  });

  it("counts consecutive human wins", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ mode: "play", humanSide: "red", winner: "red" }),
      makeFullEntry({ mode: "play", humanSide: "red", winner: "red" }),
      makeFullEntry({ mode: "play", humanSide: "red", winner: "red" }),
      makeFullEntry({ mode: "play", humanSide: "red", winner: "black" }),
    ];
    expect(getWinStreak(entries)).toBe(3);
  });

  it("skips watch mode entries for streak", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ mode: "play", humanSide: "red", winner: "red" }),
      makeFullEntry({ mode: "watch", winner: "black" }),
      makeFullEntry({ mode: "play", humanSide: "red", winner: "red" }),
    ];
    // Watch entries are skipped, both play entries are wins = streak of 2
    expect(getWinStreak(entries)).toBe(2);
  });

  it("breaks streak on loss", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ mode: "play", humanSide: "red", winner: "black" }),
      makeFullEntry({ mode: "play", humanSide: "red", winner: "red" }),
    ];
    expect(getWinStreak(entries)).toBe(0);
  });
});

describe("getNemesis", () => {
  it("returns null for empty history", () => {
    expect(getNemesis([])).toBeNull();
  });

  it("returns null for all wins", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ humanSide: "red", winner: "red" }),
    ];
    expect(getNemesis(entries)).toBeNull();
  });

  it("finds the archetype with most losses against the player", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
      makeFullEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
      makeFullEntry({ humanSide: "red", blackArchetype: "philosopher" as ArchetypeId, winner: "black" }),
    ];
    const nem = getNemesis(entries);
    expect(nem).toEqual({ archetype: "tactician", losses: 2 });
  });

  it("ignores watch mode entries", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ mode: "watch", winner: "black" }),
    ];
    expect(getNemesis(entries)).toBeNull();
  });
});

describe("getBestGame", () => {
  it("returns null for empty history", () => {
    expect(getBestGame([])).toBeNull();
  });

  it("returns the game with highest move count (non-draw)", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ moveCount: 20, winner: "red" }),
      makeFullEntry({ moveCount: 50, winner: "black" }),
      makeFullEntry({ moveCount: 40, winner: "red" }),
    ];
    expect(getBestGame(entries)!.moveCount).toBe(50);
  });

  it("skips draws", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ moveCount: 100, winner: "draw" }),
      makeFullEntry({ moveCount: 30, winner: "red" }),
    ];
    expect(getBestGame(entries)!.moveCount).toBe(30);
  });
});

describe("getLossStreakAgainst", () => {
  it("returns 0 for empty history", () => {
    expect(getLossStreakAgainst([], "tactician" as ArchetypeId)).toBe(0);
  });

  it("counts consecutive losses against a specific archetype", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
      makeFullEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
      makeFullEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "red" }),
    ];
    expect(getLossStreakAgainst(entries, "tactician" as ArchetypeId)).toBe(2);
  });

  it("ignores losses against other archetypes in-between", () => {
    const entries: MatchEntry[] = [
      makeFullEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
      makeFullEntry({ humanSide: "red", blackArchetype: "philosopher" as ArchetypeId, winner: "black" }),
    ];
    // tactician loss first, then philosopher (skipped) — streak of 1 for tactician
    expect(getLossStreakAgainst(entries, "tactician" as ArchetypeId)).toBe(1);
  });
});
