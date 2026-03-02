// @vitest-environment jsdom
/**
 * Tests for usePlayerProfile hook and utility functions.
 *
 * Covers: profile creation, name updates, localStorage persistence,
 * getFavoriteArchetype, getFavoriteRival computations.
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import {
  usePlayerProfile,
  getFavoriteArchetype,
  getFavoriteRival,
} from "../../hooks/usePlayerProfile";
import type { MatchEntry } from "../../hooks/useMatchHistory";
import type { ArchetypeId } from "../../archetypes";

const STORAGE_KEY = "xiangqi-clash-profile";

// Node v25 experimental localStorage may not have .clear()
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

function makeEntry(overrides: Partial<MatchEntry> = {}): MatchEntry {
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

describe("usePlayerProfile", () => {
  it("creates a default profile on first use", () => {
    const { result } = renderHook(() => usePlayerProfile([]));
    expect(result.current.profile.name).toBe("Commander");
    expect(result.current.profile.createdAt).toBeGreaterThan(0);
  });

  it("persists profile to localStorage after update", () => {
    const { result } = renderHook(() => usePlayerProfile([]));
    act(() => {
      result.current.updateName("TestName");
    });
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.name).toBe("TestName");
  });

  it("loads existing profile from localStorage", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ name: "General", createdAt: 12345 }),
    );
    const { result } = renderHook(() => usePlayerProfile([]));
    expect(result.current.profile.name).toBe("General");
    expect(result.current.profile.createdAt).toBe(12345);
  });

  it("updates name and persists", () => {
    const { result } = renderHook(() => usePlayerProfile([]));
    act(() => {
      result.current.updateName("Warrior");
    });
    expect(result.current.profile.name).toBe("Warrior");
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.name).toBe("Warrior");
  });

  it("truncates name to 20 characters", () => {
    const { result } = renderHook(() => usePlayerProfile([]));
    act(() => {
      result.current.updateName("A very long name that exceeds twenty characters");
    });
    expect(result.current.profile.name).toHaveLength(20);
  });

  it("handles corrupted localStorage gracefully", () => {
    localStorage.setItem(STORAGE_KEY, "not-json{{{");
    const { result } = renderHook(() => usePlayerProfile([]));
    expect(result.current.profile.name).toBe("Commander");
  });

  it("computes totalGames from match entries", () => {
    const entries: MatchEntry[] = [makeEntry(), makeEntry(), makeEntry()];
    const { result } = renderHook(() => usePlayerProfile(entries));
    expect(result.current.totalGames).toBe(3);
  });
});

describe("getFavoriteArchetype", () => {
  it("returns null for empty entries", () => {
    expect(getFavoriteArchetype([])).toBeNull();
  });

  it("returns null for watch-only entries", () => {
    const entries: MatchEntry[] = [
      makeEntry({ mode: "watch", humanSide: undefined }),
    ];
    expect(getFavoriteArchetype(entries)).toBeNull();
  });

  it("finds the most-played archetype by human", () => {
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "red", redArchetype: "philosopher" as ArchetypeId }),
      makeEntry({ humanSide: "red", redArchetype: "philosopher" as ArchetypeId }),
      makeEntry({ humanSide: "red", redArchetype: "tactician" as ArchetypeId }),
    ];
    expect(getFavoriteArchetype(entries)).toBe("philosopher");
  });

  it("handles human on black side", () => {
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "black", blackArchetype: "guardian" as ArchetypeId }),
      makeEntry({ humanSide: "black", blackArchetype: "guardian" as ArchetypeId }),
    ];
    expect(getFavoriteArchetype(entries)).toBe("guardian");
  });
});

describe("getFavoriteRival", () => {
  it("returns null for empty entries", () => {
    expect(getFavoriteRival([])).toBeNull();
  });

  it("finds the most-faced AI archetype", () => {
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId }),
      makeEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId }),
      makeEntry({ humanSide: "red", blackArchetype: "philosopher" as ArchetypeId }),
    ];
    const rival = getFavoriteRival(entries);
    expect(rival).toEqual({ archetype: "tactician", games: 2 });
  });

  it("handles human on black side (AI is red)", () => {
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "black", redArchetype: "trickster" as ArchetypeId }),
    ];
    const rival = getFavoriteRival(entries);
    expect(rival).toEqual({ archetype: "trickster", games: 1 });
  });
});
