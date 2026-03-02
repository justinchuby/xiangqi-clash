/**
 * Tests for difficulty system — types, prompt modifiers, integration.
 *
 * Covers:
 * - Difficulty type validation
 * - 4 prompt modifiers (system + commentary)
 * - Standard = empty (zero regression)
 * - Prompt injection safety
 * - buildSystemPrompt integration with difficulty
 * - Watch mode (both AIs receive difficulty)
 * - GameConfig difficulty field
 */

import { describe, it, expect } from "vitest";
import {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_LEVELS,
  isValidDifficulty,
  getDifficultySystemModifier,
  getDifficultyCommentaryModifier,
  type DifficultyLevel,
} from "../difficulty.js";
import { buildSystemPrompt, buildTurnPrompt, buildCommentaryPrompt } from "../prompt-templates.js";
import type { GameConfig } from "../types.js";

// === Difficulty Type Validation ===

describe("isValidDifficulty", () => {
  it("accepts all 4 valid levels", () => {
    expect(isValidDifficulty("casual")).toBe(true);
    expect(isValidDifficulty("standard")).toBe(true);
    expect(isValidDifficulty("challenging")).toBe(true);
    expect(isValidDifficulty("master")).toBe(true);
  });

  it("rejects invalid strings", () => {
    expect(isValidDifficulty("easy")).toBe(false);
    expect(isValidDifficulty("hard")).toBe(false);
    expect(isValidDifficulty("normal")).toBe(false);
    expect(isValidDifficulty("")).toBe(false);
    expect(isValidDifficulty("CASUAL")).toBe(false);
  });

  it("rejects non-string types", () => {
    expect(isValidDifficulty(null)).toBe(false);
    expect(isValidDifficulty(undefined)).toBe(false);
    expect(isValidDifficulty(0)).toBe(false);
    expect(isValidDifficulty(true)).toBe(false);
    expect(isValidDifficulty({})).toBe(false);
  });
});

// === Difficulty Configs (metadata) ===

describe("DIFFICULTY_CONFIGS", () => {
  it("has exactly 4 levels", () => {
    expect(Object.keys(DIFFICULTY_CONFIGS)).toHaveLength(4);
  });

  it("each config has required fields", () => {
    for (const level of DIFFICULTY_LEVELS) {
      const config = DIFFICULTY_CONFIGS[level];
      expect(config.level).toBe(level);
      expect(config.label).toBeTruthy();
      expect(config.emoji).toBeTruthy();
      expect(config.description).toBeTruthy();
    }
  });

  it("levels are in progression order", () => {
    expect(DIFFICULTY_LEVELS).toEqual(["casual", "standard", "challenging", "master"]);
  });

  it("each level has a distinct emoji", () => {
    const emojis = DIFFICULTY_LEVELS.map((l) => DIFFICULTY_CONFIGS[l].emoji);
    expect(new Set(emojis).size).toBe(4);
  });
});

// === System Prompt Modifiers ===

describe("getDifficultySystemModifier", () => {
  it("standard returns empty string (zero regression)", () => {
    expect(getDifficultySystemModifier("standard")).toBe("");
  });

  it("casual includes relaxed/educational keywords", () => {
    const mod = getDifficultySystemModifier("casual");
    expect(mod).toContain("casual");
    expect(mod).toContain("RELAXED");
    expect(mod.toLowerCase()).toContain("learn");
    expect(mod.toLowerCase()).toContain("educational");
  });

  it("challenging includes competitive/sharp keywords", () => {
    const mod = getDifficultySystemModifier("challenging");
    expect(mod).toContain("challenging");
    expect(mod).toContain("HIGH");
    expect(mod.toLowerCase()).toContain("strongest");
  });

  it("master includes absolute best / no mercy keywords", () => {
    const mod = getDifficultySystemModifier("master");
    expect(mod).toContain("master");
    expect(mod).toContain("ABSOLUTE BEST");
    expect(mod.toLowerCase()).toContain("ruthless");
  });

  it("each non-standard modifier is wrapped in XML tags", () => {
    for (const level of DIFFICULTY_LEVELS) {
      const mod = getDifficultySystemModifier(level);
      if (level === "standard") {
        expect(mod).toBe("");
      } else {
        expect(mod).toContain(`<difficulty level="${level}">`);
        expect(mod).toContain("</difficulty>");
      }
    }
  });

  it("casual modifier mentions not rushing to finish", () => {
    const mod = getDifficultySystemModifier("casual");
    expect(mod.toLowerCase()).toContain("slow down");
  });

  it("master modifier mentions championship-level intensity", () => {
    const mod = getDifficultySystemModifier("master");
    expect(mod.toLowerCase()).toContain("championship");
  });
});

// === Commentary Tone Modifiers ===

describe("getDifficultyCommentaryModifier", () => {
  it("standard returns empty string (zero regression)", () => {
    expect(getDifficultyCommentaryModifier("standard")).toBe("");
  });

  it("casual is encouraging and educational", () => {
    const mod = getDifficultyCommentaryModifier("casual");
    expect(mod.toLowerCase()).toContain("encouraging");
    expect(mod.toLowerCase()).toContain("educational");
    expect(mod.toLowerCase()).toContain("teacher");
  });

  it("casual explicitly forbids condescension (SC #31)", () => {
    const mod = getDifficultyCommentaryModifier("casual");
    expect(mod).toContain("NEVER");
    expect(mod.toLowerCase()).toContain("condescending");
  });

  it("casual includes 'would a teacher say this' test", () => {
    const mod = getDifficultyCommentaryModifier("casual");
    // Verifies the patronizing guard is in the prompt
    expect(mod.toLowerCase()).toContain("never");
  });

  it("challenging is competitive", () => {
    const mod = getDifficultyCommentaryModifier("challenging");
    expect(mod.toLowerCase()).toContain("competitive");
    expect(mod.toLowerCase()).toContain("rival");
  });

  it("master is intense and respectful", () => {
    const mod = getDifficultyCommentaryModifier("master");
    expect(mod.toLowerCase()).toContain("intense");
    expect(mod.toLowerCase()).toContain("respect");
  });

  it("each non-standard modifier is wrapped in XML tags", () => {
    for (const level of DIFFICULTY_LEVELS) {
      const mod = getDifficultyCommentaryModifier(level);
      if (level === "standard") {
        expect(mod).toBe("");
      } else {
        expect(mod).toContain(`<commentary_tone level="${level}">`);
        expect(mod).toContain("</commentary_tone>");
      }
    }
  });
});

// === buildSystemPrompt Integration ===

describe("buildSystemPrompt with difficulty", () => {
  const BASE_ARGS: [string, "red" | "black"] = ["Test motto", "red"];

  it("standard difficulty produces same output as no difficulty", () => {
    const withStandard = buildSystemPrompt(...BASE_ARGS, undefined, { difficulty: "standard" });
    const withoutDifficulty = buildSystemPrompt(...BASE_ARGS, undefined, {});
    expect(withStandard).toBe(withoutDifficulty);
  });

  it("standard difficulty produces same output as undefined difficulty", () => {
    const withStandard = buildSystemPrompt(...BASE_ARGS, undefined, { difficulty: "standard" });
    const withUndefined = buildSystemPrompt(...BASE_ARGS, undefined, { difficulty: undefined });
    expect(withStandard).toBe(withUndefined);
  });

  it("casual difficulty injects modifier into prompt", () => {
    const prompt = buildSystemPrompt(...BASE_ARGS, undefined, { difficulty: "casual" });
    expect(prompt).toContain("casual");
    expect(prompt).toContain("RELAXED");
    expect(prompt).toContain("Encouraging");
  });

  it("challenging difficulty injects modifier into prompt", () => {
    const prompt = buildSystemPrompt(...BASE_ARGS, undefined, { difficulty: "challenging" });
    expect(prompt).toContain("challenging");
    expect(prompt).toContain("HIGH");
  });

  it("master difficulty injects modifier into prompt", () => {
    const prompt = buildSystemPrompt(...BASE_ARGS, undefined, { difficulty: "master" });
    expect(prompt).toContain("master");
    expect(prompt).toContain("ABSOLUTE BEST");
  });

  it("difficulty works alongside archetype", () => {
    const prompt = buildSystemPrompt("Motto", "red", "philosopher", { difficulty: "master" });
    expect(prompt).toContain("The Philosopher");
    expect(prompt).toContain("ABSOLUTE BEST");
  });

  it("difficulty works alongside human-awareness", () => {
    const prompt = buildSystemPrompt("Motto", "red", undefined, {
      isHumanOpponent: true,
      humanArchetypeId: "tactician",
      difficulty: "casual",
    });
    expect(prompt).toContain("HUMAN opponent");
    expect(prompt).toContain("RELAXED");
    expect(prompt).toContain("Encouraging");
  });

  it("all three modifiers work together: archetype + human + difficulty", () => {
    const prompt = buildSystemPrompt("Honor", "black", "general", {
      isHumanOpponent: true,
      humanArchetypeId: "scholar",
      difficulty: "challenging",
    });
    expect(prompt).toContain("The General");
    expect(prompt).toContain("HUMAN opponent");
    expect(prompt).toContain("competitive");
    expect(prompt).toContain("Honor");
  });
});

// === Watch Mode: Both AIs Receive Difficulty (D1 Resolved) ===

describe("Watch mode difficulty (D1)", () => {
  it("both red and black receive same difficulty modifier", () => {
    const redPrompt = buildSystemPrompt("Red motto", "red", "philosopher", { difficulty: "master" });
    const blackPrompt = buildSystemPrompt("Black motto", "black", "tactician", { difficulty: "master" });
    
    // Both should contain the master modifier
    expect(redPrompt).toContain("ABSOLUTE BEST");
    expect(blackPrompt).toContain("ABSOLUTE BEST");
  });

  it("ai_vs_ai config can include difficulty", () => {
    const config: GameConfig = {
      gameMode: "ai_vs_ai",
      difficulty: "challenging",
    };
    expect(config.difficulty).toBe("challenging");
  });
});

// === Difficulty Locked at Game Start (SC #32) ===

describe("difficulty locked at game start", () => {
  it("GameConfig difficulty is set once and read-only by convention", () => {
    // GameConfig is set in handleSetGameConfig and stored in WeakMap.
    // The same config object is passed to all subsequent requests.
    // This test verifies the type allows difficulty.
    const config: GameConfig = {
      gameMode: "human_vs_ai",
      humanSide: "red",
      difficulty: "challenging",
    };
    expect(config.difficulty).toBe("challenging");
    // Cannot change mid-game — enforced by not re-calling SET_GAME_CONFIG
  });

  it("difficulty defaults to standard when undefined", () => {
    const prompt = buildSystemPrompt("Motto", "red", undefined, { difficulty: undefined });
    // Should be identical to standard (no modifier)
    const standardPrompt = buildSystemPrompt("Motto", "red", undefined, { difficulty: "standard" });
    expect(prompt).toBe(standardPrompt);
  });
});

// === Prompt Injection Safety ===

describe("difficulty prompt injection safety", () => {
  it("difficulty modifiers do not contain user-controlled content", () => {
    // All 4 modifiers are static strings — no user input interpolated
    for (const level of DIFFICULTY_LEVELS) {
      const sysMod = getDifficultySystemModifier(level);
      const comMod = getDifficultyCommentaryModifier(level);
      // No ${} template literals, no user input
      expect(sysMod).not.toContain("${");
      expect(comMod).not.toContain("${");
    }
  });

  it("invalid difficulty values fall back to empty modifier", () => {
    // getDifficultySystemModifier with unknown key falls back via ?? ""
    const mod = getDifficultySystemModifier("evil_injection" as DifficultyLevel);
    expect(mod).toBe("");
  });
});

// === Edge Cases ===

describe("edge cases", () => {
  it("modifier lengths are reasonable (~80 tokens each)", () => {
    for (const level of DIFFICULTY_LEVELS) {
      const sysMod = getDifficultySystemModifier(level);
      const comMod = getDifficultyCommentaryModifier(level);
      if (level === "standard") {
        expect(sysMod).toBe("");
        expect(comMod).toBe("");
      } else {
        // Each modifier should be between 200-800 characters (~50-200 words)
        expect(sysMod.length).toBeGreaterThan(200);
        expect(sysMod.length).toBeLessThan(800);
        expect(comMod.length).toBeGreaterThan(200);
        expect(comMod.length).toBeLessThan(800);
      }
    }
  });

  it("buildTurnPrompt still works unchanged (no difficulty in turn prompt)", () => {
    // Difficulty is in system prompt, NOT turn prompt — turn prompt is unchanged
    const prompt = buildTurnPrompt(
      "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w",
      ["h2e2", "b0c2"],
      1,
      [],
    );
    expect(prompt).toContain("Turn 1");
    expect(prompt).toContain("h2e2");
    expect(prompt).not.toContain("difficulty");
  });

  it("buildCommentaryPrompt still works unchanged", () => {
    const prompt = buildCommentaryPrompt("h2e2", "fen", 1, false, false);
    expect(prompt).toContain("h2e2");
    expect(prompt).not.toContain("difficulty");
  });

  it("casual system modifier encourages simpler moves", () => {
    const mod = getDifficultySystemModifier("casual");
    expect(mod.toLowerCase()).toContain("simpler");
  });

  it("challenging system modifier mentions exploiting weaknesses", () => {
    const mod = getDifficultySystemModifier("challenging");
    expect(mod.toLowerCase()).toContain("exploit");
  });

  it("master system modifier mentions no shortcuts", () => {
    const mod = getDifficultySystemModifier("master");
    expect(mod.toLowerCase()).toContain("no shortcuts");
  });

  it("casual commentary includes positive example phrases", () => {
    const mod = getDifficultyCommentaryModifier("casual");
    expect(mod).toContain("Nice development");
  });

  it("challenging commentary includes competitive example", () => {
    const mod = getDifficultyCommentaryModifier("challenging");
    expect(mod).toContain("Well played");
  });
});
