/**
 * Tests for mood state machine.
 *
 * Verifies the 5+1 mood mapping (Designer spec):
 * confident (>0.8), focused (0.6-0.8), neutral (0.4-0.6),
 * nervous (0.2-0.4), desperate (<0.2), overconfident (>0.7 AND material ≤-90cp).
 */

import { describe, it, expect } from "vitest";
import { getMood } from "../useMoodState";

describe("getMood", () => {
  // === Standard confidence-based moods ===

  it("returns confident for high confidence (>0.8)", () => {
    const mood = getMood(0.9, 50);
    expect(mood.name).toBe("confident");
    expect(mood.emoji).toBe("😎");
  });

  it("returns confident at boundary (0.81)", () => {
    expect(getMood(0.81, 0).name).toBe("confident");
  });

  it("returns focused for confidence 0.6-0.8", () => {
    expect(getMood(0.7, 0).name).toBe("focused");
    expect(getMood(0.61, 0).name).toBe("focused");
    expect(getMood(0.7, 0).emoji).toBe("🤔");
  });

  it("returns neutral for confidence 0.4-0.6", () => {
    expect(getMood(0.5, 0).name).toBe("neutral");
    expect(getMood(0.41, 0).name).toBe("neutral");
    expect(getMood(0.5, 0).emoji).toBe("😐");
  });

  it("returns nervous for confidence 0.2-0.4", () => {
    expect(getMood(0.3, 0).name).toBe("nervous");
    expect(getMood(0.21, 0).name).toBe("nervous");
    expect(getMood(0.3, 0).emoji).toBe("😰");
  });

  it("returns desperate for confidence <0.2", () => {
    expect(getMood(0.1, 0).name).toBe("desperate");
    expect(getMood(0.0, 0).name).toBe("desperate");
    expect(getMood(0.1, 0).emoji).toBe("😱");
  });

  // === Overconfident (special state) ===

  it("returns overconfident when confidence >0.7 AND material ≤-90cp", () => {
    const mood = getMood(0.8, -100);
    expect(mood.name).toBe("overconfident");
    expect(mood.emoji).toBe("😏");
  });

  it("triggers overconfident at exact threshold (0.71 conf, -90 material)", () => {
    expect(getMood(0.71, -90).name).toBe("overconfident");
  });

  it("does NOT trigger overconfident if confidence ≤0.7", () => {
    expect(getMood(0.7, -100).name).toBe("focused");
  });

  it("does NOT trigger overconfident if material >-90", () => {
    expect(getMood(0.9, -89).name).toBe("confident");
  });

  it("overconfident takes precedence over confident", () => {
    // confidence 0.95 would normally be confident, but material -200 makes it overconfident
    expect(getMood(0.95, -200).name).toBe("overconfident");
  });

  // === Return shape ===

  it("returns all required fields", () => {
    const mood = getMood(0.5, 0);
    expect(mood).toHaveProperty("name");
    expect(mood).toHaveProperty("emoji");
    expect(mood).toHaveProperty("label");
    expect(mood).toHaveProperty("color");
    expect(mood).toHaveProperty("barPercent");
  });

  it("returns correct bar percentages", () => {
    expect(getMood(0.9, 0).barPercent).toBe(90);
    expect(getMood(0.7, 0).barPercent).toBe(70);
    expect(getMood(0.5, 0).barPercent).toBe(50);
    expect(getMood(0.3, 0).barPercent).toBe(30);
    expect(getMood(0.1, 0).barPercent).toBe(10);
    expect(getMood(0.9, -100).barPercent).toBe(80);
  });

  it("returns CSS variable color strings", () => {
    const mood = getMood(0.5, 0);
    expect(mood.color).toMatch(/^var\(--mood-/);
  });

  // === Edge cases ===

  it("handles confidence at exact boundaries", () => {
    expect(getMood(0.8, 0).name).toBe("focused"); // 0.8 is NOT >0.8
    expect(getMood(0.6, 0).name).toBe("neutral");  // 0.6 is NOT >0.6
    expect(getMood(0.4, 0).name).toBe("nervous");  // 0.4 is NOT >0.4
    expect(getMood(0.2, 0).name).toBe("desperate"); // 0.2 is NOT >0.2
  });

  it("handles extreme material values", () => {
    expect(getMood(0.5, 1000).name).toBe("neutral");
    expect(getMood(0.5, -1000).name).toBe("neutral");
    expect(getMood(0.9, -1000).name).toBe("overconfident");
  });
});
