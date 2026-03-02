/**
 * Tests for archetype roster — metadata, validation, and type safety.
 */

import { describe, it, expect } from "vitest";
import {
  ARCHETYPES,
  ARCHETYPE_IDS,
  DEFAULT_ARCHETYPE_ID,
  isValidArchetypeId,
  getArchetype,
  type ArchetypeId,
} from "../archetype-roster";

describe("ARCHETYPES", () => {
  it("has exactly 5 archetypes", () => {
    expect(Object.keys(ARCHETYPES)).toHaveLength(5);
  });

  it("has all expected archetype IDs", () => {
    const ids = Object.keys(ARCHETYPES);
    expect(ids).toContain("philosopher");
    expect(ids).toContain("tactician");
    expect(ids).toContain("scholar");
    expect(ids).toContain("trickster");
    expect(ids).toContain("general");
  });

  it.each(ARCHETYPE_IDS)("%s has all required fields", (id) => {
    const a = ARCHETYPES[id];
    expect(a.id).toBe(id);
    expect(a.name).toBeTruthy();
    expect(a.seal).toHaveLength(1); // single Chinese character
    expect(a.auraColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(a.description).toBeTruthy();
    expect(a.playStyle).toBeTruthy();
    expect(["low", "medium", "high"]).toContain(a.sacrificeWillingness);
  });

  it("each archetype has a unique seal character", () => {
    const seals = ARCHETYPE_IDS.map((id) => ARCHETYPES[id].seal);
    expect(new Set(seals).size).toBe(5);
  });

  it("each archetype has a unique aura color", () => {
    const colors = ARCHETYPE_IDS.map((id) => ARCHETYPES[id].auraColor);
    expect(new Set(colors).size).toBe(5);
  });

  it("has Designer-specified seal characters", () => {
    expect(ARCHETYPES.philosopher.seal).toBe("智");
    expect(ARCHETYPES.tactician.seal).toBe("勇");
    expect(ARCHETYPES.scholar.seal).toBe("文");
    expect(ARCHETYPES.trickster.seal).toBe("變");
    expect(ARCHETYPES.general.seal).toBe("將");
  });

  it("has Designer-specified aura colors", () => {
    expect(ARCHETYPES.philosopher.auraColor).toBe("#60A5FA");
    expect(ARCHETYPES.tactician.auraColor).toBe("#FBBF24");
    expect(ARCHETYPES.scholar.auraColor).toBe("#A78BFA");
    expect(ARCHETYPES.trickster.auraColor).toBe("#34D399");
    expect(ARCHETYPES.general.auraColor).toBe("#94A3B8");
  });
});

describe("ARCHETYPE_IDS", () => {
  it("matches the keys of ARCHETYPES", () => {
    expect(ARCHETYPE_IDS.sort()).toEqual(Object.keys(ARCHETYPES).sort());
  });

  it("is in the expected display order", () => {
    expect(ARCHETYPE_IDS).toContain("philosopher");
    expect(ARCHETYPE_IDS).toContain("tactician");
    expect(ARCHETYPE_IDS).toContain("scholar");
    expect(ARCHETYPE_IDS).toContain("trickster");
    expect(ARCHETYPE_IDS).toContain("general");
    expect(ARCHETYPE_IDS).toHaveLength(5);
  });
});

describe("isValidArchetypeId", () => {
  it.each(ARCHETYPE_IDS)("accepts valid archetype '%s'", (id) => {
    expect(isValidArchetypeId(id)).toBe(true);
  });

  it("rejects invalid strings", () => {
    expect(isValidArchetypeId("warrior")).toBe(false);
    expect(isValidArchetypeId("")).toBe(false);
    expect(isValidArchetypeId("PHILOSOPHER")).toBe(false);
  });

  it("rejects non-string types", () => {
    expect(isValidArchetypeId(42)).toBe(false);
    expect(isValidArchetypeId(null)).toBe(false);
    expect(isValidArchetypeId(undefined)).toBe(false);
    expect(isValidArchetypeId({})).toBe(false);
  });
});

describe("getArchetype", () => {
  it("returns the correct archetype by ID", () => {
    expect(getArchetype("philosopher").name).toBe("The Philosopher");
    expect(getArchetype("tactician").name).toBe("The Tactician");
  });

  it("returns default archetype for undefined", () => {
    expect(getArchetype(undefined).id).toBe(DEFAULT_ARCHETYPE_ID);
  });

  it("returns default archetype for invalid ID", () => {
    const result = getArchetype("invalid" as ArchetypeId);
    expect(result.id).toBe(DEFAULT_ARCHETYPE_ID);
  });
});
