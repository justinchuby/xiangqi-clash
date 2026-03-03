/**
 * Phase 7 — Stats Dashboard, Match History, Milestones, Nemesis Insights tests.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { StatsOverlay } from "../StatsOverlay";
import { GameOverlay } from "../GameOverlay";
import { Header } from "../Header";
import type { MatchEntry } from "../../hooks/useMatchHistory";
import { getWinStreak, getNemesis, getBestGame, getLossStreakAgainst } from "../../hooks/useMatchHistory";
import { getFavoriteArchetype, getFavoriteRival } from "../../hooks/usePlayerProfile";
import { computeMilestones, MILESTONES } from "../../engine/milestones";
import { getNemesisInsight, getInsightKeys } from "../../engine/nemesis-insights";
import { getNextChallenge } from "../../engine/next-challenge";
import type { ArchetypeId } from "../../archetypes";
import type { ArchetypeWLD } from "../../hooks/useArchetypeStats";

afterEach(() => {
  cleanup();
});

const zeroStats = (_id: ArchetypeId): ArchetypeWLD => ({ wins: 0, losses: 0, draws: 0 });

// === Helper: build match entries ===

function makeEntry(overrides: Partial<MatchEntry> = {}): MatchEntry {
  return {
    id: `test-${Math.random().toString(36).slice(2)}`,
    timestamp: Date.now(),
    mode: "play",
    redArchetype: "philosopher",
    blackArchetype: "tactician",
    humanSide: "red",
    winner: "red",
    moveCount: 30,
    ...overrides,
  };
}

// === StatsOverlay Component ===

describe("StatsOverlay", () => {
  const baseProps = {
    isOpen: true,
    onClose: vi.fn(),
    profile: { name: "TestPlayer", createdAt: Date.now() },
    matchEntries: [] as MatchEntry[],
    getArchetypeRecord: zeroStats,
    favoriteArchetype: null as ArchetypeId | null,
    favoriteRival: null as { archetype: ArchetypeId; games: number } | null,
    totalGames: 0,
  };

  it("renders when isOpen is true", () => {
    render(<StatsOverlay {...baseProps} />);
    expect(screen.getByTestId("stats-overlay")).toBeInTheDocument();
    expect(screen.getByText("⚔ Battle Stats")).toBeInTheDocument();
  });

  it("does not render when isOpen is false", () => {
    render(<StatsOverlay {...baseProps} isOpen={false} />);
    expect(screen.queryByTestId("stats-overlay")).not.toBeInTheDocument();
  });

  it("renders profile card with player name", () => {
    render(<StatsOverlay {...baseProps} />);
    expect(screen.getByText("TestPlayer")).toBeInTheDocument();
  });

  it("renders 'Commander of N Battles' subtitle", () => {
    render(<StatsOverlay {...baseProps} totalGames={47} />);
    expect(screen.getByText("Commander of 47 Battles")).toBeInTheDocument();
  });

  it("renders singular 'Battle' for 1 game", () => {
    render(<StatsOverlay {...baseProps} totalGames={1} />);
    expect(screen.getByText("Commander of 1 Battle")).toBeInTheDocument();
  });

  it("shows favorite rival when present", () => {
    render(
      <StatsOverlay
        {...baseProps}
        favoriteRival={{ archetype: "tactician", games: 12 }}
      />,
    );
    expect(screen.getByText(/Favorite rival.*Tactician.*12 games/)).toBeInTheDocument();
  });

  it("renders archetype breakdown section", () => {
    render(<StatsOverlay {...baseProps} />);
    expect(screen.getByText("Archetype Stats")).toBeInTheDocument();
    // All 5 archetypes should show
    expect(screen.getByText("Philosopher")).toBeInTheDocument();
    expect(screen.getByText("Tactician")).toBeInTheDocument();
    expect(screen.getByText("Scholar")).toBeInTheDocument();
    expect(screen.getByText("Trickster")).toBeInTheDocument();
    expect(screen.getByText("General")).toBeInTheDocument();
  });

  it("renders milestones section", () => {
    render(<StatsOverlay {...baseProps} />);
    expect(screen.getByText("Milestones")).toBeInTheDocument();
    expect(screen.getByText("First Victory")).toBeInTheDocument();
    expect(screen.getByText("Rising Warrior")).toBeInTheDocument();
  });

  it("renders match history empty state", () => {
    render(<StatsOverlay {...baseProps} />);
    expect(screen.getByText("Match History")).toBeInTheDocument();
    expect(
      screen.getByText("No battles yet. Your legacy begins with the first move."),
    ).toBeInTheDocument();
  });

  it("renders match history entries", () => {
    const entries: MatchEntry[] = [
      makeEntry({ moveCount: 42 }),
      makeEntry({ winner: "draw", moveCount: 55 }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={2} />);
    expect(screen.getByText(/Red Win — 42 moves/)).toBeInTheDocument();
    expect(screen.getByText(/Draw — 55 moves/)).toBeInTheDocument();
  });

  // === Close affordances (P0-C) ===

  it("closes on ✕ button click", () => {
    const onClose = vi.fn();
    render(<StatsOverlay {...baseProps} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText("Close stats"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on click outside (overlay backdrop)", () => {
    const onClose = vi.fn();
    render(<StatsOverlay {...baseProps} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("stats-overlay"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape key", () => {
    const onClose = vi.fn();
    render(<StatsOverlay {...baseProps} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows mode badges (watched vs played)", () => {
    const entries: MatchEntry[] = [
      makeEntry({ mode: "watch", humanSide: undefined }),
      makeEntry({ mode: "play" }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={2} />);
    expect(screen.getByTitle("Watched")).toBeInTheDocument();
    expect(screen.getByTitle("Played")).toBeInTheDocument();
  });
});

// === Header Stats Button ===

describe("Header — stats button", () => {
  it("renders stats button when onOpenStats is provided", () => {
    render(
      <Header
        isPlaying={true}
        isPaused={false}
        speed="medium"
        onSetSpeed={() => {}}
        onTogglePause={() => {}}
        onReset={() => {}}
        acpAvailable={true}
        onOpenStats={() => {}}
      />,
    );
    expect(screen.getByLabelText("View battle stats")).toBeInTheDocument();
  });

  it("does not render stats button when onOpenStats is not provided", () => {
    render(
      <Header
        isPlaying={true}
        isPaused={false}
        speed="medium"
        onSetSpeed={() => {}}
        onTogglePause={() => {}}
        onReset={() => {}}
        acpAvailable={true}
      />,
    );
    expect(screen.queryByLabelText("View battle stats")).not.toBeInTheDocument();
  });

  it("calls onOpenStats when stats button is clicked", () => {
    const onOpenStats = vi.fn();
    render(
      <Header
        isPlaying={true}
        isPaused={false}
        speed="medium"
        onSetSpeed={() => {}}
        onTogglePause={() => {}}
        onReset={() => {}}
        acpAvailable={true}
        onOpenStats={onOpenStats}
      />,
    );
    fireEvent.click(screen.getByLabelText("View battle stats"));
    expect(onOpenStats).toHaveBeenCalledTimes(1);
  });
});

// === GameOverlay — Next Challenge + View Stats ===

describe("GameOverlay — next challenge and view stats", () => {
  const baseOverlayProps = {
    status: "game_over" as const,
    result: { winner: "red" as const, reason: "checkmate" as const },
    capturedPieces: { red: [], black: [] },
    gameDuration: null,
    moveCount: 30,
    onResumeGame: () => {},
    onNewGame: () => {},
  };

  it("renders nextChallenge text when provided", () => {
    render(
      <GameOverlay
        {...baseOverlayProps}
        nextChallenge="The Tactician has beaten you 3 times. Ready to break the streak?"
      />,
    );
    expect(
      screen.getByText("The Tactician has beaten you 3 times. Ready to break the streak?"),
    ).toBeInTheDocument();
  });

  it("does not render nextChallenge when null", () => {
    const { container } = render(
      <GameOverlay {...baseOverlayProps} nextChallenge={null} />,
    );
    expect(container.querySelector("p.italic")).not.toBeInTheDocument();
  });

  it("renders View Stats link when onOpenStats provided", () => {
    render(
      <GameOverlay {...baseOverlayProps} onOpenStats={() => {}} />,
    );
    expect(screen.getByText("View Stats →")).toBeInTheDocument();
  });

  it("calls onOpenStats when View Stats is clicked", () => {
    const onOpenStats = vi.fn();
    render(
      <GameOverlay {...baseOverlayProps} onOpenStats={onOpenStats} />,
    );
    fireEvent.click(screen.getByText("View Stats →"));
    expect(onOpenStats).toHaveBeenCalledTimes(1);
  });
});

// === useMatchHistory utilities ===

describe("useMatchHistory — utility functions", () => {
  it("getWinStreak counts consecutive play-mode human wins", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "red", humanSide: "red" }),
      makeEntry({ winner: "red", humanSide: "red" }),
      makeEntry({ winner: "black", humanSide: "red" }),
    ];
    expect(getWinStreak(entries)).toBe(2);
  });

  it("getWinStreak skips watch-mode entries", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "red", humanSide: "red" }),
      makeEntry({ mode: "watch", winner: "black", humanSide: undefined }),
      makeEntry({ winner: "red", humanSide: "red" }),
    ];
    expect(getWinStreak(entries)).toBe(2);
  });

  it("getNemesis finds the archetype with most losses", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "tactician" }),
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "tactician" }),
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "scholar" }),
    ];
    const nemesis = getNemesis(entries);
    expect(nemesis).toEqual({ archetype: "tactician", losses: 2 });
  });

  it("getNemesis returns null when no losses", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "red", humanSide: "red" }),
    ];
    expect(getNemesis(entries)).toBeNull();
  });

  it("getBestGame returns the match with highest move count", () => {
    const entries: MatchEntry[] = [
      makeEntry({ moveCount: 20 }),
      makeEntry({ moveCount: 60 }),
      makeEntry({ moveCount: 35 }),
    ];
    expect(getBestGame(entries)?.moveCount).toBe(60);
  });

  it("getLossStreakAgainst counts consecutive losses to specific archetype", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "trickster" }),
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "trickster" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "trickster" }),
    ];
    expect(getLossStreakAgainst(entries, "trickster")).toBe(2);
  });
});

// === usePlayerProfile utilities ===

describe("usePlayerProfile — utility functions", () => {
  it("getFavoriteArchetype returns most-played archetype in play mode", () => {
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "red", redArchetype: "philosopher" }),
      makeEntry({ humanSide: "red", redArchetype: "philosopher" }),
      makeEntry({ humanSide: "red", redArchetype: "tactician" }),
    ];
    expect(getFavoriteArchetype(entries)).toBe("philosopher");
  });

  it("getFavoriteArchetype returns null for empty history", () => {
    expect(getFavoriteArchetype([])).toBeNull();
  });

  it("getFavoriteRival returns most-faced AI archetype", () => {
    const entries: MatchEntry[] = [
      makeEntry({ humanSide: "red", blackArchetype: "scholar" }),
      makeEntry({ humanSide: "red", blackArchetype: "scholar" }),
      makeEntry({ humanSide: "red", blackArchetype: "trickster" }),
    ];
    const rival = getFavoriteRival(entries);
    expect(rival?.archetype).toBe("scholar");
    expect(rival?.games).toBe(2);
  });
});

// === Milestones ===

describe("Milestones", () => {
  it("has 21 milestones (14 safe + 7 heuristic)", () => {
    expect(MILESTONES).toHaveLength(21);
    expect(MILESTONES.filter((m) => !m.isHeuristic)).toHaveLength(14);
    expect(MILESTONES.filter((m) => m.isHeuristic)).toHaveLength(7);
  });

  it("First Victory achieved with 1 human win", () => {
    const entries = [makeEntry({ winner: "red", humanSide: "red" })];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "first-win")).toBeDefined();
  });

  it("First Victory not achieved with 0 wins", () => {
    const entries = [makeEntry({ winner: "black", humanSide: "red" })];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "first-win")).toBeDefined();
  });

  it("Rising Warrior (3-streak) achieved with 3 consecutive wins", () => {
    const entries = [
      makeEntry({ winner: "red", humanSide: "red" }),
      makeEntry({ winner: "red", humanSide: "red" }),
      makeEntry({ winner: "red", humanSide: "red" }),
    ];
    // Milestones check chronological order, entries are newest-first in ring buffer
    // but longestWinStreak reverses them internally
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "win-streak-3")).toBeDefined();
  });

  it("Beat Every Archetype requires wins against all 5", () => {
    const entries = [
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "philosopher" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "tactician" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "scholar" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "trickster" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "general" }),
    ];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "beat-all")).toBeDefined();
  });

  it("Marathon requires a win with 60+ moves", () => {
    const entries = [makeEntry({ winner: "red", humanSide: "red", moveCount: 65 })];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "marathon")).toBeDefined();
  });

  it("Quick Victory requires a win under 20 moves", () => {
    const entries = [makeEntry({ winner: "red", humanSide: "red", moveCount: 15 })];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "quick-victory")).toBeDefined();
  });

  it("The Collector requires 50 play-mode games", () => {
    const entries = Array.from({ length: 50 }, () => makeEntry());
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "collector")).toBeDefined();
  });

  it("Master of All requires wins with all 5 archetypes", () => {
    const entries = [
      makeEntry({ winner: "red", humanSide: "red", redArchetype: "philosopher" }),
      makeEntry({ winner: "red", humanSide: "red", redArchetype: "tactician" }),
      makeEntry({ winner: "red", humanSide: "red", redArchetype: "scholar" }),
      makeEntry({ winner: "red", humanSide: "red", redArchetype: "trickster" }),
      makeEntry({ winner: "red", humanSide: "red", redArchetype: "general" }),
    ];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "master-of-all")).toBeDefined();
  });
});

// === Nemesis Insights ===

describe("Nemesis Insights", () => {
  it("returns insight for philosopher vs tactician", () => {
    const insight = getNemesisInsight("philosopher", "tactician");
    expect(insight).toContain("Tactician");
    expect(insight).not.toBeNull();
  });

  it("returns null for mirror matchup", () => {
    expect(getNemesisInsight("philosopher", "philosopher")).toBeNull();
  });

  it("has insights for all 20 non-mirror archetype pairs", () => {
    const keys = getInsightKeys();
    expect(keys.length).toBe(20);
  });

  it("each insight is a non-empty string", () => {
    const keys = getInsightKeys();
    for (const key of keys) {
      const [player, , ai] = key.split("-") as [ArchetypeId, string, ArchetypeId];
      const insight = getNemesisInsight(player, ai);
      expect(insight).toBeTruthy();
      expect(typeof insight).toBe("string");
    }
  });
});

// === Next Challenge ===

describe("Next Challenge", () => {
  it("returns null for empty history", () => {
    expect(getNextChallenge([])).toBeNull();
  });

  it("returns nemesis challenge when loss streak >= 2", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "tactician" }),
      makeEntry({ winner: "black", humanSide: "red", blackArchetype: "tactician" }),
    ];
    const challenge = getNextChallenge(entries);
    expect(challenge).toContain("Tactician");
    expect(challenge).toContain("beaten you");
  });

  it("returns collection challenge when archetypes partially beaten", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "philosopher" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "tactician" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "scholar" }),
      makeEntry({ winner: "red", humanSide: "red", blackArchetype: "trickster" }),
    ];
    const challenge = getNextChallenge(entries);
    expect(challenge).toContain("General");
    expect(challenge).toContain("collection");
  });

  it("returns generic encouragement for few games", () => {
    const entries: MatchEntry[] = [
      makeEntry({ winner: "red", humanSide: "red" }),
    ];
    const challenge = getNextChallenge(entries);
    expect(challenge).toContain("Play again");
  });
});

// === WLD Bar rendering ===

describe("StatsOverlay — W/L/D bars", () => {
  it("renders win rate percentages for archetypes with games", () => {
    const getRecord = (id: ArchetypeId): ArchetypeWLD => {
      if (id === "philosopher") return { wins: 8, losses: 2, draws: 0 };
      return { wins: 0, losses: 0, draws: 0 };
    };
    render(
      <StatsOverlay
        isOpen={true}
        onClose={() => {}}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={[]}
        getArchetypeRecord={getRecord}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={0}
      />,
    );
    expect(screen.getByText("80%")).toBeInTheDocument();
  });
});

// === Milestone achievement display ===

describe("StatsOverlay — milestones display", () => {
  it("shows achieved milestones at full opacity", () => {
    const entries = [makeEntry({ winner: "red", humanSide: "red" })];
    render(
      <StatsOverlay
        isOpen={true}
        onClose={() => {}}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={entries}
        getArchetypeRecord={zeroStats}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={1}
      />,
    );
    // "First Victory" should be at full opacity (achieved)
    const firstVictory = screen.getByText("First Victory").closest("div");
    expect(firstVictory?.style.opacity).toBe("1");
  });

  it("shows unachieved milestones at reduced opacity", () => {
    render(
      <StatsOverlay
        isOpen={true}
        onClose={() => {}}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={[]}
        getArchetypeRecord={zeroStats}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={0}
      />,
    );
    // With no games, all milestones should be unachieved (0.5 opacity)
    const firstVictory = screen.getByText("First Victory").closest("div");
    expect(firstVictory?.style.opacity).toBe("0.5");
  });
});
