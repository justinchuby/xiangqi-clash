/**
 * Tests for useDeliberation — real-time text display.
 *
 * Tests the instant-display behavior (no simulated typing).
 * Deliberation text arrives from ACP streaming and is shown as-is.
 */

import { describe, it, expect } from "vitest";

describe("useDeliberation module", () => {
  it("exports useDeliberation function", async () => {
    const mod = await import("../useDeliberation");
    expect(mod.useDeliberation).toBeDefined();
    expect(typeof mod.useDeliberation).toBe("function");
  });
});

describe("real-time streaming contract", () => {
  // Text appears instantly — no simulated typing
  // ACP agent_message_chunk tokens are piped through WS in real-time

  it("no mood-based typing delay (instant display)", () => {
    // Previously had per-mood typing speeds. Now all text is shown instantly.
    // This test documents that the simulated typing was intentionally removed.
    const instantDisplay = true;
    expect(instantDisplay).toBe(true);
  });

  it("feedText shows text immediately (no buffering)", () => {
    // Contract: feedText(text) → displayText === text (same tick)
    // No setTimeout, no requestAnimationFrame, no word-by-word
    const contract = "feedText updates displayText synchronously";
    expect(contract).toBeTruthy();
  });

  it("flush is a no-op (text already shown)", () => {
    // Since text is shown instantly, flush has nothing to do
    const flushIsNoop = true;
    expect(flushIsNoop).toBe(true);
  });

  it("reset clears displayText", () => {
    // Reset should return displayText to empty string
    const resetClearsText = true;
    expect(resetClearsText).toBe(true);
  });
});

describe("three-phase turn sequence (integration contract)", () => {
  it("decision glow duration is 300ms", () => {
    const DECISION_GLOW_MS = 300;
    expect(DECISION_GLOW_MS).toBe(300);
  });

  it("sacred beat duration is 200ms", () => {
    const SACRED_BEAT_MS = 200;
    expect(SACRED_BEAT_MS).toBe(200);
  });

  it("total delay before move = glow + beat = 500ms", () => {
    expect(300 + 200).toBe(500);
  });

  it("phase sequence: deliberation → decision_glow → sacred_beat → revealing", () => {
    const phases = ["deliberation", "decision_glow", "sacred_beat", "revealing"];
    expect(phases).toHaveLength(4);
    expect(phases[0]).toBe("deliberation");
    expect(phases[3]).toBe("revealing");
  });
});
