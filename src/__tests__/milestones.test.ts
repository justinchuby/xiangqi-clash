/**
 * Tests for archetype-specific milestones.
 *
 * Verifies: milestone definitions, checkMilestones logic,
 * localStorage persistence, getMilestoneStatuses.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeEach, beforeAll } from "vitest";
import {
  ARCHETYPE_MILESTONES,
  checkMilestones,
  getMilestoneStatuses,
  loadUnlockedMilestones,
  saveUnlockedMilestones,
  type MatchDataForMilestones,
} from "../milestones";
import type { ArchetypeId } from "../archetypes";

// Ensure localStorage works correctly in test environment.
// Node v25 has experimental localStorage that may be non-functional.
beforeAll(() => {
  const store: Record<string, string> = {};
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
  } catch {
    Object.defineProperty(globalThis, "localStorage", { value: mock, writable: true });
  }
});

const STORAGE_KEY = "xiangqi-clash-milestones";

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
});

describe("ARCHETYPE_MILESTONES", () => {
  it("has exactly 5 milestones", () => {
    expect(ARCHETYPE_MILESTONES).toHaveLength(5);
  });

  it("each milestone has required fields", () => {
    for (const m of ARCHETYPE_MILESTONES) {
      expect(m.id).toBeDefined();
      expect(m.name).toBeDefined();
      expect(m.description).toBeDefined();
      expect(m.archetypeId).toBeDefined();
      expect(m.seal).toBeDefined();
    }
  });

  it("has unique IDs", () => {
    const ids = ARCHETYPE_MILESTONES.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers all 5 archetypes", () => {
    const archetypes = new Set(ARCHETYPE_MILESTONES.map((m) => m.archetypeId));
    expect(archetypes.size).toBe(5);
  });
});

describe("checkMilestones", () => {
  const emptyUnlocked = new Set<string>();
  const emptyArchWins = new Set<ArchetypeId>();

  it("returns empty for non-human game", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      moveCount: 50,
    };
    expect(checkMilestones(match, emptyUnlocked, emptyArchWins)).toEqual([]);
  });

  it("returns empty for human loss", () => {
    const match: MatchDataForMilestones = {
      winner: "black",
      humanSide: "red",
      humanArchetypeId: "philosopher",
      moveCount: 50,
    };
    expect(checkMilestones(match, emptyUnlocked, emptyArchWins)).toEqual([]);
  });

  it("unlocks The Long Game for philosopher 40+ move win", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "philosopher",
      moveCount: 42,
    };
    const result = checkMilestones(match, emptyUnlocked, emptyArchWins);
    expect(result).toContain("long-game");
  });

  it("does not unlock Long Game for philosopher <40 move win", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "philosopher",
      moveCount: 39,
    };
    expect(checkMilestones(match, emptyUnlocked, emptyArchWins)).toEqual([]);
  });

  it("does not unlock Long Game for non-philosopher", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "tactician",
      moveCount: 50,
    };
    const result = checkMilestones(match, emptyUnlocked, emptyArchWins);
    expect(result).not.toContain("long-game");
  });

  it("unlocks Blitz Commander for tactician <15 move win", () => {
    const match: MatchDataForMilestones = {
      winner: "black",
      humanSide: "black",
      humanArchetypeId: "tactician",
      moveCount: 12,
    };
    const result = checkMilestones(match, emptyUnlocked, emptyArchWins);
    expect(result).toContain("blitz-commander");
  });

  it("does not unlock Blitz Commander at exactly 15 moves", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "tactician",
      moveCount: 15,
    };
    expect(checkMilestones(match, emptyUnlocked, emptyArchWins)).toEqual([]);
  });

  it("unlocks Minimal Losses for scholar with ≤2 pieces lost", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "scholar",
      moveCount: 30,
      humanPiecesLost: 2,
    };
    const result = checkMilestones(match, emptyUnlocked, emptyArchWins);
    expect(result).toContain("minimal-losses");
  });

  it("does not unlock Minimal Losses with 3 pieces lost", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "scholar",
      moveCount: 30,
      humanPiecesLost: 3,
    };
    expect(checkMilestones(match, emptyUnlocked, emptyArchWins)).toEqual([]);
  });

  it("unlocks Controlled Chaos for trickster with 2+ blunders", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "trickster",
      moveCount: 25,
      humanBlunders: 3,
    };
    const result = checkMilestones(match, emptyUnlocked, emptyArchWins);
    expect(result).toContain("controlled-chaos");
  });

  it("does not unlock Controlled Chaos with 1 blunder", () => {
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "trickster",
      moveCount: 25,
      humanBlunders: 1,
    };
    expect(checkMilestones(match, emptyUnlocked, emptyArchWins)).toEqual([]);
  });

  it("unlocks Master of All when all 5 archetypes have wins", () => {
    const allWins = new Set<ArchetypeId>([
      "philosopher", "tactician", "scholar", "trickster", "general",
    ]);
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "general",
      moveCount: 20,
    };
    const result = checkMilestones(match, emptyUnlocked, allWins);
    expect(result).toContain("master-of-all");
  });

  it("does not unlock Master of All with only 4 archetypes", () => {
    const fourWins = new Set<ArchetypeId>([
      "philosopher", "tactician", "scholar", "trickster",
    ]);
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "trickster",
      moveCount: 20,
    };
    expect(checkMilestones(match, emptyUnlocked, fourWins)).toEqual([]);
  });

  it("does not re-unlock already unlocked milestones", () => {
    const alreadyUnlocked = new Set(["long-game"]);
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "philosopher",
      moveCount: 50,
    };
    const result = checkMilestones(match, alreadyUnlocked, emptyArchWins);
    expect(result).not.toContain("long-game");
  });

  it("can unlock multiple milestones in one game", () => {
    const allWins = new Set<ArchetypeId>([
      "philosopher", "tactician", "scholar", "trickster", "general",
    ]);
    const match: MatchDataForMilestones = {
      winner: "red",
      humanSide: "red",
      humanArchetypeId: "philosopher",
      moveCount: 45,
    };
    const result = checkMilestones(match, emptyUnlocked, allWins);
    expect(result).toContain("long-game");
    expect(result).toContain("master-of-all");
  });
});

describe("getMilestoneStatuses", () => {
  it("returns all 5 milestones as unlocked=false with empty set", () => {
    const statuses = getMilestoneStatuses(new Set());
    expect(statuses).toHaveLength(5);
    expect(statuses.every((s) => !s.unlocked)).toBe(true);
  });

  it("marks specific milestones as unlocked", () => {
    const unlocked = new Set(["long-game", "blitz-commander"]);
    const statuses = getMilestoneStatuses(unlocked);
    const longGame = statuses.find((s) => s.definition.id === "long-game");
    const blitz = statuses.find((s) => s.definition.id === "blitz-commander");
    const minimal = statuses.find((s) => s.definition.id === "minimal-losses");
    expect(longGame?.unlocked).toBe(true);
    expect(blitz?.unlocked).toBe(true);
    expect(minimal?.unlocked).toBe(false);
  });
});

describe("localStorage persistence", () => {
  it("loadUnlockedMilestones returns empty set when no data", () => {
    const result = loadUnlockedMilestones();
    expect(result.size).toBe(0);
  });

  it("saveUnlockedMilestones persists and loads correctly", () => {
    const ids = new Set(["long-game", "controlled-chaos"]);
    saveUnlockedMilestones(ids);
    const loaded = loadUnlockedMilestones();
    expect(loaded.size).toBe(2);
    expect(loaded.has("long-game")).toBe(true);
    expect(loaded.has("controlled-chaos")).toBe(true);
  });

  it("handles corrupted localStorage gracefully", () => {
    localStorage.setItem("xiangqi-clash-milestones", "not valid json {[}");
    const result = loadUnlockedMilestones();
    expect(result.size).toBe(0);
  });
});
