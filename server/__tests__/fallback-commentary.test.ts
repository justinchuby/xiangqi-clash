/**
 * Tests for fallback commentary templates.
 *
 * Verifies template selection, coverage, and randomization.
 */

import { describe, it, expect } from "vitest";
import {
  getFallbackCommentary,
  getFallbackMoveCommentary,
  classifyMoveType,
  TOTAL_TEMPLATE_COUNT,
} from "../fallback-commentary";
import type { FallbackContext } from "../types";

describe("getFallbackCommentary", () => {
  it("returns a string for capture context", () => {
    const context: FallbackContext = { moveType: "capture", player: "red" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns a string for check context", () => {
    const context: FallbackContext = { moveType: "check", player: "black" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns a string for cannon capture context", () => {
    const context: FallbackContext = { moveType: "cannon_capture", player: "red" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns a string for advance context", () => {
    const context: FallbackContext = { moveType: "advance", player: "red" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
  });

  it("returns a string for retreat context", () => {
    const context: FallbackContext = { moveType: "retreat", player: "black" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
  });

  it("returns a string for quiet context", () => {
    const context: FallbackContext = { moveType: "quiet", player: "red" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
  });

  it("falls back to quiet templates for unknown move type", () => {
    const context = { moveType: "unknown" as FallbackContext["moveType"], player: "red" as const };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("provides variety (not always the same result)", () => {
    const context: FallbackContext = { moveType: "capture", player: "red" };
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackCommentary(context));
    }
    expect(results.size).toBeGreaterThan(1);
  });

  it("sometimes incorporates motto into commentary", () => {
    const context: FallbackContext = {
      moveType: "capture",
      player: "red",
      motto: "Strike like thunder",
    };
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary(context));
    }
    const mottoReferenced = results.some((r) => r.includes("Strike like thunder"));
    expect(mottoReferenced).toBe(true);
  });

  it("works without motto (no crash, returns template)", () => {
    const context: FallbackContext = { moveType: "quiet", player: "black" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("sometimes uses archetype-voiced alternatives", () => {
    const context: FallbackContext = {
      moveType: "capture",
      player: "red",
      archetypeId: "tactician",
    };
    const results: string[] = [];
    for (let i = 0; i < 200; i++) {
      results.push(getFallbackCommentary(context));
    }
    // Tactician capture voices include "Strike!" and "No mercy"
    const hasArchetypeVoice = results.some(
      (r) => r.includes("Strike!") || r.includes("assault") || r.includes("defender"),
    );
    expect(hasArchetypeVoice).toBe(true);
  });

  it("philosopher uses measured voice in fallback", () => {
    const context: FallbackContext = {
      moveType: "quiet",
      player: "black",
      archetypeId: "philosopher",
    };
    const results: string[] = [];
    for (let i = 0; i < 200; i++) {
      results.push(getFallbackCommentary(context));
    }
    const hasPhilosopherVoice = results.some(
      (r) => r.includes("Sun Tzu") || r.includes("Patience reveals") || r.includes("stillness"),
    );
    expect(hasPhilosopherVoice).toBe(true);
  });

  it("trickster uses playful voice in fallback", () => {
    const context: FallbackContext = {
      moveType: "check",
      player: "red",
      archetypeId: "trickster",
    };
    const results: string[] = [];
    for (let i = 0; i < 200; i++) {
      results.push(getFallbackCommentary(context));
    }
    const hasTricksterVoice = results.some(
      (r) => r.includes("fun") || r.includes("dances") || r.includes("Watch closely"),
    );
    expect(hasTricksterVoice).toBe(true);
  });

  it("works without archetypeId (no crash)", () => {
    const context: FallbackContext = { moveType: "capture", player: "red" };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });
});

describe("getFallbackMoveCommentary", () => {
  it("returns a non-empty string", () => {
    const result = getFallbackMoveCommentary();
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("provides variety", () => {
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackMoveCommentary());
    }
    expect(results.size).toBeGreaterThan(1);
  });
});

describe("classifyMoveType", () => {
  it("returns cannon_capture for cannon + capture", () => {
    expect(classifyMoveType(true, false, true)).toBe("cannon_capture");
  });

  it("returns check for check moves", () => {
    expect(classifyMoveType(false, true, false)).toBe("check");
  });

  it("returns capture for non-cannon captures", () => {
    expect(classifyMoveType(true, false, false)).toBe("capture");
  });

  it("returns quiet for non-capture, non-check moves", () => {
    expect(classifyMoveType(false, false, false)).toBe("quiet");
  });

  it("prioritizes cannon_capture over check", () => {
    expect(classifyMoveType(true, true, true)).toBe("cannon_capture");
  });

  it("prioritizes check over regular capture", () => {
    expect(classifyMoveType(true, true, false)).toBe("check");
  });
});

describe("TOTAL_TEMPLATE_COUNT", () => {
  it("has at least 30 templates total", () => {
    expect(TOTAL_TEMPLATE_COUNT).toBeGreaterThanOrEqual(30);
  });
});

// === Phase 5: Quality-aware fallback commentary ===

describe("getFallbackCommentary — quality-aware", () => {
  it("returns quality-specific line for brilliant move (no archetype)", () => {
    const results: string[] = [];
    for (let i = 0; i < 50; i++) {
      results.push(getFallbackCommentary({
        moveType: "capture",
        player: "red",
        moveQuality: "brilliant",
      }));
    }
    // Should use generic quality templates, not capture templates
    const hasBrilliant = results.some(
      (r) => r.includes("sacrifice") || r.includes("Brilliance") || r.includes("extraordinary"),
    );
    expect(hasBrilliant).toBe(true);
  });

  it("returns archetype-voiced quality line for philosopher + blunder", () => {
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary({
        moveType: "quiet",
        player: "black",
        archetypeId: "philosopher",
        moveQuality: "blunder",
      }));
    }
    const hasPhilosopherBlunder = results.some(
      (r) => r.includes("crane") || r.includes("Disharmony"),
    );
    expect(hasPhilosopherBlunder).toBe(true);
  });

  it("returns tactician-voiced line for brilliant move", () => {
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary({
        moveType: "capture",
        player: "red",
        archetypeId: "tactician",
        moveQuality: "brilliant",
      }));
    }
    const hasTacticianBrilliant = results.some(
      (r) => r.includes("STRIKE") || r.includes("battlefield command") || r.includes("FORWARD"),
    );
    expect(hasTacticianBrilliant).toBe(true);
  });

  it("returns trickster-voiced line for mistake", () => {
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary({
        moveType: "quiet",
        player: "black",
        archetypeId: "trickster",
        moveQuality: "mistake",
      }));
    }
    const hasTricksterMistake = results.some(
      (r) => r.includes("Oops") || r.includes("not the trick"),
    );
    expect(hasTricksterMistake).toBe(true);
  });

  it("returns scholar-voiced line for great move", () => {
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary({
        moveType: "advance",
        player: "red",
        archetypeId: "scholar",
        moveQuality: "great",
      }));
    }
    const hasScholarGreat = results.some(
      (r) => r.includes("mathematics") || r.includes("optimal"),
    );
    expect(hasScholarGreat).toBe(true);
  });

  it("returns general-voiced line for blunder", () => {
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary({
        moveType: "capture",
        player: "black",
        archetypeId: "general",
        moveQuality: "blunder",
      }));
    }
    const hasGeneralBlunder = results.some(
      (r) => r.includes("Unacceptable") || r.includes("collapsed"),
    );
    expect(hasGeneralBlunder).toBe(true);
  });

  it("ignores neutral quality (falls through to move-type template)", () => {
    const context: FallbackContext = {
      moveType: "capture",
      player: "red",
      archetypeId: "philosopher",
      moveQuality: "neutral",
    };
    const results: string[] = [];
    for (let i = 0; i < 100; i++) {
      results.push(getFallbackCommentary(context));
    }
    // Quality-specific blunder/brilliant lines should NOT appear for neutral
    // (using lines unique to quality voice, not shared with capture voice)
    const hasBlunderLine = results.some(
      (r) => r.includes("crane steps into the snare") || r.includes("Disharmony"),
    );
    const hasBrilliantLine = results.some(
      (r) => r.includes("thunderbolt") || r.includes("profound harmony"),
    );
    expect(hasBlunderLine).toBe(false);
    expect(hasBrilliantLine).toBe(false);
  });

  it("ignores inaccuracy quality (only notable levels trigger)", () => {
    const context: FallbackContext = {
      moveType: "quiet",
      player: "black",
      moveQuality: "inaccuracy",
    };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
    // Should be a regular quiet template, not a quality template
  });

  it("can combine quality line with motto flavor", () => {
    const results: string[] = [];
    for (let i = 0; i < 200; i++) {
      results.push(getFallbackCommentary({
        moveType: "capture",
        player: "red",
        motto: "Victory through sacrifice",
        moveQuality: "brilliant",
      }));
    }
    const hasMotto = results.some((r) => r.includes("Victory through sacrifice"));
    expect(hasMotto).toBe(true);
  });
});
