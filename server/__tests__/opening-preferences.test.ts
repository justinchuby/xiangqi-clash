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

// === CR-M2: Sync verification — server preferences must match client opening-book ===

import {
  OPENINGS,
  getPreferredOpenings,
} from "../../src/data/opening-book";
import type { ArchetypeId } from "../../shared/archetype-constants";

describe("server-client sync verification (CR-M2)", () => {
  const archetypes: ArchetypeId[] = [
    "philosopher", "tactician", "scholar", "trickster", "general",
  ];

  it("every server preference name exists in client opening book", () => {
    for (const arch of archetypes) {
      const serverNames = getOpeningPreferenceNames(arch, 100);
      const clientNames = OPENINGS.map((o) => `${o.name} (${o.nameCN})`);
      for (const name of serverNames) {
        expect(clientNames).toContain(name);
      }
    }
  });

  it("server top-3 preferences match client opening book entries", () => {
    for (const arch of archetypes) {
      const serverTop3 = getOpeningPreferenceNames(arch, 3);
      for (const name of serverTop3) {
        const existsInClient = OPENINGS.some((o) => `${o.name} (${o.nameCN})` === name);
        expect(existsInClient).toBe(true);
      }
    }
  });

  it("server affinities match client affinities (≥0.7)", () => {
    for (const arch of archetypes) {
      const serverNames = getOpeningPreferenceNames(arch, 100);
      for (const name of serverNames) {
        const clientEntry = OPENINGS.find((o) => `${o.name} (${o.nameCN})` === name);
        expect(clientEntry).toBeDefined();
        expect(clientEntry!.affinities[arch]).toBeGreaterThanOrEqual(0.7);
      }
    }
  });
});
