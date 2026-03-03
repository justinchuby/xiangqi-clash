/**
 * Tests for the opening book database — entry structure, affinities, lookups.
 *
 * Phase 16.
 */

import { describe, it, expect } from "vitest";
import {
  OPENINGS,
  OPENING_COUNT,
  getOpeningById,
  getOpeningsByClassification,
  getPreferredOpenings,
  getOpeningNamesForPrompt,
} from "../../data/opening-book";
import type { ArchetypeId } from "../../archetypes";

// === Database Structure ===

describe("opening book database", () => {
  it("has ~40 entries", () => {
    expect(OPENING_COUNT).toBeGreaterThanOrEqual(35);
    expect(OPENING_COUNT).toBeLessThanOrEqual(50);
  });

  it("all entries have required fields", () => {
    for (const entry of OPENINGS) {
      expect(entry.id).toBeTruthy();
      expect(entry.name).toBeTruthy();
      expect(entry.nameCN).toBeTruthy();
      expect(entry.classification).toBeTruthy();
      expect(entry.moves.length).toBeGreaterThan(0);
      expect(entry.description).toBeTruthy();
      expect(entry.culturalNote).toBeTruthy();
    }
  });

  it("all entries have affinities for all 5 archetypes", () => {
    const archetypes: ArchetypeId[] = [
      "philosopher", "tactician", "scholar", "trickster", "general",
    ];
    for (const entry of OPENINGS) {
      for (const arch of archetypes) {
        expect(entry.affinities[arch]).toBeGreaterThanOrEqual(0);
        expect(entry.affinities[arch]).toBeLessThanOrEqual(1);
      }
    }
  });

  it("has unique IDs", () => {
    const ids = new Set(OPENINGS.map((o) => o.id));
    expect(ids.size).toBe(OPENINGS.length);
  });

  it("has unique move sequences (no trie collisions)", () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const entry of OPENINGS) {
      const key = JSON.stringify(entry.moves);
      if (seen.has(key)) {
        duplicates.push(`${seen.get(key)} vs ${entry.id}: ${key}`);
      }
      seen.set(key, entry.id);
    }
    expect(duplicates).toEqual([]);
  });

  it("has valid classifications", () => {
    const valid = new Set(["aggressive", "positional", "defensive", "flexible", "unorthodox"]);
    for (const entry of OPENINGS) {
      expect(valid.has(entry.classification)).toBe(true);
    }
  });

  it("moves are lowercase UCCI format", () => {
    for (const entry of OPENINGS) {
      for (const move of entry.moves) {
        expect(move).toMatch(/^[a-i][0-9][a-i][0-9]$/);
      }
    }
  });

  it("parentId references exist", () => {
    const ids = new Set(OPENINGS.map((o) => o.id));
    for (const entry of OPENINGS) {
      if (entry.parentId) {
        expect(ids.has(entry.parentId)).toBe(true);
      }
    }
  });
});

// === Chinese Names (SC #43) ===

describe("Chinese names", () => {
  it("all entries have non-empty Chinese names", () => {
    for (const entry of OPENINGS) {
      expect(entry.nameCN.length).toBeGreaterThan(0);
      // Should contain Chinese characters
      expect(entry.nameCN).toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it("key openings have correct Chinese names", () => {
    expect(getOpeningById("central-cannon")?.nameCN).toBe("中炮");
    expect(getOpeningById("pawn-opening")?.nameCN).toBe("仙人指路");
    expect(getOpeningById("elephant-opening")?.nameCN).toBe("飞象局");
    expect(getOpeningById("screen-horse")?.nameCN).toBe("屏风马");
    expect(getOpeningById("side-cannon-right")?.nameCN).toBe("过宫炮");
    expect(getOpeningById("side-cannon-left")?.nameCN).toBe("金钩炮");
  });
});

// === Coverage (SC #42) ===

describe("opening coverage", () => {
  it("covers ≥6 Red first moves", () => {
    const redFirstMoves = new Set(OPENINGS.map((o) => o.moves[0]));
    expect(redFirstMoves.size).toBeGreaterThanOrEqual(6);
  });

  it("includes common Red first moves", () => {
    const firstMoves = OPENINGS.map((o) => o.moves[0]);
    // Central Cannon (h2e2)
    expect(firstMoves).toContain("h2e2");
    // Pawn Opening (g3g4)
    expect(firstMoves).toContain("g3g4");
    // Elephant Opening (c0e2)
    expect(firstMoves).toContain("c0e2");
    // Side Cannon variants
    expect(firstMoves).toContain("h2f2");
    expect(firstMoves).toContain("h2d2");
    // Horse Opening
    expect(firstMoves).toContain("b0c2");
  });

  it("includes ≥4 Black defenses (2-move sequences)", () => {
    const blackResponses = OPENINGS
      .filter((o) => o.moves.length >= 2)
      .map((o) => o.moves[1]);
    const uniqueResponses = new Set(blackResponses);
    expect(uniqueResponses.size).toBeGreaterThanOrEqual(4);
  });

  it("has at least one entry per classification", () => {
    const classifications = new Set(OPENINGS.map((o) => o.classification));
    expect(classifications.has("aggressive")).toBe(true);
    expect(classifications.has("positional")).toBe(true);
    expect(classifications.has("defensive")).toBe(true);
    expect(classifications.has("flexible")).toBe(true);
    expect(classifications.has("unorthodox")).toBe(true);
  });
});

// === Archetype Affinities ===

describe("archetype affinities", () => {
  it("tactician has high affinity for aggressive openings", () => {
    const cc = getOpeningById("central-cannon");
    expect(cc?.affinities.tactician).toBeGreaterThanOrEqual(0.8);
  });

  it("philosopher has high affinity for positional openings", () => {
    const sh = getOpeningById("screen-horse");
    const eo = getOpeningById("elephant-opening");
    expect(sh?.affinities.philosopher).toBeGreaterThanOrEqual(0.8);
    expect(eo?.affinities.philosopher).toBeGreaterThanOrEqual(0.8);
  });

  it("scholar has high affinity for defensive openings", () => {
    const ib = getOpeningById("iron-bolt");
    const le = getOpeningById("left-elephant-defense");
    expect(ib?.affinities.scholar).toBeGreaterThanOrEqual(0.8);
    expect(le?.affinities.scholar).toBeGreaterThanOrEqual(0.7);
  });

  it("trickster has high affinity for unorthodox openings", () => {
    const sc = getOpeningById("side-cannon-left");
    const rc = getOpeningById("reverse-cannon");
    const tb = getOpeningById("turtle-back-cannon");
    expect(sc?.affinities.trickster).toBeGreaterThanOrEqual(0.8);
    expect(rc?.affinities.trickster).toBeGreaterThanOrEqual(0.8);
    expect(tb?.affinities.trickster).toBeGreaterThanOrEqual(0.8);
  });

  it("general has high affinity for flexible openings", () => {
    const po = getOpeningById("pawn-opening");
    const sh = getOpeningById("single-horse");
    expect(po?.affinities.general).toBeGreaterThanOrEqual(0.7);
    expect(sh?.affinities.general).toBeGreaterThanOrEqual(0.7);
  });

  it("each archetype has ≥3 preferred openings (affinity ≥ 0.7)", () => {
    const archetypes: ArchetypeId[] = [
      "philosopher", "tactician", "scholar", "trickster", "general",
    ];
    for (const arch of archetypes) {
      const prefs = getPreferredOpenings(arch, 0.7);
      expect(prefs.length).toBeGreaterThanOrEqual(3);
    }
  });
});

// === Lookup Functions ===

describe("getOpeningById", () => {
  it("finds existing opening", () => {
    expect(getOpeningById("central-cannon")?.name).toBe("Central Cannon");
  });

  it("returns undefined for non-existent", () => {
    expect(getOpeningById("fake-opening")).toBeUndefined();
  });
});

describe("getOpeningsByClassification", () => {
  it("returns openings of requested type", () => {
    const aggressive = getOpeningsByClassification("aggressive");
    expect(aggressive.length).toBeGreaterThan(0);
    expect(aggressive.every((o) => o.classification === "aggressive")).toBe(true);
  });
});

describe("getPreferredOpenings", () => {
  it("returns openings sorted by affinity descending", () => {
    const prefs = getPreferredOpenings("tactician");
    for (let i = 1; i < prefs.length; i++) {
      expect(prefs[i].affinities.tactician)
        .toBeLessThanOrEqual(prefs[i - 1].affinities.tactician);
    }
  });

  it("respects threshold parameter", () => {
    const high = getPreferredOpenings("philosopher", 0.8);
    const low = getPreferredOpenings("philosopher", 0.5);
    expect(high.length).toBeLessThanOrEqual(low.length);
  });
});

describe("getOpeningNamesForPrompt", () => {
  it("returns formatted name strings", () => {
    const names = getOpeningNamesForPrompt("tactician", 3);
    expect(names).toHaveLength(3);
    for (const name of names) {
      expect(name).toContain("(");
      expect(name).toContain(")");
    }
  });

  it("defaults to 3 entries", () => {
    const names = getOpeningNamesForPrompt("philosopher");
    expect(names.length).toBeLessThanOrEqual(3);
  });
});
