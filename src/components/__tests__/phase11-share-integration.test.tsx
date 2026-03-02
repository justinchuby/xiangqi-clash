// @vitest-environment jsdom
/**
 * Phase 11 tests — Share Flow, Game Detail Overlay, Timeline Integration,
 * and Phase 10 carryovers (SC33, SC34).
 *
 * Tests:
 * - ShareButton 3-state machine (idle → copied → idle, idle → error → fallback)
 * - ShareButton variants (default, compact, icon)
 * - Clipboard API + fallback (SC37)
 * - GameOverlay share button integration
 * - GameDetailOverlay content + actions
 * - Stats timeline share icon + hasReplay gatekeeping
 * - DifficultySelector rgba tint (SC33)
 * - Difficulty Climber tooltip (SC34)
 */

import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { ShareButton } from "../ShareButton";
import { GameOverlay } from "../GameOverlay";
import { GameDetailOverlay } from "../GameDetailOverlay";
import { StatsOverlay } from "../StatsOverlay";
import { DifficultySelector } from "../DifficultySelector";
import type { MatchEntry } from "../../hooks/useMatchHistory";
import type { DifficultyLevel } from "../../difficulty";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// === Helpers ===

function makeEntry(overrides: Partial<MatchEntry> = {}): MatchEntry {
  return {
    id: `test-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    mode: "play",
    redArchetype: "philosopher",
    blackArchetype: "tactician",
    humanSide: "red",
    winner: "red",
    moveCount: 30,
    duration: 120,
    difficulty: "standard" as DifficultyLevel,
    ...overrides,
  };
}

function makeStatsOverlayProps(entries: MatchEntry[] = [], extra: Record<string, unknown> = {}) {
  return {
    isOpen: true,
    onClose: vi.fn(),
    profile: {
      name: "Test Player",
      gamesPlayed: entries.length,
      createdAt: Date.now(),
    },
    matchEntries: entries,
    getArchetypeRecord: () => ({ wins: 1, losses: 0, draws: 0 }),
    favoriteArchetype: "philosopher" as const,
    favoriteRival: null,
    totalGames: entries.length,
    ...extra,
  };
}

// === ShareButton Tests ===

describe("ShareButton", () => {
  it("renders default variant with 'Share Game' label", () => {
    render(<ShareButton url="https://example.com/#/replay/abc" />);
    expect(screen.getByTestId("share-button")).toHaveTextContent("📋 Share Game");
  });

  it("renders compact variant with 'Share' label", () => {
    render(<ShareButton url="https://example.com/#/replay/abc" variant="compact" />);
    expect(screen.getByTestId("share-button")).toHaveTextContent("📋 Share");
  });

  it("renders icon variant with clipboard emoji", () => {
    render(<ShareButton url="https://example.com/#/replay/abc" variant="icon" />);
    expect(screen.getByTestId("share-icon")).toHaveTextContent("📋");
  });

  it("copies to clipboard and shows 'Copied!' on success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-button"));
    });

    expect(writeText).toHaveBeenCalledWith("https://example.com/#/replay/abc");
    expect(screen.getByTestId("share-button")).toHaveTextContent("✅ Copied!");
  });

  it("reverts to idle after 2 seconds", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-button"));
    });
    expect(screen.getByTestId("share-button")).toHaveTextContent("✅ Copied!");

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.getByTestId("share-button")).toHaveTextContent("📋 Share Game");

    vi.useRealTimers();
  });

  it("shows fallback input on clipboard failure (SC37)", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("No permission"));
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-button"));
    });

    const fallback = screen.getByTestId("share-fallback");
    expect(fallback).toBeInTheDocument();
    const input = screen.getByTestId("share-fallback-input") as HTMLInputElement;
    expect(input.value).toBe("https://example.com/#/replay/abc");
    expect(input.readOnly).toBe(true);
  });

  it("dismisses fallback error on close button click", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("fail"));
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-button"));
    });
    expect(screen.getByTestId("share-fallback")).toBeInTheDocument();

    // Click dismiss button (✕)
    const dismissBtns = screen.getAllByText("✕");
    fireEvent.click(dismissBtns[0]);
    expect(screen.queryByTestId("share-fallback")).not.toBeInTheDocument();
  });

  it("compact variant shows fallback on failure", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("fail"));
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" variant="compact" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-button"));
    });

    expect(screen.getByTestId("share-fallback")).toBeInTheDocument();
    expect(screen.getByText("Copy link:")).toBeInTheDocument();
  });

  it("icon variant shows 'Copied!' check mark on success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" variant="icon" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-icon"));
    });

    expect(screen.getByTestId("share-icon")).toHaveTextContent("✅");
  });

  it("icon variant shows fallback on clipboard error", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("fail"));
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ShareButton url="https://example.com/#/replay/abc" variant="icon" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("share-icon"));
    });

    expect(screen.getByTestId("share-fallback")).toBeInTheDocument();
  });
});

// === GameOverlay Share Button ===

describe("GameOverlay — Share button", () => {
  const baseProps = {
    status: "game_over" as const,
    result: { winner: "red" as const, reason: "checkmate" as const },
    capturedPieces: { red: [] as string[], black: [] as string[] },
    gameDuration: 120,
    moveCount: 30,
    onResumeGame: vi.fn(),
    onNewGame: vi.fn(),
    onQuickRematch: vi.fn(),
    players: { red: { name: "Philosopher", isHuman: true }, black: { name: "Tactician" } },
  };

  it("renders Share Game button when replayUrl is provided", () => {
    render(<GameOverlay {...baseProps} replayUrl="https://example.com/#/replay/abc" />);
    expect(screen.getByTestId("share-button")).toHaveTextContent("📋 Share Game");
  });

  it("does NOT render Share Game button when replayUrl is absent", () => {
    render(<GameOverlay {...baseProps} />);
    expect(screen.queryByTestId("share-button")).not.toBeInTheDocument();
  });

  it("Share Game button is between action buttons and Next Challenge", () => {
    render(
      <GameOverlay {...baseProps} replayUrl="https://example.com/#/replay/abc" nextChallenge="Try Challenging!" />,
    );
    const shareBtn = screen.getByTestId("share-button");
    const nextChallenge = screen.getByText("Try Challenging!");
    // Share button appears before Next Challenge in DOM order
    expect(shareBtn.compareDocumentPosition(nextChallenge)).toBe(4); // FOLLOWING
  });

  it("paused overlay does NOT show share button", () => {
    render(<GameOverlay {...baseProps} status="paused" replayUrl="https://example.com/#/replay/abc" />);
    expect(screen.queryByTestId("share-button")).not.toBeInTheDocument();
  });
});

// === GameDetailOverlay Tests ===

describe("GameDetailOverlay", () => {
  const entry = makeEntry({
    redArchetype: "philosopher",
    blackArchetype: "tactician",
    difficulty: "challenging" as DifficultyLevel,
    humanSide: "red",
    winner: "red",
    moveCount: 34,
    duration: 263,
    highlights: {
      brilliantMoves: 2,
      blunders: 1,
      captureCount: 5,
      opponentCaptureCount: 3,
      biggestSwing: 145,
      longestCombo: 0,
      averageMoveQuality: "solid",
    },
  });

  it("renders with game metadata", () => {
    render(
      <GameDetailOverlay
        entry={entry}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId("game-detail-overlay")).toBeInTheDocument();
    // Difficulty context
    expect(screen.getByText(/Challenging/)).toBeInTheDocument();
    // Archetype names
    expect(screen.getByText("The Philosopher")).toBeInTheDocument();
    expect(screen.getByText("The Tactician")).toBeInTheDocument();
  });

  it("shows human side context (SC36)", () => {
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} />);
    expect(screen.getByTestId("human-context")).toHaveTextContent("You played as Red");
  });

  it("shows 'Watch mode' for spectator games (SC36)", () => {
    const watchEntry = makeEntry({ mode: "watch", humanSide: undefined });
    render(<GameDetailOverlay entry={watchEntry} onClose={vi.fn()} />);
    expect(screen.getByTestId("human-context")).toHaveTextContent("Watch mode");
  });

  it("shows game duration (SC36)", () => {
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} />);
    // 263 seconds = "4:23"
    expect(screen.getByTestId("human-context")).toHaveTextContent("4:23");
  });

  it("shows quality summary (brilliant + blunders + swing)", () => {
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} />);
    const summary = screen.getByTestId("quality-summary");
    expect(summary).toHaveTextContent("2 Brilliant");
    expect(summary).toHaveTextContent("1 Blunder");
    expect(summary).toHaveTextContent("+145cp");
  });

  it("shows Watch Replay button when callback provided", () => {
    const onWatch = vi.fn();
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} onWatchReplay={onWatch} />);
    const btn = screen.getByTestId("watch-replay-btn");
    expect(btn).toHaveTextContent("Watch Replay");
    fireEvent.click(btn);
    expect(onWatch).toHaveBeenCalled();
  });

  it("shows Share button when replayUrl provided", () => {
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} replayUrl="https://example.com/#/replay/abc" />);
    expect(screen.getByTestId("share-button")).toBeInTheDocument();
  });

  it("closes on Escape key", () => {
    const onClose = vi.fn();
    render(<GameDetailOverlay entry={entry} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("closes on click-outside", () => {
    const onClose = vi.fn();
    render(<GameDetailOverlay entry={entry} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("game-detail-overlay"));
    expect(onClose).toHaveBeenCalled();
  });

  it("close button works", () => {
    const onClose = vi.fn();
    render(<GameDetailOverlay entry={entry} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("game-detail-close"));
    expect(onClose).toHaveBeenCalled();
  });

  it("hides quality summary when no highlights", () => {
    const noHighlights = makeEntry({ highlights: undefined });
    render(<GameDetailOverlay entry={noHighlights} onClose={vi.fn()} />);
    expect(screen.queryByTestId("quality-summary")).not.toBeInTheDocument();
  });

  it("shows move count", () => {
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} />);
    expect(screen.getByText("34 moves")).toBeInTheDocument();
  });

  it("shows result text", () => {
    render(<GameDetailOverlay entry={entry} onClose={vi.fn()} />);
    expect(screen.getByText(/Red wins/)).toBeInTheDocument();
  });

  it("shows draw result correctly", () => {
    const drawEntry = makeEntry({ winner: "draw" });
    render(<GameDetailOverlay entry={drawEntry} onClose={vi.fn()} />);
    expect(screen.getByText(/Draw/)).toBeInTheDocument();
  });
});

// === Stats Timeline — hasReplay Integration ===

describe("Stats Timeline — hasReplay integration", () => {
  it("shows share icon on entries with hasReplay: true", () => {
    const entries = [
      makeEntry({ hasReplay: true }),
    ];
    const getReplayUrl = () => "https://example.com/#/replay/abc";
    render(<StatsOverlay {...makeStatsOverlayProps(entries, { getReplayUrl })} />);
    expect(screen.getByTestId("share-icon")).toBeInTheDocument();
  });

  it("does NOT show share icon on entries without hasReplay (P0: no phantom UI)", () => {
    const entries = [
      makeEntry({ hasReplay: false }),
      makeEntry({}), // no hasReplay field at all
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);
    expect(screen.queryByTestId("share-icon")).not.toBeInTheDocument();
  });

  it("pre-Phase 11 entries (no hasReplay) show no replay icon", () => {
    const oldEntries = [
      makeEntry({ hasReplay: undefined }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(oldEntries)} />);
    expect(screen.queryByTestId("share-icon")).not.toBeInTheDocument();
  });

  it("clicking entry with hasReplay opens game detail overlay", () => {
    const entries = [
      makeEntry({ hasReplay: true, redArchetype: "philosopher", blackArchetype: "tactician" }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);
    // Find the timeline entry — the entry row contains the result text
    const resultText = screen.getByText(/Red Win/);
    const entryRow = resultText.closest("[class*='rounded-lg']") as HTMLElement;
    fireEvent.click(entryRow);
    expect(screen.getByTestId("game-detail-overlay")).toBeInTheDocument();
  });

  it("clicking entry without hasReplay does NOT open overlay", () => {
    const entries = [
      makeEntry({ hasReplay: false }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);
    const resultText = screen.getByText(/Red Win/);
    const entryRow = resultText.closest("[class*='rounded-lg']") as HTMLElement;
    fireEvent.click(entryRow);
    expect(screen.queryByTestId("game-detail-overlay")).not.toBeInTheDocument();
  });

  it("game detail overlay Watch Replay triggers onWatchReplay", () => {
    const onWatchReplay = vi.fn();
    const entries = [
      makeEntry({ hasReplay: true }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries, { onWatchReplay })} />);

    // Click entry to open detail
    const resultText = screen.getByText(/Red Win/);
    const entryRow = resultText.closest("[class*='rounded-lg']") as HTMLElement;
    fireEvent.click(entryRow);

    // Click Watch Replay
    fireEvent.click(screen.getByTestId("watch-replay-btn"));
    expect(onWatchReplay).toHaveBeenCalled();
  });
});

// === DifficultySelector rgba tint (SC33) ===

describe("DifficultySelector — rgba tint (SC33)", () => {
  it("selected casual button has green rgba background tint", () => {
    render(<DifficultySelector value="casual" onChange={vi.fn()} />);
    const btn = screen.getByTestId("difficulty-casual");
    expect(btn.style.background).toBe("rgba(52, 211, 153, 0.08)");
  });

  it("selected standard button has red rgba background tint", () => {
    render(<DifficultySelector value="standard" onChange={vi.fn()} />);
    const btn = screen.getByTestId("difficulty-standard");
    expect(btn.style.background).toBe("rgba(239, 68, 68, 0.08)");
  });

  it("selected challenging button has orange rgba background tint", () => {
    render(<DifficultySelector value="challenging" onChange={vi.fn()} />);
    const btn = screen.getByTestId("difficulty-challenging");
    expect(btn.style.background).toBe("rgba(249, 115, 22, 0.08)");
  });

  it("selected master button has gold rgba background tint", () => {
    render(<DifficultySelector value="master" onChange={vi.fn()} />);
    const btn = screen.getByTestId("difficulty-master");
    expect(btn.style.background).toBe("rgba(255, 215, 0, 0.08)");
  });

  it("unselected buttons have no inline background", () => {
    render(<DifficultySelector value="standard" onChange={vi.fn()} />);
    const casualBtn = screen.getByTestId("difficulty-casual");
    expect(casualBtn.style.background).toBe("");
  });

  it("selected button has BOTH border and background", () => {
    render(<DifficultySelector value="master" onChange={vi.fn()} />);
    const btn = screen.getByTestId("difficulty-master");
    expect(btn.style.border).toContain("rgb(255, 215, 0)");
    expect(btn.style.background).toContain("rgba(255, 215, 0");
  });
});

// === Difficulty Climber Tooltip (SC34) ===

describe("Difficulty Climber tooltip (SC34)", () => {
  it("shows progress tooltip with all difficulties unchecked when no wins", () => {
    const entries: MatchEntry[] = [];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);

    // Find Difficulty Climber milestone card
    const climberEmoji = screen.getByText("🧗");
    const milestoneCard = climberEmoji.closest("div")!;
    expect(milestoneCard.title).toContain("⬜ Casual");
    expect(milestoneCard.title).toContain("⬜ Standard");
    expect(milestoneCard.title).toContain("⬜ Challenging");
    expect(milestoneCard.title).toContain("⬜ Master");
  });

  it("shows checked difficulties when player has won on them", () => {
    const entries = [
      makeEntry({ difficulty: "casual" as DifficultyLevel, winner: "red", humanSide: "red" }),
      makeEntry({ difficulty: "standard" as DifficultyLevel, winner: "red", humanSide: "red" }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);

    const climberEmoji = screen.getByText("🧗");
    const milestoneCard = climberEmoji.closest("div")!;
    expect(milestoneCard.title).toContain("✅ Casual");
    expect(milestoneCard.title).toContain("✅ Standard");
    expect(milestoneCard.title).toContain("⬜ Challenging");
    expect(milestoneCard.title).toContain("⬜ Master");
  });

  it("shows all checked when all difficulties won", () => {
    const entries = [
      makeEntry({ difficulty: "casual" as DifficultyLevel, winner: "red", humanSide: "red" }),
      makeEntry({ difficulty: "standard" as DifficultyLevel, winner: "red", humanSide: "red" }),
      makeEntry({ difficulty: "challenging" as DifficultyLevel, winner: "red", humanSide: "red" }),
      makeEntry({ difficulty: "master" as DifficultyLevel, winner: "red", humanSide: "red" }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);

    const climberEmoji = screen.getByText("🧗");
    const milestoneCard = climberEmoji.closest("div")!;
    expect(milestoneCard.title).toContain("✅ Casual");
    expect(milestoneCard.title).toContain("✅ Standard");
    expect(milestoneCard.title).toContain("✅ Challenging");
    expect(milestoneCard.title).toContain("✅ Master");
  });

  it("tooltip starts with 'Progress:'", () => {
    render(<StatsOverlay {...makeStatsOverlayProps([])} />);
    const climberEmoji = screen.getByText("🧗");
    const milestoneCard = climberEmoji.closest("div")!;
    expect(milestoneCard.title).toMatch(/^Progress:/);
  });

  it("losses do NOT count toward Climber progress", () => {
    const entries = [
      makeEntry({ difficulty: "casual" as DifficultyLevel, winner: "black", humanSide: "red" }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);

    const climberEmoji = screen.getByText("🧗");
    const milestoneCard = climberEmoji.closest("div")!;
    expect(milestoneCard.title).toContain("⬜ Casual");
  });

  it("watch mode games do NOT count toward Climber progress", () => {
    const entries = [
      makeEntry({ mode: "watch", difficulty: "master" as DifficultyLevel, winner: "red", humanSide: undefined }),
    ];
    render(<StatsOverlay {...makeStatsOverlayProps(entries)} />);

    const climberEmoji = screen.getByText("🧗");
    const milestoneCard = climberEmoji.closest("div")!;
    expect(milestoneCard.title).toContain("⬜ Master");
  });
});
