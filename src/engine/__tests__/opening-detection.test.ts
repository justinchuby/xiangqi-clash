/**
 * Tests for the trie-based opening detection engine.
 *
 * Phase 16.
 */

import { describe, it, expect } from "vitest";
import {
  detectOpening,
  getAffinityLabel,
  isInBook,
  getBookMoves,
  buildTrie,
} from "../opening-detection";
import { OPENINGS } from "../../data/opening-book";

// === Trie Construction ===

describe("buildTrie", () => {
  it("builds a trie from opening entries", () => {
    const root = buildTrie(OPENINGS);
    // Root should have children for first moves
    expect(root.children.size).toBeGreaterThan(0);
  });

  it("root has no openings (no zero-move opening)", () => {
    const root = buildTrie(OPENINGS);
    expect(root.openings).toHaveLength(0);
  });
});

// === detectOpening ===

describe("detectOpening", () => {
  it("detects Central Cannon from h2e2", () => {
    const result = detectOpening(["h2e2"]);
    expect(result).not.toBeNull();
    expect(result?.opening.id).toBe("central-cannon");
    expect(result?.matchDepth).toBe(1);
    expect(result?.isComplete).toBe(true);
  });

  it("detects Pawn Opening from g3g4", () => {
    const result = detectOpening(["g3g4"]);
    expect(result?.opening.id).toBe("pawn-opening");
  });

  it("detects Elephant Opening from c0e2", () => {
    const result = detectOpening(["c0e2"]);
    expect(result?.opening.id).toBe("elephant-opening");
  });

  it("detects deeper sub-variation over parent", () => {
    // Central Cannon with Left Horse is a sub-variation of Central Cannon
    const result = detectOpening(["h2e2", "h9g7", "b0c2"]);
    expect(result?.opening.id).toBe("central-cannon-left-horse");
    expect(result?.matchDepth).toBe(3);
    expect(result?.isComplete).toBe(true);
  });

  it("returns deepest match when move sequence extends beyond book", () => {
    // Moves go beyond the book — should still return the last matched opening
    const result = detectOpening(["h2e2", "h9g7", "b0c2", "a9a8", "a0a1"]);
    expect(result?.opening.id).toBe("central-cannon-left-horse");
    expect(result?.matchDepth).toBe(3);
  });

  it("returns null for empty move history", () => {
    expect(detectOpening([])).toBeNull();
  });

  it("returns null for moves not in book", () => {
    const result = detectOpening(["a0a1"]);
    // a0a1 (left chariot advance) isn't a known opening first move
    // (slow-chariot is a0b0)
    expect(result).toBeNull();
  });

  it("handles case-insensitive moves", () => {
    const result = detectOpening(["H2E2"]);
    expect(result).not.toBeNull();
    expect(result?.opening.id).toBe("central-cannon");
  });

  it("includes archetype affinity when provided", () => {
    const result = detectOpening(["h2e2"], "tactician");
    expect(result?.affinity).toBeGreaterThanOrEqual(0.8);
  });

  it("returns 0 affinity when no archetype provided", () => {
    const result = detectOpening(["h2e2"]);
    expect(result?.affinity).toBe(0);
  });

  it("detects Screen Horse Defense", () => {
    const result = detectOpening(["h2e2", "h9g7", "b0c2", "b9c7"]);
    expect(result?.opening.id).toBe("screen-horse");
  });

  it("detects Same Direction Cannon (merged counter-cannon)", () => {
    const result = detectOpening(["h2e2", "b9e7"]);
    expect(result).not.toBeNull();
    expect(result?.opening.id).toBe("same-direction-cannon");
  });

  it("detects unorthodox openings (Trickster favorites)", () => {
    const result = detectOpening(["h2d2"]);
    expect(result?.opening.id).toBe("side-cannon-left");
    expect(result?.opening.affinities.trickster).toBeGreaterThanOrEqual(0.8);
  });

  it("detects Single Horse Opening", () => {
    const result = detectOpening(["b0c2"]);
    expect(result?.opening.id).toBe("single-horse");
  });

  it("detects Left Elephant Opening", () => {
    const result = detectOpening(["g0e2"]);
    expect(result?.opening.id).toBe("elephant-opening-left");
  });

  it("detects Advisor Opening", () => {
    const result = detectOpening(["d0e1"]);
    expect(result?.opening.id).toBe("advisor-opening");
  });
});

// === getAffinityLabel ===

describe("getAffinityLabel", () => {
  it("returns 'Favored' for high affinity (≥0.7)", () => {
    expect(getAffinityLabel(0.9)).toBe("Favored");
    expect(getAffinityLabel(0.7)).toBe("Favored");
  });

  it("returns 'Unfamiliar' for low affinity (<0.4)", () => {
    expect(getAffinityLabel(0.2)).toBe("Unfamiliar");
    expect(getAffinityLabel(0.1)).toBe("Unfamiliar");
  });

  it("returns null for medium affinity (0.4-0.69)", () => {
    expect(getAffinityLabel(0.5)).toBeNull();
    expect(getAffinityLabel(0.6)).toBeNull();
  });

  it("returns null for zero affinity", () => {
    expect(getAffinityLabel(0)).toBeNull();
  });
});

// === isInBook ===

describe("isInBook", () => {
  it("returns true for known opening sequence", () => {
    expect(isInBook(["h2e2"])).toBe(true);
    expect(isInBook(["h2e2", "h9g7"])).toBe(true);
  });

  it("returns false for unknown sequence", () => {
    expect(isInBook(["a3a4", "a9a8", "z0z1"])).toBe(false);
  });

  it("returns true for empty sequence (always in book at root)", () => {
    expect(isInBook([])).toBe(true);
  });
});

// === getBookMoves ===

describe("getBookMoves", () => {
  it("returns possible first moves from root", () => {
    const moves = getBookMoves([]);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves).toContain("h2e2"); // Central Cannon
    expect(moves).toContain("g3g4"); // Pawn Opening
  });

  it("returns possible continuations from a position", () => {
    const moves = getBookMoves(["h2e2"]);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves).toContain("h9g7"); // Common response
  });

  it("returns empty for position outside book", () => {
    const moves = getBookMoves(["a3a4", "a9a8", "z0z1"]);
    expect(moves).toHaveLength(0);
  });
});

// === Trie Collision Prevention (CR-H1) ===

describe("trie collision prevention (CR-H1)", () => {
  it("no two openings share identical move sequences", () => {
    const seenSequences = new Map<string, string>();
    for (const entry of OPENINGS) {
      const key = entry.moves.join(",");
      const existing = seenSequences.get(key);
      expect(
        existing,
        `Collision: "${entry.id}" and "${existing}" share moves [${key}]`,
      ).toBeUndefined();
      seenSequences.set(key, entry.id);
    }
  });
});
