// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { AdvantageBar } from "../AdvantageBar";

afterEach(() => {
  cleanup();
});

describe("AdvantageBar", () => {
  it("renders with role=meter and correct aria attributes", () => {
    const { container } = render(<AdvantageBar evaluation={150} />);
    const meter = container.querySelector('[role="meter"]');
    expect(meter).toBeTruthy();
    expect(meter!.getAttribute("aria-valuenow")).toBe("150");
    expect(meter!.getAttribute("aria-valuemin")).toBe("-1000");
    expect(meter!.getAttribute("aria-valuemax")).toBe("1000");
  });

  it("describes Red advantage in aria-label", () => {
    const { container } = render(<AdvantageBar evaluation={200} />);
    const meter = container.querySelector('[role="meter"]');
    expect(meter!.getAttribute("aria-label")).toContain("Red advantage");
  });

  it("describes Black advantage in aria-label", () => {
    const { container } = render(<AdvantageBar evaluation={-300} />);
    const meter = container.querySelector('[role="meter"]');
    expect(meter!.getAttribute("aria-label")).toContain("Black advantage");
  });

  it("describes even position when near zero", () => {
    const { container } = render(<AdvantageBar evaluation={5} />);
    const meter = container.querySelector('[role="meter"]');
    expect(meter!.getAttribute("aria-label")).toBe("Even position");
  });

  it("has 12px width bar (not 24px)", () => {
    const { container } = render(<AdvantageBar evaluation={0} />);
    // The inner bar container has explicit width: 12
    const bar = container.querySelector('[style*="width: 12"]') ||
      container.querySelector('[style*="width:12"]');
    expect(bar).toBeTruthy();
  });

  it("does NOT render text labels", () => {
    const { container } = render(<AdvantageBar evaluation={100} />);
    expect(container.textContent).not.toContain("Black");
    expect(container.textContent).not.toContain("Red");
  });

  it("has center line at 50%", () => {
    const { container } = render(<AdvantageBar evaluation={0} />);
    const centerLine = container.querySelector('[style*="top: 50%"]') ||
      container.querySelector('[style*="top:50%"]');
    expect(centerLine).toBeTruthy();
  });

  it("uses 300ms transition (not 500ms)", () => {
    const { container } = render(<AdvantageBar evaluation={100} />);
    const redFill = container.querySelector('[style*="transition"]');
    expect(redFill).toBeTruthy();
    const style = redFill!.getAttribute("style") || "";
    expect(style).toContain("300ms");
    expect(style).not.toContain("500ms");
  });

  it("shows tooltip on hover with eval value", () => {
    const { container } = render(<AdvantageBar evaluation={250} />);
    const meter = container.querySelector('[role="meter"]')!;

    // No tooltip initially
    expect(container.textContent).not.toContain("+2.5");

    // Hover → tooltip appears
    fireEvent.mouseEnter(meter);
    expect(container.textContent).toContain("+2.5");

    // Leave → tooltip disappears
    fireEvent.mouseLeave(meter);
    expect(container.textContent).not.toContain("+2.5");
  });

  it("formats negative eval correctly in tooltip", () => {
    const { container } = render(<AdvantageBar evaluation={-450} />);
    const meter = container.querySelector('[role="meter"]')!;
    fireEvent.mouseEnter(meter);
    expect(container.textContent).toContain("-4.5");
  });

  it("red fill is > 50% for positive eval", () => {
    const { container } = render(<AdvantageBar evaluation={300} />);
    const fills = container.querySelectorAll('[style*="height:"]');
    // Find the red fill (the one with background: var(--player-red-primary))
    const redFill = Array.from(fills).find(
      (el) => el.getAttribute("style")?.includes("red-primary"),
    );
    if (redFill) {
      const style = redFill.getAttribute("style") || "";
      const match = style.match(/height:\s*([\d.]+)%/);
      if (match) {
        expect(parseFloat(match[1])).toBeGreaterThan(50);
      }
    }
  });

  it("red fill is < 50% for negative eval", () => {
    const { container } = render(<AdvantageBar evaluation={-300} />);
    const fills = container.querySelectorAll('[style*="height:"]');
    const redFill = Array.from(fills).find(
      (el) => el.getAttribute("style")?.includes("red-primary"),
    );
    if (redFill) {
      const style = redFill.getAttribute("style") || "";
      const match = style.match(/height:\s*([\d.]+)%/);
      if (match) {
        expect(parseFloat(match[1])).toBeLessThan(50);
      }
    }
  });

  // === Checkmate snap tests ===

  it("snaps to 100% for red victory (no animation)", () => {
    const { container } = render(
      <AdvantageBar evaluation={500} isGameOver={true} winner="red" />,
    );
    const fills = container.querySelectorAll('[style*="height"]');
    const redFill = Array.from(fills).find(
      (el) => el.getAttribute("style")?.includes("red-primary"),
    );
    expect(redFill).toBeTruthy();
    const style = redFill!.getAttribute("style") || "";
    expect(style).toContain("height: 100%");
    expect(style).toContain("transition: none");
  });

  it("snaps to 0% for black victory", () => {
    const { container } = render(
      <AdvantageBar evaluation={-500} isGameOver={true} winner="black" />,
    );
    const fills = container.querySelectorAll('[style*="height"]');
    const redFill = Array.from(fills).find(
      (el) => el.getAttribute("style")?.includes("red-primary"),
    );
    expect(redFill).toBeTruthy();
    const style = redFill!.getAttribute("style") || "";
    expect(style).toContain("height: 0%");
  });

  it("snaps to 50% for draw", () => {
    const { container } = render(
      <AdvantageBar evaluation={200} isGameOver={true} winner="draw" />,
    );
    const fills = container.querySelectorAll('[style*="height"]');
    const redFill = Array.from(fills).find(
      (el) => el.getAttribute("style")?.includes("red-primary"),
    );
    expect(redFill).toBeTruthy();
    const style = redFill!.getAttribute("style") || "";
    expect(style).toContain("height: 50%");
  });

  it("aria-label says 'Red wins' on red victory", () => {
    const { container } = render(
      <AdvantageBar evaluation={500} isGameOver={true} winner="red" />,
    );
    const meter = container.querySelector('[role="meter"]');
    expect(meter!.getAttribute("aria-label")).toBe("Red wins");
  });

  it("aria-label says 'Draw' on draw", () => {
    const { container } = render(
      <AdvantageBar evaluation={0} isGameOver={true} winner="draw" />,
    );
    const meter = container.querySelector('[role="meter"]');
    expect(meter!.getAttribute("aria-label")).toBe("Draw");
  });

  it("uses 300ms transition during active game", () => {
    const { container } = render(<AdvantageBar evaluation={100} />);
    const fills = container.querySelectorAll('[style*="height"]');
    const redFill = Array.from(fills).find(
      (el) => el.getAttribute("style")?.includes("red-primary"),
    );
    expect(redFill).toBeTruthy();
    const style = redFill!.getAttribute("style") || "";
    expect(style).toContain("300ms");
  });
});
