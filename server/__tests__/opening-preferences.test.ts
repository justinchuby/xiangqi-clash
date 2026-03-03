/**
 * Tests for opening preferences — server-side prompt injection.
 *
 * Phase 16.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import {
  buildOpeningPreferenceBlock,
  getOpeningPreferenceNames,
} from "../opening-preferences";
import { buildSystemPrompt } from "../prompt-templates";

// === buildOpeningPreferenceBlock ===

describe("buildOpeningPreferenceBlock", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns empty string for undefined archetype", () => {
    expect(buildOpeningPreferenceBlock()).toBe("");
  });

  it("returns opening preference block for tactician", () => {
    const block = buildOpeningPreferenceBlock("tactician");
    expect(block).toContain("opening_preference");
    expect(block).toContain("Central Cannon");
    expect(block).toContain("中炮");
    expect(block).toContain("SUGGESTIONS");
  });

  it("returns opening preference block for philosopher", () => {
    const block = buildOpeningPreferenceBlock("philosopher");
    expect(block).toContain("Screen Horse");
    expect(block).toContain("屏风马");
    expect(block).toContain("positional");
  });

  it("returns opening preference block for scholar", () => {
    const block = buildOpeningPreferenceBlock("scholar");
    expect(block).toContain("Iron Bolt");
    expect(block).toContain("defensive");
  });

  it("returns opening preference block for general", () => {
    const block = buildOpeningPreferenceBlock("general");
    expect(block).toContain("Pawn Opening");
    expect(block).toContain("flexible");
  });

  it("trickster normally gets unorthodox preferences", () => {
    // Force Math.random to return > 0.2 (no subversion)
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const block = buildOpeningPreferenceBlock("trickster");
    expect(block).toContain("Left Side Cannon");
    expect(block).toContain("unorthodox");
    expect(block).toContain("SUGGESTIONS");
  });

  it("trickster meta-subversion (~20% chance)", () => {
    // Force Math.random to return < 0.2 (subversion triggered)
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const block = buildOpeningPreferenceBlock("trickster");
    expect(block).toContain("subvert expectations");
    expect(block).toContain("CONVENTIONAL");
    expect(block).toContain("Central Cannon");
  });

  it("includes soft suggestion language", () => {
    const block = buildOpeningPreferenceBlock("tactician");
    expect(block).toContain("SUGGESTIONS, not mandates");
    expect(block).toContain("adapt freely");
  });
});

// === getOpeningPreferenceNames ===

describe("getOpeningPreferenceNames", () => {
  it("returns formatted names for an archetype", () => {
    const names = getOpeningPreferenceNames("tactician", 3);
    expect(names).toHaveLength(3);
    expect(names[0]).toContain("(");
    expect(names[0]).toContain("中炮");
  });

  it("limits to requested count", () => {
    const names = getOpeningPreferenceNames("scholar", 2);
    expect(names).toHaveLength(2);
  });
});

// === Integration: buildSystemPrompt includes opening preferences ===

describe("system prompt integration", () => {
  it("includes opening preference block in system prompt", () => {
    const prompt = buildSystemPrompt("Test motto", "red", "tactician");
    expect(prompt).toContain("opening_preference");
    expect(prompt).toContain("Central Cannon");
  });

  it("does not include opening preferences when no archetype", () => {
    const prompt = buildSystemPrompt("Test motto", "red");
    expect(prompt).not.toContain("opening_preference");
  });

  it("includes both archetype profile and opening preferences", () => {
    const prompt = buildSystemPrompt("Test motto", "red", "philosopher");
    expect(prompt).toContain("The Philosopher");
    expect(prompt).toContain("opening_preference");
    expect(prompt).toContain("Screen Horse");
  });
});
