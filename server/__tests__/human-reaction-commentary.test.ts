/**
 * Tests for Phase 6 fallback commentary — human-move reactions.
 *
 * Verifies: second-person address in human move templates,
 * isHumanMove flag routing, quality-aware human reactions,
 * HUMAN_REACTION_TEMPLATE_COUNT accuracy.
 */

import { describe, it, expect } from "vitest";
import {
  getFallbackCommentary,
  classifyMoveType,
  TOTAL_TEMPLATE_COUNT,
  HUMAN_REACTION_TEMPLATE_COUNT,
} from "../fallback-commentary";
import type { FallbackContext } from "../types";

describe("getFallbackCommentary with isHumanMove", () => {
  it("returns second-person commentary for human capture", () => {
    const context: FallbackContext = {
      moveType: "capture",
      player: "red",
      isHumanMove: true,
    };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
    // Human-reaction capture templates contain "you" or "your"
    // Run multiple times to verify pattern (random selection)
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackCommentary(context));
    }
    // At least one result should contain second-person address
    const hasSecondPerson = [...results].some(r => /\byou\b|\byour\b/i.test(r));
    expect(hasSecondPerson).toBe(true);
  });

  it("returns second-person commentary for human check", () => {
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackCommentary({
        moveType: "check",
        player: "black",
        isHumanMove: true,
      }));
    }
    const hasSecondPerson = [...results].some(r => /\byou\b|\byour\b/i.test(r));
    expect(hasSecondPerson).toBe(true);
  });

  it("returns second-person commentary for human cannon capture", () => {
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackCommentary({
        moveType: "cannon_capture",
        player: "red",
        isHumanMove: true,
      }));
    }
    const hasSecondPerson = [...results].some(r => /\byou\b|\byour\b/i.test(r));
    expect(hasSecondPerson).toBe(true);
  });

  it("returns second-person commentary for human quiet move", () => {
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackCommentary({
        moveType: "quiet",
        player: "red",
        isHumanMove: true,
      }));
    }
    const hasSecondPerson = [...results].some(r => /\byou\b|\byour\b/i.test(r));
    expect(hasSecondPerson).toBe(true);
  });

  it("returns standard (non-second-person) for AI moves", () => {
    const context: FallbackContext = {
      moveType: "capture",
      player: "red",
      isHumanMove: false,
    };
    // Standard templates don't necessarily have "you" — they're generic
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("returns standard commentary when isHumanMove is undefined", () => {
    const context: FallbackContext = {
      moveType: "capture",
      player: "red",
      // isHumanMove not set
    };
    const result = getFallbackCommentary(context);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("quality-aware commentary takes priority for notable human moves", () => {
    // When a human makes a blunder, quality commentary should fire
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(getFallbackCommentary({
        moveType: "quiet",
        player: "red",
        isHumanMove: true,
        moveQuality: "blunder",
      }));
    }
    // Blunder templates contain strong language about error/collapse
    const hasBlunderLanguage = [...results].some(r =>
      /error|blunder|collapse|catastroph|devastat|grave|swing/i.test(r)
    );
    expect(hasBlunderLanguage).toBe(true);
  });

  it("does not apply motto flavor to human-move reactions", () => {
    // Human-move reactions should NOT get motto prefixes
    const results = new Set<string>();
    for (let i = 0; i < 100; i++) {
      results.add(getFallbackCommentary({
        moveType: "quiet",
        player: "red",
        motto: "Test motto that should not appear",
        isHumanMove: true,
      }));
    }
    // None should contain the motto
    const hasMotto = [...results].some(r => r.includes("Test motto"));
    expect(hasMotto).toBe(false);
  });

  it("handles advance move type for human", () => {
    const result = getFallbackCommentary({
      moveType: "advance",
      player: "red",
      isHumanMove: true,
    });
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("handles retreat move type for human", () => {
    const result = getFallbackCommentary({
      moveType: "retreat",
      player: "black",
      isHumanMove: true,
    });
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });
});

describe("HUMAN_REACTION_TEMPLATE_COUNT", () => {
  it("is a positive number", () => {
    expect(HUMAN_REACTION_TEMPLATE_COUNT).toBeGreaterThan(0);
  });

  it("has at least 20 human reaction templates", () => {
    // capture(4) + check(4) + cannon_capture(3) + quiet(4) + advance(3) + retreat(3) = 21
    expect(HUMAN_REACTION_TEMPLATE_COUNT).toBeGreaterThanOrEqual(20);
  });

  it("is included in TOTAL_TEMPLATE_COUNT", () => {
    expect(TOTAL_TEMPLATE_COUNT).toBeGreaterThan(HUMAN_REACTION_TEMPLATE_COUNT);
  });
});

describe("classifyMoveType", () => {
  it("classifies cannon capture correctly", () => {
    expect(classifyMoveType(true, false, true)).toBe("cannon_capture");
  });

  it("classifies check correctly", () => {
    expect(classifyMoveType(false, true, false)).toBe("check");
  });

  it("classifies capture correctly", () => {
    expect(classifyMoveType(true, false, false)).toBe("capture");
  });

  it("classifies quiet move correctly", () => {
    expect(classifyMoveType(false, false, false)).toBe("quiet");
  });
});
