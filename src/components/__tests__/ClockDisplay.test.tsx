// @vitest-environment jsdom
/**
 * Tests for ClockDisplay component.
 * Covers: formatting, tier styling, increment flash, AI display, disabled state.
 */

import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { ClockDisplay, formatTime, formatElapsed } from "../ClockDisplay";

afterEach(cleanup);

/** Query helper scoped to a container */
function q(container: HTMLElement, testId: string): HTMLElement {
  const el = container.querySelector(`[data-testid="${testId}"]`);
  if (!el) throw new Error(`Element with data-testid="${testId}" not found`);
  return el as HTMLElement;
}

function qOrNull(container: HTMLElement, testId: string): HTMLElement | null {
  return container.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
}

describe("formatTime", () => {
  it("formats 0ms as 0:00.0", () => {
    expect(formatTime(0)).toBe("0:00.0");
  });

  it("formats negative as 0:00.0", () => {
    expect(formatTime(-1000)).toBe("0:00.0");
  });

  it("formats < 10s with decimal", () => {
    expect(formatTime(9700)).toBe("9.7");
    expect(formatTime(5300)).toBe("5.3");
    expect(formatTime(100)).toBe("0.1");
  });

  it("formats >= 10s as MM:SS", () => {
    expect(formatTime(10000)).toBe("0:10");
    expect(formatTime(60000)).toBe("1:00");
    expect(formatTime(180000)).toBe("3:00");
    expect(formatTime(605000)).toBe("10:05");
  });

  it("formats 30 minutes", () => {
    expect(formatTime(1800000)).toBe("30:00");
  });

  it("pads seconds with leading zero", () => {
    expect(formatTime(61000)).toBe("1:01");
    expect(formatTime(69000)).toBe("1:09");
  });
});

describe("formatElapsed", () => {
  it("formats 0ms as 0.0s", () => {
    expect(formatElapsed(0)).toBe("0.0s");
  });

  it("formats small values", () => {
    expect(formatElapsed(50)).toBe("0.0s");
    expect(formatElapsed(100)).toBe("0.1s");
  });

  it("formats typical values", () => {
    expect(formatElapsed(12300)).toBe("12.3s");
    expect(formatElapsed(5000)).toBe("5.0s");
  });
});

describe("ClockDisplay", () => {
  describe("disabled state", () => {
    it("renders nothing when not enabled", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={false}
          lastIncrement={null}
          isEnabled={false}
        />,
      );
      expect(container.firstChild).toBeNull();
    });
  });

  describe("human clock", () => {
    it("renders time in MM:SS format", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      expect(q(container, "clock-time-red").textContent).toBe("3:00");
    });

    it("renders decimal format under 10 seconds", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={5300}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      expect(q(container, "clock-time-red").textContent).toBe("5.3");
    });

    it("uses monospace font", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={false}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.className).toContain("font-mono");
    });

    it("renders data-testid for side", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="black"
          isHuman={true}
          isActive={false}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      expect(q(container, "clock-black")).toBeTruthy();
    });
  });

  describe("tier styling", () => {
    it("normal tier (>30s): default text color", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={60000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.style.color).toBe("var(--text-primary)");
    });

    it("low tier (≤30s): red text", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={25000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.style.color).toContain("239");
    });

    it("critical tier (≤10s): red text with pulse animation", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={8000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.style.animation).toContain("clock-pulse");
      expect(el.style.animation).toContain("600ms");
    });

    it("danger tier (≤3s): fast pulse animation + glow", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={2500}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.style.animation).toContain("clock-pulse-fast");
      expect(el.style.animation).toContain("300ms");
      expect(el.style.boxShadow).toContain("rgba(239");
    });

    it("no pulse animation when not active", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={2500}
          side="red"
          isHuman={true}
          isActive={false}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.style.animation).toBe("");
    });

    it("timed out: red text", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={0}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-red");
      expect(el.style.color).toContain("239");
    });
  });

  describe("Fischer increment flash", () => {
    it("shows increment when lastIncrement is set", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={2}
          isEnabled={true}
        />,
      );
      const flash = q(container, "increment-flash");
      expect(flash.textContent).toBe("+2s");
    });

    it("increment flash is green", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={5}
          isEnabled={true}
        />,
      );
      const flash = q(container, "increment-flash");
      // jsdom renders hex as rgb
      expect(flash.style.color).toMatch(/34D399|rgb\(52,\s*211,\s*153\)/i);
    });

    it("increment flash has fade animation", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={2}
          isEnabled={true}
        />,
      );
      const flash = q(container, "increment-flash");
      expect(flash.style.animation).toContain("increment-flash");
      expect(flash.style.animation).toContain("1600ms");
    });

    it("no flash when lastIncrement is null", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={180000}
          side="red"
          isHuman={true}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      expect(qOrNull(container, "increment-flash")).toBeNull();
    });
  });

  describe("AI clock", () => {
    it("shows elapsed time when active", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={12300}
          side="black"
          isHuman={false}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      expect(q(container, "clock-time-black").textContent).toBe("12.3s");
    });

    it("shows dash when not active", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={12300}
          side="black"
          isHuman={false}
          isActive={false}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      expect(q(container, "clock-time-black").textContent).toBe("—");
    });

    it("has informational tooltip", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={12300}
          side="black"
          isHuman={false}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const clockEl = q(container, "clock-black");
      expect(clockEl.getAttribute("title")).toContain("informational");
      expect(clockEl.getAttribute("title")).toContain("no time limit");
    });

    it("uses tertiary text color", () => {
      const { container } = render(
        <ClockDisplay
          timeMs={5000}
          side="black"
          isHuman={false}
          isActive={true}
          lastIncrement={null}
          isEnabled={true}
        />,
      );
      const el = q(container, "clock-time-black");
      expect(el.style.color).toBe("var(--text-tertiary)");
    });
  });
});
