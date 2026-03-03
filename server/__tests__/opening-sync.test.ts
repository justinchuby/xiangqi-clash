/**
 * Tests for opening data sync between server and client.
 *
 * CR-M2: Verifies server/opening-preferences.ts derives from
 * client src/data/opening-book.ts (single source of truth).
 * Now that server imports from client, this test validates the
 * integration works correctly.
 *
 * Phase 16 critical review fix.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { getOpeningPreferenceNames } from "../opening-preferences";
import { getOpeningNamesForPrompt, getPreferredOpenings } from "../../src/data/opening-book";
import type { ArchetypeId } from "../archetype-roster";

const ARCHETYPES: ArchetypeId[] = [
  "philosopher",
  "tactician",
  "scholar",
  "trickster",
  "general",
];

describe("server/client opening data sync (CR-M2)", () => {
  it("server preference names match client source of truth for all archetypes", () => {
    for (const arch of ARCHETYPES) {
      const serverNames = getOpeningPreferenceNames(arch, 3);
      const clientNames = getOpeningNamesForPrompt(arch, 3);

      // Server now derives directly from client — must be identical
      expect(serverNames).toEqual(clientNames);
    }
  });

  it("every archetype has at least 3 server-side preferences", () => {
    for (const arch of ARCHETYPES) {
      const names = getOpeningPreferenceNames(arch, 10);
      expect(names.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("server top-3 openings match client top-3 preferred openings", () => {
    for (const arch of ARCHETYPES) {
      const clientPrefs = getPreferredOpenings(arch, 0.7);
      const clientTop3Names = clientPrefs.slice(0, 3).map(
        (o) => `${o.name} (${o.nameCN})`,
      );
      const serverNames = getOpeningPreferenceNames(arch, 3);

      expect(serverNames).toEqual(clientTop3Names);
    }
  });
});
