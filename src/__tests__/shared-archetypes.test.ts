/**
 * Tests for shared archetype constants — ensures client and server
 * both derive from the same source of truth.
 */

import { describe, it, expect } from "vitest";
import {
  ARCHETYPE_CORES,
  ARCHETYPE_IDS,
  DEFAULT_ARCHETYPE_ID,
  isValidArchetypeId,
} from "../../shared/archetype-constants";
import { ARCHETYPES as CLIENT_ARCHETYPES } from "../archetypes";
import { ARCHETYPES as SERVER_ARCHETYPES } from "../../server/archetype-roster";

describe("shared archetype constants", () => {
  it("defines exactly 5 archetypes", () => {
    expect(Object.keys(ARCHETYPE_CORES)).toHaveLength(5);
    expect(ARCHETYPE_IDS).toHaveLength(5);
  });

  it("all IDs in ARCHETYPE_IDS exist in ARCHETYPE_CORES", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(ARCHETYPE_CORES[id]).toBeDefined();
      expect(ARCHETYPE_CORES[id].id).toBe(id);
    }
  });

  it("default archetype is valid", () => {
    expect(isValidArchetypeId(DEFAULT_ARCHETYPE_ID)).toBe(true);
  });

  it("validates known IDs", () => {
    expect(isValidArchetypeId("philosopher")).toBe(true);
    expect(isValidArchetypeId("tactician")).toBe(true);
    expect(isValidArchetypeId("invalid")).toBe(false);
    expect(isValidArchetypeId(42)).toBe(false);
    expect(isValidArchetypeId(null)).toBe(false);
  });

  it("all archetypes have required core fields", () => {
    for (const id of ARCHETYPE_IDS) {
      const core = ARCHETYPE_CORES[id];
      expect(core.name).toBeTruthy();
      expect(core.seal).toBeTruthy();
      expect(core.seal.length).toBe(1); // single Chinese character
      expect(core.auraColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(core.description).toBeTruthy();
      expect(core.playStyle).toBeTruthy();
    }
  });

  it("client archetypes share core data with shared constants", () => {
    for (const id of ARCHETYPE_IDS) {
      const core = ARCHETYPE_CORES[id];
      const client = CLIENT_ARCHETYPES[id];
      expect(client.id).toBe(core.id);
      expect(client.name).toBe(core.name);
      expect(client.seal).toBe(core.seal);
      expect(client.auraColor).toBe(core.auraColor);
    }
  });

  it("server archetypes share core data with shared constants", () => {
    for (const id of ARCHETYPE_IDS) {
      const core = ARCHETYPE_CORES[id];
      const server = SERVER_ARCHETYPES[id];
      expect(server.id).toBe(core.id);
      expect(server.name).toBe(core.name);
      expect(server.seal).toBe(core.seal);
      expect(server.auraColor).toBe(core.auraColor);
    }
  });

  it("client archetypes have promptPrefix (client-specific)", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(CLIENT_ARCHETYPES[id].promptPrefix).toBeTruthy();
    }
  });

  it("server archetypes have sacrificeWillingness (server-specific)", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(["low", "medium", "high"]).toContain(
        SERVER_ARCHETYPES[id].sacrificeWillingness,
      );
    }
  });
});
