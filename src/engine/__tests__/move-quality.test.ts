/**
 * Tests for Phase 4 features:
 * - Move quality classification (classifyMoveQuality)
 * - Material sacrifice detection (isMaterialSacrifice)
 * - Adaptive delay computation (computeAdaptiveDelay)
 * - MomentumAlert text-shadow
 */

import { describe, it, expect } from "vitest";
import {
  classifyMoveQuality,
  isMaterialSacrifice,
  computeAdaptiveDelay,
} from "../../engine/heuristic-eval";

// =============================================================================
// classifyMoveQuality
// =============================================================================

describe("classifyMoveQuality", () => {
  it("classifies brilliant: sacrifice with ≥50cp improvement", () => {
    expect(classifyMoveQuality(80, true, true)).toBe("brilliant");
    expect(classifyMoveQuality(50, false, true)).toBe("brilliant");
  });

  it("classifies great: ≥80cp improvement (no sacrifice needed)", () => {
    expect(classifyMoveQuality(80, false, false)).toBe("great");
    expect(classifyMoveQuality(150, true, false)).toBe("great");
  });

  it("classifies good: 30-79cp improvement", () => {
    expect(classifyMoveQuality(30, false, false)).toBe("good");
    expect(classifyMoveQuality(79, false, false)).toBe("good");
  });

  it("classifies neutral: -29 to +29cp", () => {
    expect(classifyMoveQuality(0, false, false)).toBe("neutral");
    expect(classifyMoveQuality(29, false, false)).toBe("neutral");
    expect(classifyMoveQuality(-29, false, false)).toBe("neutral");
  });

  it("classifies inaccuracy: -30 to -60cp", () => {
    expect(classifyMoveQuality(-30, false, false)).toBe("inaccuracy");
    expect(classifyMoveQuality(-60, false, false)).toBe("inaccuracy");
  });

  it("classifies mistake: -61 to -120cp", () => {
    expect(classifyMoveQuality(-61, false, false)).toBe("mistake");
    expect(classifyMoveQuality(-120, false, false)).toBe("mistake");
  });

  it("classifies blunder: worse than -120cp", () => {
    expect(classifyMoveQuality(-121, false, false)).toBe("blunder");
    expect(classifyMoveQuality(-300, false, false)).toBe("blunder");
  });

  it("brilliant trumps great when sacrifice is present", () => {
    // +100cp with sacrifice = brilliant (not great)
    expect(classifyMoveQuality(100, true, true)).toBe("brilliant");
  });

  it("sacrifice below threshold is not brilliant", () => {
    // +30cp with sacrifice = good (sacrifice needs ≥50cp to be brilliant)
    expect(classifyMoveQuality(30, true, true)).toBe("good");
  });
});

// =============================================================================
// isMaterialSacrifice
// =============================================================================

describe("isMaterialSacrifice", () => {
  // Starting position FEN
  const startFen = "rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w - - 0 1";

  it("detects sacrifice via fenTwoMovesAgo (mover lost material over 2 plies)", () => {
    // 2 moves ago: Red had both Chariots
    const fenTwoMovesAgo = startFen;
    // Before this move: Black captured Red's Chariot on their turn
    const fenBefore = "rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/1HEAKAEHR b - - 0 2";
    // After Red's move: Red still missing a Chariot (material hasn't recovered)
    const fenAfter = "rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/1HEAKAE1R w - - 0 3";
    expect(isMaterialSacrifice(fenBefore, fenAfter, "red", fenTwoMovesAgo)).toBe(true);
  });

  it("returns false when material is same as 2 plies ago", () => {
    // No material was lost — quiet moves
    expect(isMaterialSacrifice(startFen, startFen, "red", startFen)).toBe(false);
  });

  it("returns false when mover gained material over 2 plies", () => {
    const fenTwoMovesAgo = startFen;
    // Black lost a piece (lowercase r removed), Red material unchanged
    const fenAfter = "1heakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR b - - 0 2";
    expect(isMaterialSacrifice(startFen, fenAfter, "red", fenTwoMovesAgo)).toBe(false);
  });

  it("fallback: detects sacrifice when behind in material (no fenTwoMovesAgo)", () => {
    // Red missing a Chariot, behind by >50cp
    const fenBefore = "rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/1HEAKAEHR b - - 0 1";
    // Same material after the move (quiet move while behind)
    const fenAfter = "rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/1H7/2EAKAER1 w - - 0 2";
    expect(isMaterialSacrifice(fenBefore, fenAfter, "red")).toBe(true);
  });

  it("fallback: returns false when material is equal and unchanged", () => {
    expect(isMaterialSacrifice(startFen, startFen, "red")).toBe(false);
  });
});

// =============================================================================
// computeAdaptiveDelay
// =============================================================================

describe("computeAdaptiveDelay", () => {
  it("returns baseDelay for zero eval delta", () => {
    expect(computeAdaptiveDelay(1000, 0)).toBe(1000);
  });

  it("adds |evalDelta| * 3ms to base", () => {
    expect(computeAdaptiveDelay(1000, 100)).toBe(1300); // 1000 + 100*3
    expect(computeAdaptiveDelay(400, 50)).toBe(550);    // 400 + 50*3
  });

  it("uses absolute value of negative deltas", () => {
    expect(computeAdaptiveDelay(1000, -100)).toBe(1300);
  });

  it("caps at 5000ms", () => {
    expect(computeAdaptiveDelay(2000, 2000)).toBe(5000);
    expect(computeAdaptiveDelay(1000, 10000)).toBe(5000);
  });

  it("fast speed stays reasonable", () => {
    // Fast base = 400ms, typical capture +90cp = 400 + 270 = 670ms
    expect(computeAdaptiveDelay(400, 90)).toBe(670);
  });

  it("slow speed with big delta", () => {
    // Slow base = 2000ms, big swing +200cp = 2000 + 600 = 2600ms
    expect(computeAdaptiveDelay(2000, 200)).toBe(2600);
  });
});
