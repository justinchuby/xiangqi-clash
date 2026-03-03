/**
 * Phase 12 — Leaderboard UI tests.
 *
 * Tests for: LeaderboardRankings, LeaderboardMatchupGrid, ArchetypeDetail,
 * RecentGamesFeed, LeaderboardPage (integration + states + filters).
 *
 * 60+ test cases covering all components, interactions, and edge cases.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { LeaderboardRankings } from "../LeaderboardRankings";
import { LeaderboardMatchupGrid } from "../LeaderboardMatchupGrid";
import { ArchetypeDetail } from "../ArchetypeDetail";
import { RecentGamesFeed } from "../RecentGamesFeed";
import type { LeaderboardEntry, MatchupGridResponse, MatchupCell, RecentGame } from "../../data/leaderboard-types";
import type { ArchetypeId } from "../../archetypes";

// ─── Test Fixtures ─────────────────────────────────────────────

function makeEntry(
  id: ArchetypeId,
  winRate: number,
  totalGames = 100,
  overrides: Partial<LeaderboardEntry> = {},
): LeaderboardEntry {
  const wins = Math.round(totalGames * winRate / 100);
  const losses = totalGames - wins;
  return {
    id,
    wins,
    losses,
    draws: 0,
    totalGames,
    winRate,
    avgMoves: 35,
    avgDurationS: 120,
    brilliantRate: 0.087,
    blunderRate: 0.042,
    ...overrides,
  };
}

function makeRankings(): LeaderboardEntry[] {
  return [
    makeEntry("tactician", 56.4, 252),
    makeEntry("philosopher", 53.2, 200),
    makeEntry("general", 50.1, 180),
    makeEntry("trickster", 48.8, 160),
    makeEntry("scholar", 47.2, 140),
  ];
}

function makeMatchups(): MatchupGridResponse {
  const cell = (wins: number, losses: number, draws: number): MatchupCell => {
    const total = wins + losses + draws;
    return { wins, losses, draws, winRate: total > 0 ? (wins / total) * 100 : 0 };
  };

  const grid: Record<string, Record<string, MatchupCell>> = {};
  const ids: ArchetypeId[] = ["philosopher", "tactician", "scholar", "trickster", "general"];

  for (const red of ids) {
    grid[red] = {};
    for (const black of ids) {
      if (red === black) {
        grid[red][black] = cell(0, 0, 0);
      } else {
        grid[red][black] = cell(28, 32, 3);
      }
    }
  }

  // Make one matchup dominant (tactician vs scholar: 67%)
  grid["tactician"]["scholar"] = cell(40, 18, 2);
  // Make one matchup weak (scholar vs tactician: 30%)
  grid["scholar"]["tactician"] = cell(18, 40, 2);
  // Low sample matchup
  grid["trickster"]["general"] = cell(2, 1, 0);

  return { grid, totalGames: 1847 };
}

function makeRecentGames(count = 5): RecentGame[] {
  const archetypes: ArchetypeId[] = ["philosopher", "tactician", "scholar", "trickster", "general"];
  return Array.from({ length: count }, (_, i) => ({
    id: `game-${i}`,
    timestamp: Date.now() - i * 120_000,
    redArchetype: archetypes[i % 5],
    blackArchetype: archetypes[(i + 1) % 5],
    winner: i % 3 === 0 ? "draw" as const : i % 2 === 0 ? "red" as const : "black" as const,
    reason: "checkmate",
    moveCount: 30 + i * 5,
    difficulty: i === 2 ? "challenging" as const : i === 4 ? "master" as const : undefined,
    mode: i % 2 === 0 ? "watch" as const : "play" as const,
  }));
}

// ─── Ensure localStorage works ─────────────────────────────────

beforeAll(() => {
  const store: Record<string, string> = {};
  const mock = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, val: string) => { store[key] = val; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
  try {
    globalThis.localStorage.setItem("__test__", "1");
    globalThis.localStorage.removeItem("__test__");
  } catch {
    Object.defineProperty(globalThis, "localStorage", { value: mock, writable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ═══════════════════════════════════════════════════════════════
// LeaderboardRankings
// ═══════════════════════════════════════════════════════════════

describe("LeaderboardRankings", () => {
  it("renders all 5 archetypes sorted by win rate", () => {
    render(<LeaderboardRankings rankings={makeRankings()} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(5);
  });

  it("shows medal colors for top 3 ranks", () => {
    render(<LeaderboardRankings rankings={makeRankings()} />);
    const rank1 = screen.getByTestId("rank-1");
    const rank2 = screen.getByTestId("rank-2");
    const rank3 = screen.getByTestId("rank-3");
    expect(rank1).toHaveStyle({ color: "#FFD700" });
    expect(rank2).toHaveStyle({ color: "#C0C0C0" });
    expect(rank3).toHaveStyle({ color: "#CD7F32" });
  });

  it("shows win rate with correct color coding", () => {
    render(<LeaderboardRankings rankings={makeRankings()} />);
    // Tactician 56.4% → green
    const tacRate = screen.getByTestId("winrate-tactician");
    expect(tacRate).toHaveTextContent("56.4%");
    expect(tacRate).toHaveStyle({ color: "#34D399" });
    // Scholar 47.2% → neutral (not green, not red)
    const schRate = screen.getByTestId("winrate-scholar");
    expect(schRate).toHaveTextContent("47.2%");
  });

  it("renders inline win-rate bar with correct width", () => {
    render(<LeaderboardRankings rankings={makeRankings()} />);
    const bar = screen.getByTestId("winrate-bar-tactician");
    expect(bar).toHaveStyle({ width: "56.4%" });
  });

  it("highlights favorite archetype row", () => {
    render(
      <LeaderboardRankings
        rankings={makeRankings()}
        favoriteArchetype="philosopher"
      />
    );
    const row = screen.getByTestId("ranking-row-philosopher");
    expect(row.style.borderLeft).toContain("3px solid");
  });

  it("highlights selected archetype row", () => {
    render(
      <LeaderboardRankings
        rankings={makeRankings()}
        selectedArchetype="tactician"
      />
    );
    const row = screen.getByTestId("ranking-row-tactician");
    expect(row.className).toContain("bg-[var(--bg-tertiary)]");
  });

  it("calls onSelectArchetype when row is clicked", () => {
    const onSelect = vi.fn();
    render(
      <LeaderboardRankings rankings={makeRankings()} onSelectArchetype={onSelect} />
    );
    fireEvent.click(screen.getByTestId("ranking-row-philosopher"));
    expect(onSelect).toHaveBeenCalledWith("philosopher");
  });

  it("shows total games count", () => {
    render(<LeaderboardRankings rankings={makeRankings()} />);
    expect(screen.getByText("252 games")).toBeInTheDocument();
    expect(screen.getByText("200 games")).toBeInTheDocument();
  });

  it("shows brilliant rate", () => {
    render(<LeaderboardRankings rankings={makeRankings()} />);
    const brilliants = screen.getAllByText("⚡8.7%");
    expect(brilliants.length).toBeGreaterThan(0);
  });

  it("returns null for empty rankings", () => {
    const { container } = render(<LeaderboardRankings rankings={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("sorts rankings by win rate descending", () => {
    const unsorted = [
      makeEntry("scholar", 47.2),
      makeEntry("tactician", 56.4),
      makeEntry("philosopher", 53.2),
    ];
    render(<LeaderboardRankings rankings={unsorted} />);
    const rows = screen.getAllByRole("listitem");
    // First should be tactician (highest win rate)
    expect(within(rows[0]).getByText("56.4%")).toBeInTheDocument();
  });

  it("handles red-colored win rate below 45%", () => {
    const rankings = [makeEntry("scholar", 42.0)];
    render(<LeaderboardRankings rankings={rankings} />);
    const rate = screen.getByTestId("winrate-scholar");
    expect(rate).toHaveStyle({ color: "#F87171" });
  });
});

// ═══════════════════════════════════════════════════════════════
// LeaderboardMatchupGrid
// ═══════════════════════════════════════════════════════════════

describe("LeaderboardMatchupGrid", () => {
  it("renders 5×5 grid with column and row headers", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    expect(screen.getByTestId("leaderboard-matchup-grid")).toBeInTheDocument();
    // 5 column headers + 5 row headers
    expect(screen.getByTestId("grid-col-philosopher")).toBeInTheDocument();
    expect(screen.getByTestId("grid-row-tactician")).toBeInTheDocument();
  });

  it("shows '—' on diagonal cells", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    const diag = screen.getByTestId("grid-cell-philosopher-philosopher");
    expect(diag).toHaveTextContent("—");
  });

  it("shows win rate percentage in data cells", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    // Tactician vs Scholar: 40W 18L 2D → ~67%
    const cell = screen.getByTestId("grid-cell-tactician-scholar");
    expect(cell).toHaveTextContent("67%");
  });

  it("applies green background for high win rate (>65%)", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    const cell = screen.getByTestId("grid-cell-tactician-scholar");
    expect(cell.style.background).toBe("rgba(52, 211, 153, 0.25)");
  });

  it("applies red background for low win rate (<35%)", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    const cell = screen.getByTestId("grid-cell-scholar-tactician");
    expect(cell.style.background).toBe("rgba(248, 113, 113, 0.25)");
  });

  it("shows reduced opacity for <5 game cells", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    const cell = screen.getByTestId("grid-cell-trickster-general");
    expect(cell.style.opacity).toBe("0.5");
  });

  it("shows tooltip with W/L/D counts on hover", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    const cell = screen.getByTestId("grid-cell-tactician-scholar");
    expect(cell.getAttribute("title")).toContain("40W 18L 2D");
  });

  it("has accessible aria-label on data cells", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    const cell = screen.getByTestId("grid-cell-tactician-scholar");
    expect(cell.getAttribute("aria-label")).toContain("Tactician");
    expect(cell.getAttribute("aria-label")).toContain("Scholar");
  });

  it("shows reading direction label (P0)", () => {
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} />);
    expect(screen.getByTestId("grid-direction-label")).toHaveTextContent(
      "Win rate shown for Row archetype playing as Red."
    );
  });

  it("calls onCellClick when cell is clicked", () => {
    const onClick = vi.fn();
    render(<LeaderboardMatchupGrid matchups={makeMatchups()} onCellClick={onClick} />);
    fireEvent.click(screen.getByTestId("grid-cell-philosopher-tactician"));
    expect(onClick).toHaveBeenCalledWith("philosopher", "tactician");
  });

  it("returns null when matchups is null", () => {
    const { container } = render(<LeaderboardMatchupGrid matchups={null} />);
    expect(container.innerHTML).toBe("");
  });

  it("shows '—' for cells with 0 games", () => {
    const matchups = makeMatchups();
    matchups.grid["philosopher"]["tactician"] = { wins: 0, losses: 0, draws: 0, winRate: 0 };
    render(<LeaderboardMatchupGrid matchups={matchups} />);
    const cell = screen.getByTestId("grid-cell-philosopher-tactician");
    expect(cell).toHaveTextContent("—");
  });
});

// ═══════════════════════════════════════════════════════════════
// ArchetypeDetail
// ═══════════════════════════════════════════════════════════════

describe("ArchetypeDetail", () => {
  const entry = makeEntry("tactician", 56.4, 252);

  it("renders archetype name and seal", () => {
    render(<ArchetypeDetail entry={entry} matchups={makeMatchups()} />);
    expect(screen.getByTestId("archetype-detail-tactician")).toBeInTheDocument();
    expect(screen.getByText("The Tactician")).toBeInTheDocument();
  });

  it("shows overall W/L/D stats", () => {
    render(<ArchetypeDetail entry={entry} matchups={makeMatchups()} />);
    const overall = screen.getByTestId("detail-overall");
    expect(overall).toHaveTextContent("142W");
    expect(overall).toHaveTextContent("110L");
    expect(overall).toHaveTextContent("0D");
  });

  it("renders WLDBar", () => {
    render(<ArchetypeDetail entry={entry} matchups={makeMatchups()} />);
    expect(screen.getByTestId("wld-bar")).toBeInTheDocument();
  });

  it("shows head-to-head opponent stats", () => {
    render(<ArchetypeDetail entry={entry} matchups={makeMatchups()} />);
    // Tactician vs Scholar shows as an opponent row
    expect(screen.getByTestId("opponent-scholar")).toBeInTheDocument();
    expect(screen.getByTestId("opponent-philosopher")).toBeInTheDocument();
    // Should NOT show self
    expect(screen.queryByTestId("opponent-tactician")).not.toBeInTheDocument();
  });

  it("shows opponent win rate with correct color", () => {
    render(<ArchetypeDetail entry={entry} matchups={makeMatchups()} />);
    const scholar = screen.getByTestId("opponent-scholar");
    // Tactician vs Scholar: 67% → green
    expect(within(scholar).getByText("67%")).toBeInTheDocument();
  });

  it("shows stats footer with avg moves and rates", () => {
    render(<ArchetypeDetail entry={entry} matchups={makeMatchups()} />);
    const stats = screen.getByTestId("detail-stats");
    expect(stats).toHaveTextContent("35.0 moves");
    expect(stats).toHaveTextContent("⚡ 8.7% brilliant");
    expect(stats).toHaveTextContent("💥 4.2% blunder");
  });

  it("handles null matchups gracefully", () => {
    render(<ArchetypeDetail entry={entry} matchups={null} />);
    // Should still render without opponents
    expect(screen.getByTestId("archetype-detail-tactician")).toBeInTheDocument();
  });

  it("shows '—' for opponents with 0 games", () => {
    const emptyMatchups: MatchupGridResponse = {
      grid: { tactician: { philosopher: { wins: 0, losses: 0, draws: 0, winRate: 0 } } },
      totalGames: 0,
    };
    render(<ArchetypeDetail entry={entry} matchups={emptyMatchups} />);
    // Opponents with no data show "—"
    const general = screen.getByTestId("opponent-general");
    expect(within(general).getByText("—")).toBeInTheDocument();
  });
});

// ═══════════════════════════════════════════════════════════════
// RecentGamesFeed
// ═══════════════════════════════════════════════════════════════

describe("RecentGamesFeed", () => {
  it("renders game rows", () => {
    render(<RecentGamesFeed games={makeRecentGames()} isLoading={false} />);
    expect(screen.getByTestId("recent-games-feed")).toBeInTheDocument();
    const rows = screen.getAllByTestId("recent-game-row");
    expect(rows).toHaveLength(5);
  });

  it("shows result icons (✅ for wins, 🤝 for draws)", () => {
    render(<RecentGamesFeed games={makeRecentGames()} isLoading={false} />);
    // Game 0 is draw, game 1 is black wins, game 2 is red wins
    const rows = screen.getAllByTestId("recent-game-row");
    expect(rows[0].textContent).toContain("🤝");
    expect(rows[1].textContent).toContain("✅");
  });

  it("shows move count", () => {
    render(<RecentGamesFeed games={makeRecentGames()} isLoading={false} />);
    expect(screen.getByText("30 moves")).toBeInTheDocument();
    expect(screen.getByText("35 moves")).toBeInTheDocument();
  });

  it("shows difficulty badge for non-standard games", () => {
    render(<RecentGamesFeed games={makeRecentGames()} isLoading={false} />);
    // Game 2 is challenging, game 4 is master
    expect(screen.getByText("🔥")).toBeInTheDocument();
    expect(screen.getByText("👑")).toBeInTheDocument();
  });

  it("shows auto-refresh indicator", () => {
    render(<RecentGamesFeed games={makeRecentGames()} isLoading={false} />);
    expect(screen.getByText("Auto-refreshing every 30s")).toBeInTheDocument();
  });

  it("shows empty state when no games", () => {
    render(<RecentGamesFeed games={[]} isLoading={false} />);
    expect(screen.getByText(/No recent games/)).toBeInTheDocument();
  });

  it("shows skeleton loading state", () => {
    render(<RecentGamesFeed games={[]} isLoading={true} />);
    expect(screen.getByTestId("recent-feed-skeleton")).toBeInTheDocument();
  });

  it("shows data while loading new results", () => {
    const { container } = render(
      <RecentGamesFeed games={makeRecentGames()} isLoading={true} />
    );
    // Should still show feed (not skeleton) when we have data
    expect(screen.getByTestId("recent-games-feed")).toBeInTheDocument();
  });

  it("shows replay link for own games", () => {
    const ownIds = new Set(["game-0"]);
    const onReplay = vi.fn();
    render(
      <RecentGamesFeed
        games={makeRecentGames()}
        isLoading={false}
        localMatchIds={ownIds}
        onReplayClick={onReplay}
      />
    );
    const replayBtn = screen.getByTestId("replay-link");
    fireEvent.click(replayBtn);
    expect(onReplay).toHaveBeenCalledWith("game-0");
  });

  it("does not show replay link for others' games", () => {
    render(
      <RecentGamesFeed
        games={makeRecentGames()}
        isLoading={false}
        localMatchIds={new Set(["nonexistent"])}
        onReplayClick={vi.fn()}
      />
    );
    expect(screen.queryByTestId("replay-link")).not.toBeInTheDocument();
  });
});

// ═══════════════════════════════════════════════════════════════
// LeaderboardPage (integration)
// ═══════════════════════════════════════════════════════════════

// Mock the useLeaderboard hook for page-level tests
vi.mock("../../hooks/useLeaderboard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/useLeaderboard")>();
  return {
    ...actual,
    useLeaderboard: vi.fn(() => ({
      rankings: makeRankings(),
      matchups: makeMatchups(),
      recentGames: makeRecentGames(),
      lastUpdated: Date.now(),
      totalGames: 1847,
      isLoading: false,
      isRecentLoading: false,
      error: null,
      refresh: vi.fn(),
      refreshRecent: vi.fn(),
    })),
  };
});

// Need to import after mock setup
const { LeaderboardPage } = await import("../LeaderboardPage");
const { useLeaderboard } = await import("../../hooks/useLeaderboard");

describe("LeaderboardPage", () => {
  it("renders the full leaderboard layout", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("leaderboard-page")).toBeInTheDocument();
    expect(screen.getByText("🏆 Archetype Leaderboard")).toBeInTheDocument();
  });

  it("renders back button that calls onBack", () => {
    const onBack = vi.fn();
    render(<LeaderboardPage onBack={onBack} />);
    fireEvent.click(screen.getByTestId("leaderboard-back"));
    expect(onBack).toHaveBeenCalled();
  });

  it("renders rankings with all archetypes", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    const rankings = screen.getAllByTestId("leaderboard-rankings");
    expect(rankings.length).toBeGreaterThan(0);
  });

  it("renders matchup grid", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("leaderboard-matchup-grid")).toBeInTheDocument();
  });

  it("renders recent games feed", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("recent-games-feed")).toBeInTheDocument();
  });

  it("shows difficulty filter controls", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("difficulty-filter")).toBeInTheDocument();
    expect(screen.getByTestId("filter-all")).toBeInTheDocument();
  });

  it("shows mode filter controls", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("mode-filter")).toBeInTheDocument();
    expect(screen.getByTestId("mode-all")).toBeInTheDocument();
    expect(screen.getByTestId("mode-watch")).toBeInTheDocument();
    expect(screen.getByTestId("mode-play")).toBeInTheDocument();
  });

  it("shows total games and last updated in footer", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("rankings-footer")).toHaveTextContent("1847 games submitted");
  });

  it("renders mobile tabs", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("mobile-tabs")).toBeInTheDocument();
    expect(screen.getByTestId("tab-rankings")).toBeInTheDocument();
    expect(screen.getByTestId("tab-grid")).toBeInTheDocument();
    expect(screen.getByTestId("tab-feed")).toBeInTheDocument();
  });

  it("highlights favorite archetype when prop provided", () => {
    render(
      <LeaderboardPage onBack={vi.fn()} favoriteArchetype="philosopher" />
    );
    const rows = screen.getAllByTestId("ranking-row-philosopher");
    // At least one instance should have a colored border
    const hasHighlight = rows.some((row) => row.style.borderLeft.includes("3px solid"));
    expect(hasHighlight).toBe(true);
  });

  it("opens archetype detail accordion on row click", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    // Click first instance of tactician row
    const rows = screen.getAllByTestId("ranking-row-tactician");
    fireEvent.click(rows[0]);
    const details = screen.getAllByTestId("archetype-detail-tactician");
    expect(details.length).toBeGreaterThan(0);
  });

  it("closes archetype detail on second click (toggle)", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    const rows = screen.getAllByTestId("ranking-row-tactician");
    fireEvent.click(rows[0]);
    expect(screen.getAllByTestId("archetype-detail-tactician").length).toBeGreaterThan(0);
    fireEvent.click(rows[0]);
    expect(screen.queryByTestId("archetype-detail-tactician")).not.toBeInTheDocument();
  });

  it("shows reading direction label on grid", () => {
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("grid-direction-label")).toBeInTheDocument();
  });
});

// ═══════════════════════════════════════════════════════════════
// LeaderboardPage — states
// ═══════════════════════════════════════════════════════════════

describe("LeaderboardPage states", () => {
  it("shows error state with retry and back buttons", () => {
    vi.mocked(useLeaderboard).mockReturnValue({
      rankings: [],
      matchups: null,
      recentGames: [],
      lastUpdated: null,
      totalGames: 0,
      isLoading: false,
      isRecentLoading: false,
      error: "Network error",
      refresh: vi.fn(),
      refreshRecent: vi.fn(),
    });

    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("leaderboard-error")).toBeInTheDocument();
    expect(screen.getByTestId("leaderboard-retry")).toBeInTheDocument();
    expect(screen.getByText("Leaderboard unavailable.")).toBeInTheDocument();
  });

  it("retry button calls refresh", () => {
    const refresh = vi.fn();
    vi.mocked(useLeaderboard).mockReturnValue({
      rankings: [],
      matchups: null,
      recentGames: [],
      lastUpdated: null,
      totalGames: 0,
      isLoading: false,
      isRecentLoading: false,
      error: "Network error",
      refresh,
      refreshRecent: vi.fn(),
    });

    render(<LeaderboardPage onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("leaderboard-retry"));
    expect(refresh).toHaveBeenCalled();
  });

  it("shows empty state with CTA and archetype seals", () => {
    vi.mocked(useLeaderboard).mockReturnValue({
      rankings: [],
      matchups: null,
      recentGames: [],
      lastUpdated: null,
      totalGames: 0,
      isLoading: false,
      isRecentLoading: false,
      error: null,
      refresh: vi.fn(),
      refreshRecent: vi.fn(),
    });

    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("leaderboard-empty")).toBeInTheDocument();
    expect(screen.getByTestId("leaderboard-play-cta")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-seals-preview")).toBeInTheDocument();
    expect(screen.getByText(/Play your first game/)).toBeInTheDocument();
  });

  it("empty state CTA calls onBack", () => {
    vi.mocked(useLeaderboard).mockReturnValue({
      rankings: [],
      matchups: null,
      recentGames: [],
      lastUpdated: null,
      totalGames: 0,
      isLoading: false,
      isRecentLoading: false,
      error: null,
      refresh: vi.fn(),
      refreshRecent: vi.fn(),
    });

    const onBack = vi.fn();
    render(<LeaderboardPage onBack={onBack} />);
    fireEvent.click(screen.getByTestId("leaderboard-play-cta"));
    expect(onBack).toHaveBeenCalled();
  });

  it("shows loading skeleton with animate-pulse elements", () => {
    vi.mocked(useLeaderboard).mockReturnValue({
      rankings: [],
      matchups: null,
      recentGames: [],
      lastUpdated: null,
      totalGames: 0,
      isLoading: true,
      isRecentLoading: false,
      error: null,
      refresh: vi.fn(),
      refreshRecent: vi.fn(),
    });

    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("leaderboard-skeleton")).toBeInTheDocument();
    // Should have pulse animation elements
    const pulseElements = screen.getByTestId("leaderboard-skeleton")
      .querySelectorAll(".animate-pulse");
    expect(pulseElements.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════
// Edge cases
// ═══════════════════════════════════════════════════════════════

describe("Edge cases", () => {
  it("handles entry with 0 total games (division by zero)", () => {
    const entry = makeEntry("scholar", 0, 0, { wins: 0, losses: 0, draws: 0 });
    render(<ArchetypeDetail entry={entry} matchups={null} />);
    expect(screen.getByTestId("detail-overall")).toHaveTextContent("0W 0L 0D");
  });

  it("handles single ranking entry", () => {
    const rankings = [makeEntry("philosopher", 55.0)];
    render(<LeaderboardRankings rankings={rankings} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByTestId("rank-1")).toHaveStyle({ color: "#FFD700" });
  });

  it("grid handles missing matchup data gracefully", () => {
    const sparse: MatchupGridResponse = {
      grid: { philosopher: {} },
      totalGames: 1,
    };
    render(<LeaderboardMatchupGrid matchups={sparse} />);
    // Should render without crashing, showing "—" for missing cells
    expect(screen.getByTestId("leaderboard-matchup-grid")).toBeInTheDocument();
  });

  it("recent games with no difficulty show no badge", () => {
    const games: RecentGame[] = [{
      id: "g1",
      timestamp: Date.now(),
      redArchetype: "philosopher",
      blackArchetype: "tactician",
      winner: "red",
      reason: "checkmate",
      moveCount: 30,
    }];
    render(<RecentGamesFeed games={games} isLoading={false} />);
    // No difficulty badges (🌱, 🔥, 👑) should be present
    expect(screen.queryByText("🌱")).not.toBeInTheDocument();
    expect(screen.queryByText("🔥")).not.toBeInTheDocument();
    expect(screen.queryByText("👑")).not.toBeInTheDocument();
  });

  it("matchup grid neutral color for 50% win rate", () => {
    const matchups = makeMatchups();
    matchups.grid["general"]["philosopher"] = { wins: 25, losses: 25, draws: 0, winRate: 50 };
    render(<LeaderboardMatchupGrid matchups={matchups} />);
    const cell = screen.getByTestId("grid-cell-general-philosopher");
    expect(cell.style.background).toBe("transparent");
  });
});
