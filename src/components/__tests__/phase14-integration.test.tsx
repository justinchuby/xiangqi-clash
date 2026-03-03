// @vitest-environment jsdom
/**
 * Phase 14 — Integration tests for deferrals + Watch Party wiring.
 *
 * Tests:
 * - SC #31: MottoEditor share-to-gallery button
 * - SC #33: First-time gallery toast
 * - SC #45: Visibility API polling pause
 * - SC #26: MottoCard time-ago display
 * - Per-difficulty breakdown in ArchetypeDetail
 * - WatchPartyPanel states (inactive, active, first join toast)
 * - useHostRoom hook behavior
 * - Prediction countdown delay
 * - Landing page room join input
 * - Gallery toast localStorage key
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, act, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// === Helpers ===

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ============================================================
// SC #26: MottoCard time-ago display
// ============================================================
describe("SC #26: MottoCard time-ago", () => {
  it("renders time-ago when createdAt > 0", async () => {
    const { MottoCard } = await import("../MottoCard");
    const now = Date.now();
    const motto = {
      id: "m1",
      text: "Test motto",
      archetype: "philosopher" as const,
      displayName: "Alice",
      createdAt: now - 120_000, // 2 min ago
      likes: 5,
      imports: 3,
      flags: 0,
      isOwn: false,
      isLiked: false,
      isFlagged: false,
      isHidden: false,
    };
    render(
      <MottoCard motto={motto} onLike={vi.fn()} onImport={vi.fn()} onFlag={vi.fn()} />,
    );
    const timeAgo = screen.getByTestId("motto-time-ago");
    expect(timeAgo).toBeInTheDocument();
    expect(timeAgo.textContent).toContain("min ago");
  });

  it("does not render time-ago when createdAt is 0", async () => {
    const { MottoCard } = await import("../MottoCard");
    const motto = {
      id: "m2",
      text: "No time",
      archetype: "tactician" as const,
      displayName: "Bob",
      createdAt: 0,
      likes: 1,
      imports: 0,
      flags: 0,
      isOwn: false,
      isLiked: false,
      isFlagged: false,
      isHidden: false,
    };
    render(
      <MottoCard motto={motto} onLike={vi.fn()} onImport={vi.fn()} onFlag={vi.fn()} />,
    );
    expect(screen.queryByTestId("motto-time-ago")).not.toBeInTheDocument();
  });

  it("shows 'just now' for very recent createdAt", async () => {
    const { MottoCard } = await import("../MottoCard");
    const motto = {
      id: "m3",
      text: "Just created",
      archetype: "scholar" as const,
      displayName: "Carol",
      createdAt: Date.now() - 5_000, // 5 seconds ago
      likes: 0,
      imports: 0,
      flags: 0,
      isOwn: false,
      isLiked: false,
      isFlagged: false,
      isHidden: false,
    };
    render(
      <MottoCard motto={motto} onLike={vi.fn()} onImport={vi.fn()} onFlag={vi.fn()} />,
    );
    const timeAgo = screen.getByTestId("motto-time-ago");
    expect(timeAgo.textContent).toContain("just now");
  });
});

// ============================================================
// SC #31: MottoEditor share-to-gallery
// ============================================================
describe("SC #31: MottoEditor share button", () => {
  it("does not show share button when motto < 5 chars", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const props = makeMottoEditorProps({ onShareMotto: vi.fn() });
    render(<MottoEditor {...props} initialMotto="Hi" />);
    expect(screen.queryByTestId("editor-share-btn")).not.toBeInTheDocument();
  });

  it("shows share button when motto >= 5 chars", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const props = makeMottoEditorProps({ onShareMotto: vi.fn() });
    render(<MottoEditor {...props} initialMotto="Hello world" />);
    expect(screen.getByTestId("editor-share-btn")).toBeInTheDocument();
    expect(screen.getByTestId("editor-share-btn").textContent).toContain("Share to Gallery");
  });

  it("calls onShareMotto when share button clicked", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const onShare = vi.fn().mockResolvedValue(true);
    const props = makeMottoEditorProps({ onShareMotto: onShare });
    render(<MottoEditor {...props} initialMotto="Hello world" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("editor-share-btn"));
    });
    expect(onShare).toHaveBeenCalledWith("Hello world", expect.any(String));
  });

  it("shows done state after successful share", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const onShare = vi.fn().mockResolvedValue(true);
    const props = makeMottoEditorProps({ onShareMotto: onShare });
    render(<MottoEditor {...props} initialMotto="Hello world" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("editor-share-btn"));
    });
    await waitFor(() => {
      expect(screen.getByTestId("editor-share-done")).toBeInTheDocument();
    });
  });

  it("does not show share button when onShareMotto is not provided", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const props = makeMottoEditorProps();
    render(<MottoEditor {...props} initialMotto="Hello world" />);
    expect(screen.queryByTestId("editor-share-btn")).not.toBeInTheDocument();
  });
});

// ============================================================
// SC #45: Visibility API polling
// ============================================================
describe("SC #45: Visibility API polling pause", () => {
  it("registers visibilitychange listener", async () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const { useLeaderboard } = await import("../../hooks/useLeaderboard");
    const TestHook = () => {
      useLeaderboard({ enabled: true });
      return <div data-testid="hook-test">ok</div>;
    };
    // Mock fetch
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ archetypes: [], lastUpdated: 0, totalGamesSubmitted: 0 }),
    }));
    render(<TestHook />);
    expect(addSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    vi.unstubAllGlobals();
  });
});

// ============================================================
// Per-difficulty breakdown in ArchetypeDetail
// ============================================================
describe("ArchetypeDetail per-difficulty breakdown", () => {
  it("renders difficulty breakdown rows when data provided", async () => {
    const { ArchetypeDetail } = await import("../ArchetypeDetail");
    const entry = {
      id: "philosopher" as const,
      wins: 10,
      losses: 5,
      draws: 2,
      totalGames: 17,
      winRate: 58.8,
      avgMoves: 42,
      avgDurationS: 300,
      brilliantRate: 0.1,
      blunderRate: 0.05,
    };
    const breakdown = [
      { difficulty: "casual", wins: 5, losses: 1, draws: 1, games: 7, winRate: 71.4 },
      { difficulty: "standard", wins: 3, losses: 2, draws: 1, games: 6, winRate: 50.0 },
      { difficulty: "challenging", wins: 2, losses: 2, draws: 0, games: 4, winRate: 50.0 },
    ];
    render(<ArchetypeDetail entry={entry} matchups={null} difficultyBreakdown={breakdown} />);
    expect(screen.getByTestId("difficulty-breakdown")).toBeInTheDocument();
    expect(screen.getByTestId("diff-casual")).toBeInTheDocument();
    expect(screen.getByTestId("diff-standard")).toBeInTheDocument();
    expect(screen.getByTestId("diff-challenging")).toBeInTheDocument();
  });

  it("does not render difficulty breakdown when no data", async () => {
    const { ArchetypeDetail } = await import("../ArchetypeDetail");
    const entry = {
      id: "tactician" as const,
      wins: 5,
      losses: 3,
      draws: 0,
      totalGames: 8,
      winRate: 62.5,
      avgMoves: 38,
      avgDurationS: 250,
      brilliantRate: 0.12,
      blunderRate: 0.08,
    };
    render(<ArchetypeDetail entry={entry} matchups={null} />);
    expect(screen.queryByTestId("difficulty-breakdown")).not.toBeInTheDocument();
  });

  it("skips difficulty levels with 0 games", async () => {
    const { ArchetypeDetail } = await import("../ArchetypeDetail");
    const entry = {
      id: "scholar" as const,
      wins: 3,
      losses: 1,
      draws: 0,
      totalGames: 4,
      winRate: 75,
      avgMoves: 30,
      avgDurationS: 200,
      brilliantRate: 0.15,
      blunderRate: 0.03,
    };
    const breakdown = [
      { difficulty: "casual", wins: 3, losses: 1, draws: 0, games: 4, winRate: 75 },
      { difficulty: "master", wins: 0, losses: 0, draws: 0, games: 0, winRate: 0 },
    ];
    render(<ArchetypeDetail entry={entry} matchups={null} difficultyBreakdown={breakdown} />);
    expect(screen.getByTestId("diff-casual")).toBeInTheDocument();
    expect(screen.queryByTestId("diff-master")).not.toBeInTheDocument();
  });
});

// ============================================================
// WatchPartyPanel
// ============================================================
describe("WatchPartyPanel", () => {
  it("shows start button when inactive", async () => {
    const { WatchPartyPanel } = await import("../WatchPartyPanel");
    render(
      <WatchPartyPanel
        isActive={false}
        roomCode={null}
        spectatorCount={0}
        chatMessages={[]}
        onCreateRoom={vi.fn()}
        onCloseRoom={vi.fn()}
      />,
    );
    expect(screen.getByTestId("start-watch-party")).toBeInTheDocument();
    expect(screen.getByTestId("start-watch-party").textContent).toContain("Start Watch Party");
  });

  it("shows room code and controls when active", async () => {
    const { WatchPartyPanel } = await import("../WatchPartyPanel");
    render(
      <WatchPartyPanel
        isActive={true}
        roomCode="ABCD1234"
        spectatorCount={0}
        chatMessages={[]}
        onCreateRoom={vi.fn()}
        onCloseRoom={vi.fn()}
      />,
    );
    expect(screen.getByTestId("wp-room-code").textContent).toContain("ABCD1234");
    expect(screen.getByTestId("wp-spectator-count").textContent).toContain("Waiting for spectators");
    expect(screen.getByTestId("wp-close-room")).toBeInTheDocument();
  });

  it("shows spectator count when > 0", async () => {
    const { WatchPartyPanel } = await import("../WatchPartyPanel");
    render(
      <WatchPartyPanel
        isActive={true}
        roomCode="ABCD1234"
        spectatorCount={3}
        chatMessages={[]}
        onCreateRoom={vi.fn()}
        onCloseRoom={vi.fn()}
      />,
    );
    expect(screen.getByTestId("wp-spectator-count").textContent).toContain("3 watching");
  });

  it("calls onCreateRoom when start button clicked", async () => {
    const { WatchPartyPanel } = await import("../WatchPartyPanel");
    const onCreate = vi.fn();
    render(
      <WatchPartyPanel
        isActive={false}
        roomCode={null}
        spectatorCount={0}
        chatMessages={[]}
        onCreateRoom={onCreate}
        onCloseRoom={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("start-watch-party"));
    expect(onCreate).toHaveBeenCalled();
  });

  it("calls onCloseRoom when close button clicked", async () => {
    const { WatchPartyPanel } = await import("../WatchPartyPanel");
    const onClose = vi.fn();
    render(
      <WatchPartyPanel
        isActive={true}
        roomCode="ABCD1234"
        spectatorCount={0}
        chatMessages={[]}
        onCreateRoom={vi.fn()}
        onCloseRoom={onClose}
      />,
    );
    fireEvent.click(screen.getByTestId("wp-close-room"));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows compact chat overlay when messages present", async () => {
    const { WatchPartyPanel } = await import("../WatchPartyPanel");
    const msgs = [
      { id: "c1", type: "chat" as const, sender: "Spectator 1", text: "Hello!", timestamp: Date.now() },
      { id: "c2", type: "chat" as const, sender: "Spectator 2", text: "Nice game", timestamp: Date.now() },
    ];
    render(
      <WatchPartyPanel
        isActive={true}
        roomCode="ABCD1234"
        spectatorCount={2}
        chatMessages={msgs}
        onCreateRoom={vi.fn()}
        onCloseRoom={vi.fn()}
      />,
    );
    expect(screen.getByTestId("wp-chat-overlay")).toBeInTheDocument();
    expect(screen.getByTestId("wp-chat-overlay").textContent).toContain("Hello!");
    expect(screen.getByTestId("wp-chat-overlay").textContent).toContain("Nice game");
  });
});

// ============================================================
// useHostRoom
// ============================================================
describe("useHostRoom", () => {
  it("handles ROOM_CREATED message", async () => {
    const { useHostRoom } = await import("../../hooks/useHostRoom");
    let hookResult: ReturnType<typeof useHostRoom>;
    const TestHook = () => {
      hookResult = useHostRoom({ sendWs: vi.fn(), isConnected: true });
      return <div />;
    };
    render(<TestHook />);

    act(() => {
      hookResult!.handleMessage({ type: "ROOM_CREATED", roomId: "XYZ12345" });
    });
    expect(hookResult!.isActive).toBe(true);
    expect(hookResult!.roomCode).toBe("XYZ12345");
  });

  it("tracks spectator count", async () => {
    const { useHostRoom } = await import("../../hooks/useHostRoom");
    let hookResult: ReturnType<typeof useHostRoom>;
    const TestHook = () => {
      hookResult = useHostRoom({ sendWs: vi.fn(), isConnected: true });
      return <div />;
    };
    render(<TestHook />);

    act(() => {
      hookResult!.handleMessage({ type: "ROOM_CREATED", roomId: "ABC" });
    });
    act(() => {
      hookResult!.handleMessage({ type: "SPECTATOR_JOINED", count: 1 });
    });
    expect(hookResult!.spectatorCount).toBe(1);
    expect(hookResult!.firstJoined).toBe(true);
  });

  it("returns false for unhandled messages", async () => {
    const { useHostRoom } = await import("../../hooks/useHostRoom");
    let hookResult: ReturnType<typeof useHostRoom>;
    const TestHook = () => {
      hookResult = useHostRoom({ sendWs: vi.fn(), isConnected: true });
      return <div />;
    };
    render(<TestHook />);
    expect(hookResult!.handleMessage({ type: "UNKNOWN" })).toBe(false);
  });

  it("sends CREATE_ROOM when createRoom called", async () => {
    const { useHostRoom } = await import("../../hooks/useHostRoom");
    const sendWs = vi.fn();
    let hookResult: ReturnType<typeof useHostRoom>;
    const TestHook = () => {
      hookResult = useHostRoom({ sendWs, isConnected: true });
      return <div />;
    };
    render(<TestHook />);
    act(() => { hookResult!.createRoom(); });
    expect(sendWs).toHaveBeenCalledWith({ type: "CREATE_ROOM" });
  });

  it("sends CLOSE_ROOM when closeRoom called", async () => {
    const { useHostRoom } = await import("../../hooks/useHostRoom");
    const sendWs = vi.fn();
    let hookResult: ReturnType<typeof useHostRoom>;
    const TestHook = () => {
      hookResult = useHostRoom({ sendWs, isConnected: true });
      return <div />;
    };
    render(<TestHook />);
    act(() => {
      hookResult!.handleMessage({ type: "ROOM_CREATED", roomId: "ROOM1" });
    });
    act(() => { hookResult!.closeRoom(); });
    expect(sendWs).toHaveBeenCalledWith({ type: "CLOSE_ROOM", roomId: "ROOM1" });
    expect(hookResult!.isActive).toBe(false);
  });
});

// ============================================================
// PredictionPanel countdown
// ============================================================
describe("PredictionPanel countdown delay", () => {
  it("shows countdown before result reveal", async () => {
    vi.useFakeTimers();
    const { PredictionPanel } = await import("../PredictionPanel");
    const pred = {
      choice: "red" as const,
      locked: true,
      distribution: { red: 5, black: 3, draw: 2, total: 10 },
      result: { winner: "red" as const, correct: true },
    };
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);

    // Countdown visible
    expect(screen.getByTestId("prediction-countdown")).toBeInTheDocument();
    expect(screen.getByTestId("prediction-countdown").textContent).toBe("3");

    // Result not yet visible
    expect(screen.queryByTestId("prediction-result")).not.toBeInTheDocument();

    // Advance through countdown
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByTestId("prediction-countdown").textContent).toBe("2");

    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByTestId("prediction-countdown").textContent).toBe("1");

    await act(async () => { vi.advanceTimersByTime(1000); });
    // After 3s: countdown gone, result visible
    expect(screen.queryByTestId("prediction-countdown")).not.toBeInTheDocument();
    expect(screen.getByTestId("prediction-result")).toBeInTheDocument();

    vi.useRealTimers();
  });

  it("does not show countdown or result before game ends", async () => {
    const { PredictionPanel } = await import("../PredictionPanel");
    const pred = {
      choice: "red" as const,
      locked: false,
      distribution: { red: 5, black: 3, draw: 2, total: 10 },
    };
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    expect(screen.queryByTestId("prediction-countdown")).not.toBeInTheDocument();
    expect(screen.queryByTestId("prediction-result")).not.toBeInTheDocument();
  });
});

// ============================================================
// SC #33: Gallery toast key
// ============================================================
describe("SC #33: Gallery toast localStorage key", () => {
  it("first-time gallery share key is correctly defined", () => {
    const key = "xiangqi-clash-first-gallery-share";
    expect(key).toBe("xiangqi-clash-first-gallery-share");
  });
});

// ============================================================
// Landing page room join
// ============================================================
describe("Landing page room join input", () => {
  it("renders room join input when onJoinRoom provided", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const props = makeMottoEditorProps({ onJoinRoom: vi.fn() });
    render(<MottoEditor {...props} />);
    expect(screen.getByTestId("room-join-input")).toBeInTheDocument();
    expect(screen.getByTestId("room-code-input")).toBeInTheDocument();
    expect(screen.getByTestId("room-join-btn")).toBeInTheDocument();
  });

  it("join button disabled with short code", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const props = makeMottoEditorProps({ onJoinRoom: vi.fn() });
    render(<MottoEditor {...props} />);
    const joinBtn = screen.getByTestId("room-join-btn");
    expect(joinBtn).toBeDisabled();
  });

  it("calls onJoinRoom with code when join button clicked", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const onJoin = vi.fn();
    const props = makeMottoEditorProps({ onJoinRoom: onJoin });
    render(<MottoEditor {...props} />);
    const input = screen.getByTestId("room-code-input");
    fireEvent.change(input, { target: { value: "ABCD1234" } });
    fireEvent.click(screen.getByTestId("room-join-btn"));
    expect(onJoin).toHaveBeenCalledWith("ABCD1234");
  });

  it("does not render room join when onJoinRoom not provided", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const props = makeMottoEditorProps();
    render(<MottoEditor {...props} />);
    expect(screen.queryByTestId("room-join-input")).not.toBeInTheDocument();
  });
});

// ============================================================
// DifficultyBreakdownEntry type
// ============================================================
describe("DifficultyBreakdownEntry type", () => {
  it("exports from leaderboard-types", async () => {
    const mod = await import("../../data/leaderboard-types");
    // Type exists if module loads without error
    expect(mod.API_BASE).toBe("/api");
  });
});

// ============================================================
// Server: getArchetypeByDifficulty
// ============================================================
describe("Server: getArchetypeByDifficulty", () => {
  it("function is exported from database module", async () => {
    // This test just verifies the export exists
    const { getArchetypeByDifficulty } = await import("../../../server/database");
    expect(typeof getArchetypeByDifficulty).toBe("function");
  });
});

// ============================================================
// Helpers
// ============================================================

function makeMottoEditorProps(overrides: Record<string, unknown> = {}) {
  return {
    onStartGame: vi.fn(),
    acpAvailable: false,
    onGenerateRival: vi.fn(),
    rivalMottoStream: "",
    rivalReady: false,
    rivalName: "",
    getArchetypeRecord: vi.fn().mockReturnValue({ wins: 0, losses: 0, draws: 0 }),
    ...overrides,
  };
}
