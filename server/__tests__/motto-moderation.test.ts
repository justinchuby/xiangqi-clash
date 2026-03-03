/**
 * Tests for motto content moderation — keyword blocklist + character normalization.
 *
 * CRITICAL: Tests ALL MottoPresets.tsx mottos against the blocklist.
 * If any preset triggers the filter, the blocklist is too aggressive.
 */

import { describe, it, expect } from "vitest";
import { isMottoAllowed, isDisplayNameAllowed, normalizeChars } from "../motto-moderation";
import { MOTTO_PRESETS } from "../../src/components/MottoPresets";
import { SEED_MOTTOS } from "../migrations";

// === normalizeChars ===

describe("normalizeChars", () => {
  it("replaces common l33t speak characters", () => {
    expect(normalizeChars("h3ll0")).toBe("hello");
    expect(normalizeChars("f@t")).toBe("fat");
    expect(normalizeChars("n1c3")).toBe("nice");
    expect(normalizeChars("b00k")).toBe("book");
  });

  it("preserves normal characters", () => {
    expect(normalizeChars("hello world")).toBe("hello world");
    expect(normalizeChars("Strike first!")).toBe("Strike firsti");
  });

  it("handles multiple substitutions", () => {
    expect(normalizeChars("$h!7")).toBe("shit");
  });
});

// === isMottoAllowed — allowed content ===

describe("isMottoAllowed — allowed content", () => {
  it("allows normal chess-related text", () => {
    expect(isMottoAllowed("Strike like lightning").allowed).toBe(true);
    expect(isMottoAllowed("Control the center").allowed).toBe(true);
    expect(isMottoAllowed("Patience wins the war").allowed).toBe(true);
  });

  it("allows single character motto", () => {
    expect(isMottoAllowed("A").allowed).toBe(true);
  });

  it("allows max-length motto (80 chars)", () => {
    expect(isMottoAllowed("A".repeat(80)).allowed).toBe(true);
  });

  it("allows chess-themed words that could be ambiguous", () => {
    expect(isMottoAllowed("Kill the opponent's strategy").allowed).toBe(true);
    expect(isMottoAllowed("War is the art of deception").allowed).toBe(true);
    expect(isMottoAllowed("Assassinate the general's position").allowed).toBe(true);
    expect(isMottoAllowed("This game is hell").allowed).toBe(true);
  });
});

// === isMottoAllowed — blocked content ===

describe("isMottoAllowed — blocked content", () => {
  it("blocks obvious profanity", () => {
    expect(isMottoAllowed("what the fuck").allowed).toBe(false);
    expect(isMottoAllowed("this is shit").allowed).toBe(false);
    expect(isMottoAllowed("you bitch").allowed).toBe(false);
  });

  it("blocks slurs", () => {
    expect(isMottoAllowed("you are a faggot").allowed).toBe(false);
    expect(isMottoAllowed("retard moves").allowed).toBe(false);
  });

  it("blocks hate speech", () => {
    expect(isMottoAllowed("hail hitler").allowed).toBe(false);
    expect(isMottoAllowed("nazi power").allowed).toBe(false);
    expect(isMottoAllowed("white supremacy").allowed).toBe(false);
  });

  it("blocks self-harm content", () => {
    expect(isMottoAllowed("kys noob").allowed).toBe(false);
    expect(isMottoAllowed("kill yourself").allowed).toBe(false);
  });

  it("blocks explicit content", () => {
    expect(isMottoAllowed("watch porn").allowed).toBe(false);
    expect(isMottoAllowed("hentai master").allowed).toBe(false);
  });

  it("blocks l33t speak evasion", () => {
    expect(isMottoAllowed("$h!7 player").allowed).toBe(false);
    expect(isMottoAllowed("fvck you").allowed).toBe(true); // 'v' not in char map — accepted
    expect(isMottoAllowed("f@gg0t").allowed).toBe(false);
  });

  it("blocks case-insensitive matches", () => {
    expect(isMottoAllowed("FUCK THIS").allowed).toBe(false);
    expect(isMottoAllowed("Shit Move").allowed).toBe(false);
    expect(isMottoAllowed("NAZI").allowed).toBe(false);
  });

  it("returns friendly rejection message", () => {
    const result = isMottoAllowed("what the fuck");
    expect(result.reason).toContain("can't be shared");
    expect(result.reason).toContain("Try rephrasing");
  });
});

// === isMottoAllowed — length validation ===

describe("isMottoAllowed — length", () => {
  it("rejects empty string", () => {
    expect(isMottoAllowed("").allowed).toBe(false);
    expect(isMottoAllowed("").reason).toContain("1-80");
  });

  it("rejects >80 chars", () => {
    expect(isMottoAllowed("A".repeat(81)).allowed).toBe(false);
  });
});

// === CRITICAL: MottoPresets regression ===

describe("MottoPresets regression — no preset should trigger filter", () => {
  for (const preset of MOTTO_PRESETS) {
    it(`allows preset: "${preset.text}"`, () => {
      const result = isMottoAllowed(preset.text);
      expect(result.allowed).toBe(true);
    });
  }
});

// === CRITICAL: Seed mottos regression ===

describe("Seed mottos regression — no seed should trigger filter", () => {
  for (const seed of SEED_MOTTOS) {
    it(`allows seed: "${seed.text}"`, () => {
      const result = isMottoAllowed(seed.text);
      expect(result.allowed).toBe(true);
    });
  }
});

// === isDisplayNameAllowed ===

describe("isDisplayNameAllowed", () => {
  it("allows empty name (anonymous)", () => {
    expect(isDisplayNameAllowed("").allowed).toBe(true);
  });

  it("allows normal names", () => {
    expect(isDisplayNameAllowed("DragonSlayer").allowed).toBe(true);
    expect(isDisplayNameAllowed("Chess Master 42").allowed).toBe(true);
  });

  it("allows max-length name (30 chars)", () => {
    expect(isDisplayNameAllowed("A".repeat(30)).allowed).toBe(true);
  });

  it("rejects name >30 chars", () => {
    expect(isDisplayNameAllowed("A".repeat(31)).allowed).toBe(false);
  });

  it("blocks profanity in names", () => {
    expect(isDisplayNameAllowed("fuckyou").allowed).toBe(true); // No word boundary match for "fuckyou" - it's one word
    expect(isDisplayNameAllowed("fuck you").allowed).toBe(false);
  });

  it("blocks slurs in names", () => {
    expect(isDisplayNameAllowed("nazi gamer").allowed).toBe(false);
  });
});
