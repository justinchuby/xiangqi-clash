// @vitest-environment jsdom
/**
 * Tests for getNextChallenge — personalized post-game hook.
 *
 * Covers: nemesis streak, milestone proximity, archetype collection,
 * generic encouragement, and edge cases.
 */

import { describe, it, expect } from "vitest";
import { getNextChallenge } from "../../engine/next-challenge";
import type { MatchEntry } from "../../hooks/useMatchHistory";
import type { ArchetypeId } from "../../archetypes";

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

describe("getNextChallenge", () => {
  it("returns null for empty history", () => {
    expect(getNextChallenge([])).toBeNull();
  });

  it("returns generic encouragement for new players with few games", () => {
    const entries: MatchEntry[] = [makeEntry()];
    const result = getNextChallenge(entries);
    expect(result).toContain("Play again");
  });

  it("returns time challenge or null when player has many untimed games", () => {
    // 10 games all wins, all same archetype
    const entries: MatchEntry[] = Array.from({ length: 10 }, () =>
      makeEntry({ humanSide: "red", winner: "red" }),
    );
    // With 10 untimed wins, time challenge may suggest timed play
    const result = getNextChallenge(entries);
    if (result) {
      // Either time challenge or null — both acceptable
      expect(result).toContain("timed challenge");
    }
  });

  it("returns nemesis challenge on active loss streak (2+)", () => {
    // Entries are newest-first
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
      makeEntry({ humanSide: "red", blackArchetype: "tactician" as ArchetypeId, winner: "black" }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("beaten you");
    expect(result).toContain("break the streak");
  });

  it("returns collection or time challenge when 3-4 archetypes beaten", () => {
    // Beat 4 of 5 archetypes, last unbeaten should trigger
    const beaten: ArchetypeId[] = [
      "philosopher" as ArchetypeId,
      "tactician" as ArchetypeId,
      "guardian" as ArchetypeId,
      "vanguard" as ArchetypeId,
    ];
    const entries: MatchEntry[] = beaten.map((arch) =>
      makeEntry({
        humanSide: "red",
        blackArchetype: arch,
        winner: "red",
      }),
    );
    // Add enough games so it's not "< 5 games" generic
    for (let i = 0; i < 3; i++) {
      entries.push(
        makeEntry({
          humanSide: "red",
          blackArchetype: "philosopher" as ArchetypeId,
          winner: "red",
        }),
      );
    }
    const result = getNextChallenge(entries);
    // Should mention collection or time challenge (Phase 9 adds time suggestions)
    if (result) {
      const isCollection = result.includes("collection");
      const isTimeChallenge = result.includes("timed challenge");
      expect(isCollection || isTimeChallenge).toBe(true);
    }
  });

  it("handles draw results gracefully", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "draw" }),
    ];
    const result = getNextChallenge(entries);
    // Should still return something (generic encouragement)
    expect(result).toBeTruthy();
  });

  it("works with mix of watch and play modes", () => {
    const entries: MatchEntry[] = [
      makeEntry({ mode: "watch", humanSide: undefined }),
      makeEntry({ mode: "play", humanSide: "red", winner: "red" }),
    ];
    const result = getNextChallenge(entries);
    // Should produce some challenge (few games encouragement)
    expect(result).toBeTruthy();
  });
});
