/**
 * Tests for Phase 8 visual juice effects.
 *
 * Covers: ParticleCanvas.emitBrilliant, board shake, GREAT glow,
 * AdvantageBar momentum glow, ThinkingBubble staggered dots.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach, beforeAll } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

afterEach(() => cleanup());

// =============================================================================
// ParticleCanvas — emitBrilliant
// =============================================================================

describe("ParticleCanvas emitBrilliant", () => {
  it("emitBrilliant is exposed on the imperative handle", async () => {
    const { ParticleCanvas } = await import("../ParticleCanvas");
    const { createRef } = await import("react");
    const ref = createRef<{ emitParticles: (x: number, y: number, count: number, color: string) => void; emitBrilliant: (x: number, y: number) => void }>();
    render(<ParticleCanvas ref={ref} width={400} height={400} />);
    expect(ref.current).not.toBeNull();
    expect(typeof ref.current!.emitBrilliant).toBe("function");
    expect(typeof ref.current!.emitParticles).toBe("function");
  });

  it("emitBrilliant does not throw", async () => {
    const { ParticleCanvas } = await import("../ParticleCanvas");
    const { createRef } = await import("react");
    const ref = createRef<{ emitParticles: (x: number, y: number, count: number, color: string) => void; emitBrilliant: (x: number, y: number) => void }>();
    render(<ParticleCanvas ref={ref} width={400} height={400} />);
    expect(() => ref.current!.emitBrilliant(200, 200)).not.toThrow();
  });
});

// =============================================================================
// Board Shake — blunder effect
// =============================================================================

describe("XiangqiBoard board shake", () => {
  it("applies board-shake animation on blunder momentum alert", async () => {
    const { XiangqiBoard } = await import("../XiangqiBoard");
    const { container } = render(
      <XiangqiBoard
        momentumAlert={{ type: "blunder", player: "red" }}
        lastMove="h2e2"
      />,
    );
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    // The shake animation should be applied
    expect(svg!.style.animation).toContain("board-shake");
  });

  it("does NOT apply board-shake without blunder alert", async () => {
    const { XiangqiBoard } = await import("../XiangqiBoard");
    const { container } = render(<XiangqiBoard />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg!.style.animation).toBe("");
  });

  it("does NOT apply board-shake for brilliant alert", async () => {
    const { XiangqiBoard } = await import("../XiangqiBoard");
    const { container } = render(
      <XiangqiBoard
        momentumAlert={{ type: "brilliant", player: "red" }}
        lastMove="h2e2"
      />,
    );
    const svg = container.querySelector("svg");
    expect(svg!.style.animation).toBe("");
  });
});

// =============================================================================
// GREAT Move Glow
// =============================================================================

describe("XiangqiBoard GREAT move glow", () => {
  it("renders great-glow-fade circle on great alert", async () => {
    const { XiangqiBoard } = await import("../XiangqiBoard");
    const { act } = await import("@testing-library/react");
    // FEN with a piece at e2 (file=4, rank=1 → rankIdx=8)
    const fenWithPieceAtE2 = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKRBNR";
    // Need to trigger the effect by first rendering, then adding alert
    const { container, rerender } = render(
      <XiangqiBoard fen={fenWithPieceAtE2} lastMove="a0e0" />,
    );
    await act(async () => {
      rerender(
        <XiangqiBoard
          fen={fenWithPieceAtE2}
          momentumAlert={{ type: "great", player: "red" }}
          lastMove="a0e0"
          redAuraColor="#60A5FA"
        />,
      );
    });
    const glowCircles = container.querySelectorAll("circle");
    const greatGlow = Array.from(glowCircles).find(
      (c) => c.style.animation?.includes("great-glow-fade"),
    );
    expect(greatGlow).toBeDefined();
  });

  it("does NOT render glow circle without great alert", async () => {
    const { XiangqiBoard } = await import("../XiangqiBoard");
    const { container } = render(<XiangqiBoard />);
    const glowCircles = container.querySelectorAll("circle");
    const greatGlow = Array.from(glowCircles).find(
      (c) => c.style.animation?.includes("great-glow-fade"),
    );
    expect(greatGlow).toBeUndefined();
  });
});

// =============================================================================
// AdvantageBar Momentum Glow
// =============================================================================

describe("AdvantageBar momentum glow", () => {
  it("renders without lastEvalDelta (no glow)", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(<AdvantageBar evaluation={100} />);
    const bar = container.querySelector("[role='meter']");
    expect(bar).not.toBeNull();
  });

  it("applies glow on eval delta >= 100cp", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(
      <AdvantageBar evaluation={200} lastEvalDelta={150} />,
    );
    const inner = container.querySelector("[role='meter'] > div") as HTMLElement;
    expect(inner).not.toBeNull();
    expect(inner.style.boxShadow).toContain("var(--player-red-primary)");
    expect(inner.style.animation).toContain("advantage-glow");
  });

  it("applies glow for Black benefit (negative delta)", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(
      <AdvantageBar evaluation={-200} lastEvalDelta={-250} />,
    );
    const inner = container.querySelector("[role='meter'] > div") as HTMLElement;
    expect(inner.style.boxShadow).toContain("var(--player-black-primary)");
  });

  it("does NOT apply glow for delta < 100cp", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(
      <AdvantageBar evaluation={50} lastEvalDelta={50} />,
    );
    const inner = container.querySelector("[role='meter'] > div") as HTMLElement;
    expect(inner.style.animation).toBe("");
  });

  it("preserves existing meter roleand aria attributes", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    render(<AdvantageBar evaluation={300} lastEvalDelta={200} />);
    const meter = screen.getByRole("meter");
    expect(meter).toHaveAttribute("aria-valuenow", "300");
    expect(meter).toHaveAttribute("aria-label");
  });
});

// =============================================================================
// ThinkingBubble Staggered Dots
// =============================================================================

describe("ThinkingBubble staggered dots", () => {
  it("shows thinking dots when streaming with no text", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    const { container } = render(
      <ThinkingBubble text="" isStreaming={true} player="red" />,
    );
    // Should render 3 dot spans with dot-bounce animation
    const dots = container.querySelectorAll("span.inline-block");
    expect(dots.length).toBe(3);
  });

  it("dots have staggered animation delays (0ms, 150ms, 300ms)", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    const { container } = render(
      <ThinkingBubble text="" isStreaming={true} player="red" />,
    );
    const dots = container.querySelectorAll("span.inline-block");
    expect((dots[0] as HTMLElement).style.animation).toContain("0ms");
    expect((dots[1] as HTMLElement).style.animation).toContain("150ms");
    expect((dots[2] as HTMLElement).style.animation).toContain("300ms");
  });

  it("dots use archetype aura color when provided", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    const { container } = render(
      <ThinkingBubble
        text=""
        isStreaming={true}
        player="red"
        auraColor="#60A5FA"
      />,
    );
    const dots = container.querySelectorAll("span.inline-block");
    // jsdom normalizes hex to rgb
    expect((dots[0] as HTMLElement).style.background).toBe("rgb(96, 165, 250)");
  });

  it("dots fall back to player color when no auraColor", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    const { container } = render(
      <ThinkingBubble text="" isStreaming={true} player="red" />,
    );
    const dots = container.querySelectorAll("span.inline-block");
    expect((dots[0] as HTMLElement).style.background).toBe("var(--player-red-primary)");
  });

  it("shows text instead of dots when deliberation arrives", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    render(
      <ThinkingBubble
        text="Considering the position..."
        isStreaming={true}
        player="red"
      />,
    );
    expect(screen.getByText("Considering the position...")).toBeInTheDocument();
  });

  it("returns null when not streaming and no text", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    const { container } = render(
      <ThinkingBubble text="" isStreaming={false} player="red" />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("has aria-label on dots container", async () => {
    const { ThinkingBubble } = await import("../ThinkingBubble");
    const { container } = render(
      <ThinkingBubble text="" isStreaming={true} player="red" />,
    );
    const dotsContainer = container.querySelector("[aria-label='Thinking']");
    expect(dotsContainer).not.toBeNull();
  });
});

// =============================================================================
// CSS Keyframes existence (index.css)
// =============================================================================

describe("CSS keyframes for visual juice", () => {
  let css: string;
  beforeAll(async () => {
    // Dynamic import avoids vite build analyzing this as a browser dependency
    // @ts-expect-error -- node:fs is available in Vitest but not in browser builds
    const fs = await import("node:fs");
    css = fs.readFileSync("src/index.css", "utf-8");
  });

  it("board-shake keyframe is defined in index.css", () => {
    expect(css).toContain("@keyframes board-shake");
  });

  it("dot-bounce keyframe is defined in index.css", () => {
    expect(css).toContain("@keyframes dot-bounce");
  });

  it("great-glow-fade keyframe is defined in index.css", () => {
    expect(css).toContain("@keyframes great-glow-fade");
  });

  it("advantage-glow keyframe is defined in index.css", () => {
    expect(css).toContain("@keyframes advantage-glow");
  });

  it("prefers-reduced-motion rule exists", () => {
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain("animation-duration: 0.01ms");
  });
});

// =============================================================================
// glowIntensity utility
// =============================================================================

describe("AdvantageBar glowIntensity thresholds", () => {
  it("no glow for delta < 100cp", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(
      <AdvantageBar evaluation={50} lastEvalDelta={99} />,
    );
    const inner = container.querySelector("[role='meter'] > div") as HTMLElement;
    expect(inner.style.animation).toBe("");
  });

  it("30% glow for delta 100-199cp", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(
      <AdvantageBar evaluation={150} lastEvalDelta={150} />,
    );
    const inner = container.querySelector("[role='meter'] > div") as HTMLElement;
    expect(inner.style.animation).toContain("advantage-glow");
  });

  it("glow for delta 400+cp (highest intensity)", async () => {
    const { AdvantageBar } = await import("../AdvantageBar");
    const { container } = render(
      <AdvantageBar evaluation={500} lastEvalDelta={500} />,
    );
    const inner = container.querySelector("[role='meter'] > div") as HTMLElement;
    expect(inner.style.animation).toContain("advantage-glow");
  });
});
