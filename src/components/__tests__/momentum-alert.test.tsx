/**
 * Tests for Phase 4 MomentumAlert wiring:
 * - text-shadow for readability
 * - Renders all 4 alert types
 * - Null alert renders nothing
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { MomentumAlert } from "../MomentumAlert";

afterEach(() => {
  cleanup();
});

describe("MomentumAlert", () => {
  it("renders nothing when alert is null", () => {
    const { container } = render(<MomentumAlert alert={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders BRILLIANT! text for brilliant alert", () => {
    render(
      <MomentumAlert alert={{ type: "brilliant", player: "red" }} />,
    );
    expect(screen.getByText("BRILLIANT!")).toBeInTheDocument();
    expect(screen.getByText("✨")).toBeInTheDocument();
  });

  it("renders GREAT MOVE text for great alert", () => {
    render(
      <MomentumAlert alert={{ type: "great", player: "red" }} />,
    );
    expect(screen.getByText("GREAT MOVE")).toBeInTheDocument();
    expect(screen.getByText("💪")).toBeInTheDocument();
  });

  it("renders BLUNDER! text for blunder alert", () => {
    render(
      <MomentumAlert alert={{ type: "blunder", player: "black" }} />,
    );
    expect(screen.getByText("BLUNDER!")).toBeInTheDocument();
    expect(screen.getByText("💥")).toBeInTheDocument();
  });

  it("renders MISTAKE text for mistake alert", () => {
    render(
      <MomentumAlert alert={{ type: "mistake", player: "black" }} />,
    );
    expect(screen.getByText("MISTAKE")).toBeInTheDocument();
    expect(screen.getByText("😬")).toBeInTheDocument();
  });

  it("has text-shadow for board readability", () => {
    const { container } = render(
      <MomentumAlert alert={{ type: "brilliant", player: "red" }} />,
    );
    const textEl = container.querySelector("[style*='text-shadow']");
    expect(textEl).toBeInTheDocument();
    const style = textEl!.getAttribute("style") ?? "";
    expect(style).toContain("text-shadow");
    expect(style).toContain("rgba(0,0,0,0.5)");
  });

  it("shows player name when provided", () => {
    render(
      <MomentumAlert
        alert={{ type: "brilliant", player: "red", playerName: "Red Champion" }}
      />,
    );
    expect(screen.getByText("Red Champion")).toBeInTheDocument();
  });

  it("has role=alert for accessibility", () => {
    render(
      <MomentumAlert alert={{ type: "blunder", player: "black" }} />,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("uses correct color for each type", () => {
    const { container } = render(
      <MomentumAlert alert={{ type: "brilliant", player: "red" }} />,
    );
    // Brilliant = gold #FFD700
    let textEl = container.querySelector("p[style*='color']");
    expect(textEl!.getAttribute("style")).toContain("rgb(255, 215, 0)");

    cleanup();

    const { container: container2 } = render(
      <MomentumAlert alert={{ type: "blunder", player: "red" }} />,
    );
    // Blunder = red #EF4444
    textEl = container2.querySelector("p[style*='color']");
    expect(textEl!.getAttribute("style")).toContain("rgb(239, 68, 68)");
  });

  it("uses 2000ms scale-fade animation (not 800ms)", () => {
    const { container } = render(
      <MomentumAlert alert={{ type: "brilliant", player: "red" }} />,
    );
    const animated = container.querySelector("[style*='animation']");
    expect(animated).toBeTruthy();
    const style = animated!.getAttribute("style") || "";
    expect(style).toContain("scale-fade");
    expect(style).toContain("2000ms");
    expect(style).not.toContain("800ms");
  });
});
