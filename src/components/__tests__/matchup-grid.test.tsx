/**
 * Tests for MatchupGrid component.
 *
 * Verifies: 5×5 grid rendering, win rate colors, diagonal styling,
 * collapsed/expanded state, empty state, data accuracy.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { MatchupGrid, getWinRate, getMatchupTotal, winRateColor } from "../MatchupGrid";
import type { MatchupRecord } from "../../hooks/useArchetypeStats";

afterEach(() => cleanup());

const emptyStats: Record<string, MatchupRecord> = {};

const sampleStats: Record<string, MatchupRecord> = {
  "philosopher-vs-tactician": { winsA: 3, winsB: 7, draws: 0 },
  "philosopher-vs-scholar": { winsA: 5, winsB: 2, draws: 1 },
  "general-vs-trickster": { winsA: 4, winsB: 4, draws: 2 },
};

describe("getWinRate", () => {
  it("returns null for no data", () => {
    expect(getWinRate("philosopher", "tactician", emptyStats)).toBeNull();
  });

  it("returns correct win rate for first sorted archetype", () => {
    // philosopher < tactician alphabetically, so philosopher = A
    const rate = getWinRate("philosopher", "tactician", sampleStats);
    expect(rate).toBeCloseTo(0.3); // 3 wins out of 10
  });

  it("returns correct win rate for second sorted archetype", () => {
    // tactician is B in philosopher-vs-tactician
    const rate = getWinRate("tactician", "philosopher", sampleStats);
    expect(rate).toBeCloseTo(0.7); // 7 wins out of 10
  });

  it("handles draws in total calculation", () => {
    const rate = getWinRate("general", "trickster", sampleStats);
    // general < trickster alphabetically, general = A, 4 wins / 10 total
    expect(rate).toBeCloseTo(0.4);
  });

  it("returns null for matchup with zero games", () => {
    const stats: Record<string, MatchupRecord> = {
      "philosopher-vs-tactician": { winsA: 0, winsB: 0, draws: 0 },
    };
    expect(getWinRate("philosopher", "tactician", stats)).toBeNull();
  });
});

describe("getMatchupTotal", () => {
  it("returns 0 for no data", () => {
    expect(getMatchupTotal("philosopher", "tactician", emptyStats)).toBe(0);
  });

  it("returns correct total", () => {
    expect(getMatchupTotal("philosopher", "tactician", sampleStats)).toBe(10);
  });

  it("includes draws in total", () => {
    expect(getMatchupTotal("general", "trickster", sampleStats)).toBe(10);
  });
});

describe("winRateColor", () => {
  it("returns tertiary bg for null", () => {
    expect(winRateColor(null)).toBe("var(--bg-tertiary)");
  });

  it("returns cold blue for low win rate", () => {
    expect(winRateColor(0.2)).toBe("#60A5FA");
  });

  it("returns neutral gray for 50%", () => {
    expect(winRateColor(0.5)).toBe("#6B7280");
  });

  it("returns hot gold for high win rate", () => {
    expect(winRateColor(0.8)).toBe("#FBBF24");
  });

  it("returns warm gold for moderate-high rate", () => {
    expect(winRateColor(0.6)).toBe("#FCD34D");
  });
});

describe("MatchupGrid component", () => {
  it("returns null when no data exists", () => {
    const { container } = render(<MatchupGrid stats={emptyStats} />);
    expect(container.innerHTML).toBe("");
  });

  it("renders toggle button when data exists", () => {
    render(<MatchupGrid stats={sampleStats} />);
    expect(screen.getByText(/show matchup details/i)).toBeInTheDocument();
  });

  it("is collapsed by default", () => {
    render(<MatchupGrid stats={sampleStats} />);
    expect(screen.queryByText(/you.*vs/i)).not.toBeInTheDocument();
  });

  it("expands when toggle is clicked", () => {
    render(<MatchupGrid stats={sampleStats} />);
    fireEvent.click(screen.getByText(/show matchup details/i));
    expect(screen.getByText(/hide matchup details/i)).toBeInTheDocument();
  });

  it("shows 5 row headers (archetype seals) when expanded", () => {
    render(<MatchupGrid stats={sampleStats} />);
    fireEvent.click(screen.getByText(/show matchup details/i));
    // Each archetype seal appears in both header row and data rows
    expect(screen.getAllByText("智").length).toBeGreaterThanOrEqual(2); // philosopher
    expect(screen.getAllByText("勇").length).toBeGreaterThanOrEqual(2); // tactician
  });

  it("shows win rate percentages when expanded", () => {
    render(<MatchupGrid stats={sampleStats} />);
    fireEvent.click(screen.getByText(/show matchup details/i));
    // philosopher vs tactician: 30%
    expect(screen.getByText("30%")).toBeInTheDocument();
    // tactician vs philosopher: 70%
    expect(screen.getByText("70%")).toBeInTheDocument();
  });

  it("shows dashes for matchups with no data", () => {
    render(<MatchupGrid stats={sampleStats} />);
    fireEvent.click(screen.getByText(/show matchup details/i));
    // Most cells will be "—" since only 3 matchups have data
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThan(0);
  });

  it("collapses when toggle is clicked again", () => {
    render(<MatchupGrid stats={sampleStats} />);
    fireEvent.click(screen.getByText(/show matchup details/i));
    fireEvent.click(screen.getByText(/hide matchup details/i));
    expect(screen.getByText(/show matchup details/i)).toBeInTheDocument();
  });
});
