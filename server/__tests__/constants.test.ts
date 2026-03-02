/**
 * Tests for shared server constants.
 */

import { describe, it, expect } from "vitest";
import { VALID_QUALITIES, NOTABLE_QUALITIES } from "../constants";

describe("VALID_QUALITIES", () => {
  it("contains all 7 quality levels", () => {
    expect(VALID_QUALITIES.size).toBe(7);
    expect(VALID_QUALITIES.has("brilliant")).toBe(true);
    expect(VALID_QUALITIES.has("great")).toBe(true);
    expect(VALID_QUALITIES.has("good")).toBe(true);
    expect(VALID_QUALITIES.has("neutral")).toBe(true);
    expect(VALID_QUALITIES.has("inaccuracy")).toBe(true);
    expect(VALID_QUALITIES.has("mistake")).toBe(true);
    expect(VALID_QUALITIES.has("blunder")).toBe(true);
  });

  it("rejects invalid qualities", () => {
    expect(VALID_QUALITIES.has("excellent")).toBe(false);
    expect(VALID_QUALITIES.has("")).toBe(false);
  });
});

describe("NOTABLE_QUALITIES", () => {
  it("contains only the 4 notable levels", () => {
    expect(NOTABLE_QUALITIES.size).toBe(4);
    expect(NOTABLE_QUALITIES.has("brilliant")).toBe(true);
    expect(NOTABLE_QUALITIES.has("great")).toBe(true);
    expect(NOTABLE_QUALITIES.has("mistake")).toBe(true);
    expect(NOTABLE_QUALITIES.has("blunder")).toBe(true);
  });

  it("excludes non-notable levels", () => {
    expect(NOTABLE_QUALITIES.has("good")).toBe(false);
    expect(NOTABLE_QUALITIES.has("neutral")).toBe(false);
    expect(NOTABLE_QUALITIES.has("inaccuracy")).toBe(false);
  });
});
