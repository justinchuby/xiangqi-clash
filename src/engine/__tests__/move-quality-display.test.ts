/**
 * Tests for move quality display helpers.
 */

import { describe, it, expect } from "vitest";
import {
  QUALITY_BADGE,
  QUALITY_LABEL,
  isNotableQuality,
  getDeltaColor,
  formatDelta,
} from "../move-quality-display";

describe("QUALITY_BADGE", () => {
  it("has emoji for notable qualities only", () => {
    expect(QUALITY_BADGE.brilliant).toBe("✨");
    expect(QUALITY_BADGE.great).toBe("💪");
    expect(QUALITY_BADGE.mistake).toBe("😬");
    expect(QUALITY_BADGE.blunder).toBe("💥");
  });

  it("has no emoji for non-notable qualities", () => {
    expect(QUALITY_BADGE.good).toBeUndefined();
    expect(QUALITY_BADGE.neutral).toBeUndefined();
    expect(QUALITY_BADGE.inaccuracy).toBeUndefined();
  });
});

describe("QUALITY_LABEL", () => {
  it("has labels for all 7 quality levels", () => {
    expect(Object.keys(QUALITY_LABEL)).toHaveLength(7);
    expect(QUALITY_LABEL.brilliant).toBe("Brilliant");
    expect(QUALITY_LABEL.neutral).toBe("Neutral");
    expect(QUALITY_LABEL.blunder).toBe("Blunder");
  });
});

describe("isNotableQuality", () => {
  it("returns true for brilliant/great/mistake/blunder", () => {
    expect(isNotableQuality("brilliant")).toBe(true);
    expect(isNotableQuality("great")).toBe(true);
    expect(isNotableQuality("mistake")).toBe(true);
    expect(isNotableQuality("blunder")).toBe(true);
  });

  it("returns false for good/neutral/inaccuracy", () => {
    expect(isNotableQuality("good")).toBe(false);
    expect(isNotableQuality("neutral")).toBe(false);
    expect(isNotableQuality("inaccuracy")).toBe(false);
  });
});

describe("getDeltaColor", () => {
  it("returns confident color for large positive delta", () => {
    expect(getDeltaColor(100)).toBe("var(--mood-confident)");
    expect(getDeltaColor(30)).toBe("var(--mood-confident)");
  });

  it("returns desperate color for large negative delta", () => {
    expect(getDeltaColor(-60)).toBe("var(--mood-desperate)");
    expect(getDeltaColor(-200)).toBe("var(--mood-desperate)");
  });

  it("returns tertiary color for near-zero delta", () => {
    expect(getDeltaColor(0)).toBe("var(--text-tertiary)");
    expect(getDeltaColor(15)).toBe("var(--text-tertiary)");
    expect(getDeltaColor(-30)).toBe("var(--text-tertiary)");
  });
});

describe("formatDelta", () => {
  it("formats positive delta with + sign", () => {
    expect(formatDelta(180)).toBe("+1.8");
    expect(formatDelta(50)).toBe("+0.5");
  });

  it("formats negative delta with - sign", () => {
    expect(formatDelta(-120)).toBe("-1.2");
    expect(formatDelta(-5)).toBe("-0.1"); // rounds -0.05 to -0.1
  });

  it("formats zero as +0.0", () => {
    expect(formatDelta(0)).toBe("+0.0");
  });
});
