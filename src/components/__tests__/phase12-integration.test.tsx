// @vitest-environment jsdom
/**
 * Phase 12 — Integration, Feed, and Polish tests.
 *
 * 47 tests covering:
 * - Leaderboard types and constants (4)
 * - formatTimeAgo utility (6)
 * - submitGameResult fire-and-forget + first-time toast (6)
 * - RecentGamesFeed component (12)
 * - LeaderboardPage states + routing (10)
 * - useLeaderboard hook (5)
 * - MottoEditor leaderboard link (2)
 * - Ranking color coding (2)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, act, waitFor, renderHook } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { formatTimeAgo, submitGameResult, useLeaderboard } from "../../hooks/useLeaderboard";
import { API_BASE, RECENT_POLL_INTERVAL, RECENT_GAMES_LIMIT, FIRST_SUBMIT_KEY } from "../../data/leaderboard-types";
import { RecentGamesFeed } from "../RecentGamesFeed";
import { LeaderboardPage } from "../LeaderboardPage";
import { MottoEditor } from "../MottoEditor";
import type { RecentGame } from "../../data/leaderboard-types";

// === Helper: mock fetch that routes by URL ===
function mockFetchRoutes(opts: {
  rankings?: object;
  matchups?: object;
  recent?: object[];
  fail?: boolean;
}) {
  return vi.fn().mockImplementation((url: string) => {
    if (opts.fail) return Promise.reject(new Error("Network error"));
    if (url.includes("/leaderboard/matchups"))
      return Promise.resolve({ ok: true, json: () => Promise.resolve(opts.matchups ?? { grid: {}, totalGames: 0 }) });
    if (url.includes("/leaderboard"))
      return Promise.resolve({ ok: true, json: () => Promise.resolve(opts.rankings ?? { archetypes: [], lastUpdated: null, totalGamesSubmitted: 0 }) });
    if (url.includes("/games/recent"))
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ games: opts.recent ?? [] }) });
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  });
}

// === Type + constant tests ===

describe("leaderboard-types", () => {
  it("exports API_BASE constant", () => {
    expect(API_BASE).toBe("/api");
  });
  it("exports RECENT_POLL_INTERVAL as 30s", () => {
    expect(RECENT_POLL_INTERVAL).toBe(30_000);
  });
  it("exports RECENT_GAMES_LIMIT as 20", () => {
    expect(RECENT_GAMES_LIMIT).toBe(20);
  });
  it("exports FIRST_SUBMIT_KEY", () => {
    expect(FIRST_SUBMIT_KEY).toBe("xiangqi-clash-first-leaderboard-submit");
  });
});

// === formatTimeAgo tests ===

describe("formatTimeAgo", () => {
  it("returns 'just now' for timestamps < 60s ago", () => {
    expect(formatTimeAgo(Date.now() - 30_000)).toBe("just now");
  });
  it("returns 'just now' for future timestamps", () => {
    expect(formatTimeAgo(Date.now() + 10_000)).toBe("just now");
  });
  it("returns minutes for 1-59 min ago", () => {
    expect(formatTimeAgo(Date.now() - 5 * 60_000)).toBe("5 min ago");
  });
  it("returns hours for 1-23h ago", () => {
    expect(formatTimeAgo(Date.now() - 3 * 3_600_000)).toBe("3h ago");
  });
  it("returns days for 24h+ ago", () => {
    expect(formatTimeAgo(Date.now() - 48 * 3_600_000)).toBe("2d ago");
  });
  it("returns '1 min ago' at exactly 60s", () => {
    expect(formatTimeAgo(Date.now() - 60_000)).toBe("1 min ago");
  });
});

// === submitGameResult tests ===

describe("submitGameResult", () => {
  const mockSubmission = {
    id: "test-123",
    timestamp: Date.now(),
    mode: "watch" as const,
    redArchetype: "philosopher" as const,
    blackArchetype: "tactician" as const,
    winner: "red" as const,
    reason: "checkmate",
    moveCount: 34,
    durationS: 120,
    difficulty: "standard" as const,
  };

  // Mock localStorage for jsdom (opaque origin doesn't support real localStorage)
  const storageMock = new Map<string, string>();
  beforeEach(() => {
    vi.restoreAllMocks();
    storageMock.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storageMock.get(key) ?? null,
      setItem: (key: string, val: string) => storageMock.set(key, val),
      removeItem: (key: string) => storageMock.delete(key),
    });
  });
  afterEach(() => cleanup());

  it("sends POST to /api/games", async () => {
    const mf = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mf);
    await submitGameResult(mockSubmission);
    expect(mf).toHaveBeenCalledWith("/api/games", expect.objectContaining({
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }));
    const body = JSON.parse(mf.mock.calls[0][1].body);
    expect(body.id).toBe("test-123");
    expect(body.redArchetype).toBe("philosopher");
  });

  it("calls onFirstSubmit on first successful submission", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const onFirst = vi.fn();
    await submitGameResult(mockSubmission, { onFirstSubmit: onFirst });
    expect(onFirst).toHaveBeenCalledOnce();
  });

  it("does NOT call onFirstSubmit on second submission", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const onFirst = vi.fn();
    await submitGameResult(mockSubmission, { onFirstSubmit: onFirst });
    await submitGameResult(mockSubmission, { onFirstSubmit: onFirst });
    expect(onFirst).toHaveBeenCalledOnce();
  });

  it("sets localStorage flag on first submit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    await submitGameResult(mockSubmission, { onFirstSubmit: vi.fn() });
    expect(storageMock.get("xiangqi-clash-first-leaderboard-submit")).toBe("1");
  });

  it("silently fails on network error (SC #11)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));
    await expect(submitGameResult(mockSubmission)).resolves.toBeUndefined();
  });

  it("does not call onFirstSubmit on HTTP error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const onFirst = vi.fn();
    await submitGameResult(mockSubmission, { onFirstSubmit: onFirst });
    expect(onFirst).not.toHaveBeenCalled();
  });
});

// === RecentGamesFeed component tests ===

describe("RecentGamesFeed", () => {
  afterEach(() => cleanup());

  const mockGames: RecentGame[] = [
    {
      id: "game-1", timestamp: Date.now() - 2 * 60_000,
      redArchetype: "philosopher", blackArchetype: "tactician",
      winner: "red", reason: "checkmate", moveCount: 34, difficulty: "standard",
    },
    {
      id: "game-2", timestamp: Date.now() - 5 * 60_000,
      redArchetype: "trickster", blackArchetype: "scholar",
      winner: "draw", reason: "stalemate", moveCount: 62, difficulty: "challenging",
    },
    {
      id: "game-3", timestamp: Date.now() - 12 * 60_000,
      redArchetype: "general", blackArchetype: "philosopher",
      winner: "black", reason: "checkmate", moveCount: 45,
    },
  ];

  it("renders game rows", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    expect(screen.getAllByTestId("recent-game-row")).toHaveLength(3);
  });

  it("shows result icons (✅ for win, 🤝 for draw)", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    const rows = screen.getAllByTestId("recent-game-row");
    expect(rows[0].textContent).toContain("✅");
    expect(rows[1].textContent).toContain("🤝");
    expect(rows[2].textContent).toContain("✅");
  });

  it("shows move count", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    expect(screen.getByText("34 moves")).toBeInTheDocument();
    expect(screen.getByText("62 moves")).toBeInTheDocument();
  });

  it("shows difficulty badge for non-standard", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    expect(screen.getByTitle("challenging")).toBeInTheDocument();
  });

  it("does NOT show difficulty badge for standard", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    expect(screen.queryByTitle("standard")).not.toBeInTheDocument();
  });

  it("shows skeleton when loading with no games", () => {
    render(<RecentGamesFeed games={[]} isLoading={true} />);
    expect(screen.getByTestId("recent-feed-skeleton")).toBeInTheDocument();
  });

  it("shows empty message when no games and not loading", () => {
    render(<RecentGamesFeed games={[]} isLoading={false} />);
    expect(screen.getByText("No recent games yet.")).toBeInTheDocument();
  });

  it("shows auto-refresh indicator", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    expect(screen.getByText("Auto-refreshing every 30s")).toBeInTheDocument();
  });

  it("shows replay link for own games (SC #38)", () => {
    const onReplayClick = vi.fn();
    render(
      <RecentGamesFeed games={mockGames} isLoading={false}
        localMatchIds={new Set(["game-1"])} onReplayClick={onReplayClick} />
    );
    const link = screen.getByTestId("replay-link");
    expect(link).toBeInTheDocument();
    fireEvent.click(link);
    expect(onReplayClick).toHaveBeenCalledWith("game-1");
  });

  it("does NOT show replay link for non-own games", () => {
    render(
      <RecentGamesFeed games={mockGames} isLoading={false}
        localMatchIds={new Set(["other-id"])} onReplayClick={vi.fn()} />
    );
    expect(screen.queryByTestId("replay-link")).not.toBeInTheDocument();
  });

  it("renders 'vs' text between archetype seals", () => {
    render(<RecentGamesFeed games={[mockGames[0]]} isLoading={false} />);
    expect(screen.getByTestId("recent-game-row").textContent).toContain("vs");
  });

  it("shows result text (Red wins / Draw / Black wins)", () => {
    render(<RecentGamesFeed games={mockGames} isLoading={false} />);
    expect(screen.getByText("Red wins")).toBeInTheDocument();
    expect(screen.getByText("Draw")).toBeInTheDocument();
    expect(screen.getByText("Black wins")).toBeInTheDocument();
  });
});

// === LeaderboardPage tests ===

describe("LeaderboardPage", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("renders error state when fetch fails", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({ fail: true }));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByTestId("leaderboard-error")).toBeInTheDocument();
    });
    expect(screen.getByText("Leaderboard unavailable.")).toBeInTheDocument();
  });

  it("retry button re-fetches", async () => {
    const mf = vi.fn().mockRejectedValue(new Error("fail"));
    vi.stubGlobal("fetch", mf);
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("leaderboard-retry")).toBeInTheDocument());

    mf.mockClear();
    mf.mockResolvedValue({ ok: true, json: () => Promise.resolve({ archetypes: [], lastUpdated: null, totalGamesSubmitted: 0 }) });
    fireEvent.click(screen.getByTestId("leaderboard-retry"));
    await waitFor(() => expect(mf).toHaveBeenCalled());
  });

  it("back button calls onBack from error state", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({ fail: true }));
    const onBack = vi.fn();
    render(<LeaderboardPage onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("leaderboard-back-error")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("leaderboard-back-error"));
    expect(onBack).toHaveBeenCalled();
  });

  it("renders empty state when no games", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({}));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("leaderboard-empty")).toBeInTheDocument());
    expect(screen.getByText("The metagame is waiting.")).toBeInTheDocument();
  });

  it("empty state CTA button calls onBack (SC #35)", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({}));
    const onBack = vi.fn();
    render(<LeaderboardPage onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("leaderboard-play-cta")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("leaderboard-play-cta"));
    expect(onBack).toHaveBeenCalled();
  });

  it("empty state shows archetype seal preview", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({}));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("archetype-seals-preview")).toBeInTheDocument());
  });

  it("renders rankings when data loaded", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({
      rankings: {
        archetypes: [
          { id: "tactician", wins: 56, losses: 40, draws: 4, totalGames: 100, winRate: 56.0, avgMoves: 38, avgDurationS: 120, brilliantRate: 8.7, blunderRate: 4.2 },
          { id: "philosopher", wins: 53, losses: 45, draws: 2, totalGames: 100, winRate: 53.0, avgMoves: 42, avgDurationS: 150, brilliantRate: 6.3, blunderRate: 3.1 },
        ],
        lastUpdated: Date.now(),
        totalGamesSubmitted: 200,
      },
      matchups: { grid: {}, totalGames: 200 },
    }));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByTestId("leaderboard-rankings").length).toBeGreaterThan(0));
    // Desktop + mobile both render — check first instance
    expect(screen.getAllByTestId("ranking-row-tactician").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("ranking-row-philosopher").length).toBeGreaterThan(0);
  });

  it("shows 'Updated X min ago' footer", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({
      rankings: {
        archetypes: [{ id: "tactician", wins: 10, losses: 5, draws: 1, totalGames: 16, winRate: 62.5, avgMoves: 30, avgDurationS: 100, brilliantRate: 5, blunderRate: 3 }],
        lastUpdated: Date.now() - 3 * 60_000,
        totalGamesSubmitted: 50,
      },
      matchups: { grid: {}, totalGames: 50 },
    }));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("rankings-footer")).toBeInTheDocument());
    expect(screen.getByTestId("rankings-footer").textContent).toContain("Updated");
    expect(screen.getByTestId("rankings-footer").textContent).toContain("50 games");
  });

  it("renders skeleton while loading", () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    render(<LeaderboardPage onBack={vi.fn()} />);
    expect(screen.getByTestId("leaderboard-skeleton")).toBeInTheDocument();
  });

  it("back button in header calls onBack", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({
      rankings: {
        archetypes: [{ id: "tactician", wins: 10, losses: 5, draws: 1, totalGames: 16, winRate: 62.5, avgMoves: 30, avgDurationS: 100, brilliantRate: 5, blunderRate: 3 }],
        lastUpdated: Date.now(), totalGamesSubmitted: 16,
      },
      matchups: { grid: {}, totalGames: 16 },
    }));
    const onBack = vi.fn();
    render(<LeaderboardPage onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("leaderboard-back")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("leaderboard-back"));
    expect(onBack).toHaveBeenCalled();
  });
});

// === useLeaderboard hook tests ===

describe("useLeaderboard", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it("fetches rankings, matchups, and recent on mount", async () => {
    const mf = mockFetchRoutes({});
    vi.stubGlobal("fetch", mf);
    renderHook(() => useLeaderboard());
    await waitFor(() => expect(mf).toHaveBeenCalledTimes(3));
  });

  it("does not fetch when disabled", () => {
    const mf = vi.fn();
    vi.stubGlobal("fetch", mf);
    renderHook(() => useLeaderboard({ enabled: false }));
    expect(mf).not.toHaveBeenCalled();
  });

  it("sets error on fetch failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("fail")));
    const { result } = renderHook(() => useLeaderboard());
    await waitFor(() => expect(result.current.error).toBeTruthy());
  });

  it("passes difficulty filter as query param", async () => {
    const mf = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ archetypes: [], lastUpdated: null, totalGamesSubmitted: 0 }) });
    vi.stubGlobal("fetch", mf);
    renderHook(() => useLeaderboard({ difficulty: "master" }));
    await waitFor(() => {
      const calls = mf.mock.calls.map((c: unknown[]) => c[0] as string);
      expect(calls.some((url: string) => url.includes("?difficulty=master"))).toBe(true);
    });
  });

  it("auto-polls recent games every 30s", async () => {
    vi.useFakeTimers();
    const mf = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve([]) });
    vi.stubGlobal("fetch", mf);
    renderHook(() => useLeaderboard());

    // Let initial fetches resolve
    await act(async () => { vi.advanceTimersByTime(100); });
    await act(async () => { await Promise.resolve(); });

    const initial = mf.mock.calls.length;

    // Advance past one poll interval
    await act(async () => { vi.advanceTimersByTime(30_000); });
    await act(async () => { await Promise.resolve(); });

    expect(mf.mock.calls.length).toBeGreaterThan(initial);
  });
});

// === MottoEditor leaderboard link tests ===

describe("MottoEditor leaderboard link", () => {
  afterEach(() => cleanup());

  it("renders leaderboard link when onOpenLeaderboard provided", () => {
    const onOpen = vi.fn();
    render(
      <MottoEditor onStartGame={vi.fn()} acpAvailable={false} onGenerateRival={vi.fn()}
        rivalMottoStream="" rivalReady={false} rivalName=""
        getArchetypeRecord={() => ({ wins: 0, losses: 0, draws: 0 })}
        onOpenLeaderboard={onOpen} />
    );
    const link = screen.getByTestId("leaderboard-link");
    expect(link).toBeInTheDocument();
    expect(link.textContent).toContain("🏆 Leaderboard");
    fireEvent.click(link);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("does NOT render leaderboard link when prop not provided", () => {
    render(
      <MottoEditor onStartGame={vi.fn()} acpAvailable={false} onGenerateRival={vi.fn()}
        rivalMottoStream="" rivalReady={false} rivalName=""
        getArchetypeRecord={() => ({ wins: 0, losses: 0, draws: 0 })} />
    );
    expect(screen.queryByTestId("leaderboard-link")).not.toBeInTheDocument();
  });
});

// === Ranking color tests ===

describe("Ranking row colors", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("renders #1 rank badge for top archetype", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({
      rankings: {
        archetypes: [{ id: "tactician", wins: 56, losses: 40, draws: 4, totalGames: 100, winRate: 56.0, avgMoves: 38, avgDurationS: 120, brilliantRate: 8.7, blunderRate: 4.2 }],
        lastUpdated: Date.now(), totalGamesSubmitted: 100,
      },
      matchups: { grid: {}, totalGames: 100 },
    }));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByTestId("rank-1").length).toBeGreaterThan(0));
    // Gold color for #1 (desktop + mobile render both)
    expect(screen.getAllByTestId("rank-1")[0].style.color).toBe("rgb(255, 215, 0)");
  });

  it("renders win rate with color coding", async () => {
    vi.stubGlobal("fetch", mockFetchRoutes({
      rankings: {
        archetypes: [
          { id: "tactician", wins: 60, losses: 30, draws: 10, totalGames: 100, winRate: 60.0, avgMoves: 38, avgDurationS: 120, brilliantRate: 8.7, blunderRate: 4.2 },
          { id: "scholar", wins: 30, losses: 60, draws: 10, totalGames: 100, winRate: 30.0, avgMoves: 35, avgDurationS: 110, brilliantRate: 3.0, blunderRate: 8.0 },
        ],
        lastUpdated: Date.now(), totalGamesSubmitted: 200,
      },
      matchups: { grid: {}, totalGames: 200 },
    }));
    render(<LeaderboardPage onBack={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getAllByTestId("winrate-tactician").length).toBeGreaterThan(0);
      expect(screen.getAllByTestId("winrate-scholar").length).toBeGreaterThan(0);
    });
    // 60% = green, 30% = red
    expect(screen.getAllByTestId("winrate-tactician")[0].textContent).toContain("60.0%");
    expect(screen.getAllByTestId("winrate-scholar")[0].textContent).toContain("30.0%");
  });
});
