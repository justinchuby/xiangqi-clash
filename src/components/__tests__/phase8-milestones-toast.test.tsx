/**
 * Phase 8 — Heuristic Milestones + MilestoneToast tests.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { computeMilestones, MILESTONES } from "../../engine/milestones";
import type { MatchEntry, MatchEntryHighlights } from "../../hooks/useMatchHistory";
import type { ArchetypeId } from "../../archetypes";
import { MilestoneToast, useMilestoneToastQueue, type ToastItem } from "../MilestoneToast";
import { StatsOverlay } from "../StatsOverlay";
import type { ArchetypeWLD } from "../../hooks/useArchetypeStats";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// === Helpers ===

function makeHighlights(overrides: Partial<MatchEntryHighlights> = {}): MatchEntryHighlights {
  return {
    brilliantMoves: 0,
    blunders: 0,
    captureCount: 5,
    opponentCaptureCount: 3,
    biggestSwing: 100,
    longestCombo: 2,
    averageMoveQuality: "good",
    ...overrides,
  };
}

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

function makePlayWin(overrides: Partial<MatchEntry> = {}): MatchEntry {
  return makeEntry({
    mode: "play",
    humanSide: "red",
    winner: "red",
    ...overrides,
  });
}

// === Heuristic Milestone Definitions ===

describe("Heuristic Milestone definitions", () => {
  it("has 7 heuristic milestones", () => {
    const heuristic = MILESTONES.filter((m) => m.isHeuristic);
    expect(heuristic).toHaveLength(7);
  });

  it("has 3 legendary milestones", () => {
    const legendary = MILESTONES.filter((m) => m.tier === "legendary");
    expect(legendary).toHaveLength(3);
    expect(legendary.map((m) => m.id)).toEqual(
      expect.arrayContaining(["blitz-commander", "minimal-losses", "master-slayer"]),
    );
  });

  it("has 2 per-move milestones (first-spark, diamond-mind)", () => {
    const perMove = MILESTONES.filter((m) => m.toastTiming === "per-move");
    expect(perMove).toHaveLength(2);
    expect(perMove.map((m) => m.id)).toEqual(
      expect.arrayContaining(["first-spark", "diamond-mind"]),
    );
  });

  it("all heuristic milestones have isHeuristic=true", () => {
    const ids = [
      "first-spark", "diamond-mind", "flawless-victory",
      "the-long-game", "blitz-commander", "minimal-losses", "controlled-chaos",
    ];
    for (const id of ids) {
      const m = MILESTONES.find((ms) => ms.id === id);
      expect(m?.isHeuristic).toBe(true);
    }
  });
});

// === First Spark (#9) ===

describe("First Spark milestone", () => {
  it("achieved when any game has ≥1 brilliant move", () => {
    const entries = [makePlayWin({ highlights: makeHighlights({ brilliantMoves: 1 }) })];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "first-spark")).toBeDefined();
  });

  it("not achieved with 0 brilliant moves", () => {
    const entries = [makePlayWin({ highlights: makeHighlights({ brilliantMoves: 0 }) })];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "first-spark")).toBeDefined();
  });

  it("not counted from watch-mode games", () => {
    const entries = [
      makeEntry({ mode: "watch", highlights: makeHighlights({ brilliantMoves: 5 }) }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "first-spark")).toBeDefined();
  });
});

// === Diamond Mind (#10) ===

describe("Diamond Mind milestone", () => {
  it("achieved when lifetime brilliant ≥ 10", () => {
    const entries = Array.from({ length: 10 }, () =>
      makePlayWin({ highlights: makeHighlights({ brilliantMoves: 1 }) }),
    );
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "diamond-mind")).toBeDefined();
  });

  it("not achieved with only 9 lifetime brilliant", () => {
    const entries = Array.from({ length: 9 }, () =>
      makePlayWin({ highlights: makeHighlights({ brilliantMoves: 1 }) }),
    );
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "diamond-mind")).toBeDefined();
  });
});

// === Flawless Victory (#11) ===

describe("Flawless Victory milestone", () => {
  it("achieved with 0 blunders and a win", () => {
    const entries = [
      makePlayWin({ highlights: makeHighlights({ blunders: 0 }) }),
    ];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "flawless-victory")).toBeDefined();
  });

  it("not achieved with 1+ blunder", () => {
    const entries = [
      makePlayWin({ highlights: makeHighlights({ blunders: 1 }) }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "flawless-victory")).toBeDefined();
  });

  it("not achieved without a win", () => {
    const entries = [
      makeEntry({ winner: "black", humanSide: "red", highlights: makeHighlights({ blunders: 0 }) }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "flawless-victory")).toBeDefined();
  });
});

// === The Long Game (#12) ===

describe("The Long Game milestone", () => {
  it("achieved with 40+ moves vs philosopher", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "philosopher",
        humanSide: "red",
        moveCount: 45,
      }),
    ];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "the-long-game")).toBeDefined();
  });

  it("not achieved with 39 moves vs philosopher", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "philosopher",
        humanSide: "red",
        moveCount: 39,
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "the-long-game")).toBeDefined();
  });

  it("not achieved vs non-philosopher archetype", () => {
    const entries = [
      makePlayWin({ blackArchetype: "tactician", moveCount: 50 }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "the-long-game")).toBeDefined();
  });
});

// === Blitz Commander (#13) — LEGENDARY ===

describe("Blitz Commander milestone (LEGENDARY)", () => {
  it("achieved with <15 move win vs tactician", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "tactician",
        humanSide: "red",
        moveCount: 14,
      }),
    ];
    const { achieved } = computeMilestones(entries);
    const m = achieved.find((ms) => ms.id === "blitz-commander");
    expect(m).toBeDefined();
    expect(m?.tier).toBe("legendary");
  });

  it("not achieved with exactly 15 moves", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "tactician",
        humanSide: "red",
        moveCount: 15,
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "blitz-commander")).toBeDefined();
  });
});

// === Minimal Losses (#14) — LEGENDARY ===

describe("Minimal Losses milestone (LEGENDARY)", () => {
  it("achieved with ≤2 opponent captures vs scholar and win", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "scholar",
        humanSide: "red",
        highlights: makeHighlights({ opponentCaptureCount: 2 }),
      }),
    ];
    const { achieved } = computeMilestones(entries);
    const m = achieved.find((ms) => ms.id === "minimal-losses");
    expect(m).toBeDefined();
    expect(m?.tier).toBe("legendary");
  });

  it("not achieved with 3 opponent captures", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "scholar",
        humanSide: "red",
        highlights: makeHighlights({ opponentCaptureCount: 3 }),
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "minimal-losses")).toBeDefined();
  });

  it("not achieved without highlights", () => {
    const entries = [
      makePlayWin({ blackArchetype: "scholar", humanSide: "red" }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "minimal-losses")).toBeDefined();
  });
});

// === Controlled Chaos (#15) ===

describe("Controlled Chaos milestone", () => {
  it("achieved with 2+ blunders and win vs trickster", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "trickster",
        humanSide: "red",
        highlights: makeHighlights({ blunders: 3 }),
      }),
    ];
    const { achieved } = computeMilestones(entries);
    expect(achieved.find((m) => m.id === "controlled-chaos")).toBeDefined();
  });

  it("not achieved with 1 blunder", () => {
    const entries = [
      makePlayWin({
        blackArchetype: "trickster",
        humanSide: "red",
        highlights: makeHighlights({ blunders: 1 }),
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "controlled-chaos")).toBeDefined();
  });
});

// === MilestoneToast Component ===

describe("MilestoneToast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sampleItem: ToastItem = {
    emoji: "✨",
    name: "First Spark",
    description: "Play your first brilliant move",
  };

  it("renders nothing when queue is empty", () => {
    const { container } = render(
      <MilestoneToast queue={[]} onDismiss={vi.fn()} />,
    );
    expect(container.querySelector("[data-testid='milestone-toast']")).toBeNull();
  });

  it("renders toast when queue has item", () => {
    render(<MilestoneToast queue={[sampleItem]} onDismiss={vi.fn()} />);
    expect(screen.getByText("First Spark")).toBeInTheDocument();
    expect(screen.getByText("Play your first brilliant move")).toBeInTheDocument();
    expect(screen.getByText("✨")).toBeInTheDocument();
  });

  it("shows 'Milestone Unlocked' for normal tier", () => {
    render(<MilestoneToast queue={[sampleItem]} onDismiss={vi.fn()} />);
    expect(screen.getByText("Milestone Unlocked")).toBeInTheDocument();
  });

  it("shows '⭐ Legendary Milestone' for legendary tier", () => {
    const legendaryItem: ToastItem = {
      ...sampleItem,
      name: "Blitz Commander",
      tier: "legendary",
    };
    render(<MilestoneToast queue={[legendaryItem]} onDismiss={vi.fn()} />);
    expect(screen.getByText("⭐ Legendary Milestone")).toBeInTheDocument();
  });

  it("has pointer-events: none for non-blocking", () => {
    render(<MilestoneToast queue={[sampleItem]} onDismiss={vi.fn()} />);
    const el = screen.getByTestId("milestone-toast");
    expect(el.style.pointerEvents).toBe("none");
  });

  it("has aria-live=polite for accessibility", () => {
    render(<MilestoneToast queue={[sampleItem]} onDismiss={vi.fn()} />);
    const el = screen.getByTestId("milestone-toast");
    expect(el.getAttribute("aria-live")).toBe("polite");
  });

  it("calls onDismiss after full lifecycle (enter + hold + exit)", () => {
    const onDismiss = vi.fn();
    render(<MilestoneToast queue={[sampleItem]} onDismiss={onDismiss} />);

    // The component uses nested setTimeout: enter(300) → visible → hold(4000) → exiting → exit(500) → idle
    // Each timer fires the next, so we advance in stages
    act(() => { vi.advanceTimersByTime(300); }); // enter → visible
    act(() => { vi.advanceTimersByTime(4000); }); // hold → exiting
    act(() => { vi.advanceTimersByTime(500); }); // exit → idle + onDismiss

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

// === useMilestoneToastQueue Hook ===

describe("useMilestoneToastQueue", () => {
  function QueueHarness() {
    const { queue, enqueue, enqueueMany, dismiss } = useMilestoneToastQueue();
    return (
      <div>
        <span data-testid="count">{queue.length}</span>
        <button onClick={() => enqueue({ emoji: "✨", name: "A", description: "d" })}>add</button>
        <button onClick={() => enqueueMany([
          { emoji: "💎", name: "B", description: "d2" },
          { emoji: "🪷", name: "C", description: "d3" },
        ])}>addMany</button>
        <button onClick={dismiss}>dismiss</button>
        {queue.map((q, i) => (
          <span key={i} data-testid={`item-${i}`}>{q.name}</span>
        ))}
      </div>
    );
  }

  it("starts with empty queue", () => {
    render(<QueueHarness />);
    expect(screen.getByTestId("count").textContent).toBe("0");
  });

  it("enqueue adds single item", () => {
    render(<QueueHarness />);
    act(() => screen.getByText("add").click());
    expect(screen.getByTestId("count").textContent).toBe("1");
    expect(screen.getByTestId("item-0").textContent).toBe("A");
  });

  it("enqueueMany adds multiple items", () => {
    render(<QueueHarness />);
    act(() => screen.getByText("addMany").click());
    expect(screen.getByTestId("count").textContent).toBe("2");
    expect(screen.getByTestId("item-0").textContent).toBe("B");
    expect(screen.getByTestId("item-1").textContent).toBe("C");
  });

  it("dismiss removes first item", () => {
    render(<QueueHarness />);
    act(() => screen.getByText("addMany").click());
    act(() => screen.getByText("dismiss").click());
    expect(screen.getByTestId("count").textContent).toBe("1");
    expect(screen.getByTestId("item-0").textContent).toBe("C");
  });
});

// === StatsOverlay Legendary Tier Rendering ===

describe("StatsOverlay legendary rendering", () => {
  const zeroStats = (_id: ArchetypeId): ArchetypeWLD => ({ wins: 0, losses: 0, draws: 0 });

  it("renders ⭐ badge for legendary milestones when achieved", () => {
    // Create entries that achieve blitz-commander (vs tactician, <15 moves, win)
    const entries: MatchEntry[] = [
      makePlayWin({
        blackArchetype: "tactician",
        humanSide: "red",
        moveCount: 12,
      }),
    ];
    render(
      <StatsOverlay
        isOpen={true}
        onClose={vi.fn()}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={entries}
        getArchetypeRecord={zeroStats}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={1}
      />,
    );
    // Should render the ⭐ badge for legendary
    const stars = screen.getAllByText("⭐");
    expect(stars.length).toBeGreaterThanOrEqual(1);
  });

  it("renders (heuristic eval) text on heuristic milestone cards", () => {
    render(
      <StatsOverlay
        isOpen={true}
        onClose={vi.fn()}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={[]}
        getArchetypeRecord={zeroStats}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={0}
      />,
    );
    // Heuristic milestones should show "(heuristic eval)" text
    const evalTexts = screen.getAllByText("(heuristic eval)");
    expect(evalTexts).toHaveLength(7); // 7 heuristic milestones
  });
});

// === Watch Mode Toast Suppression ===

describe("Watch mode milestone suppression", () => {
  it("brilliant moves from watch mode don't count toward First Spark", () => {
    const entries = [
      makeEntry({
        mode: "watch",
        highlights: makeHighlights({ brilliantMoves: 5 }),
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "first-spark")).toBeDefined();
  });

  it("watch mode wins don't count toward Flawless Victory", () => {
    const entries = [
      makeEntry({
        mode: "watch",
        winner: "red",
        humanSide: undefined,
        highlights: makeHighlights({ blunders: 0 }),
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    expect(unachieved.find((m) => m.id === "flawless-victory")).toBeDefined();
  });
});

// === Edge Cases ===

describe("Milestone edge cases", () => {
  it("entries without highlights don't crash milestone checks", () => {
    const entries = [makePlayWin()]; // no highlights
    expect(() => computeMilestones(entries)).not.toThrow();
  });

  it("empty entries returns all milestones as unachieved", () => {
    const { achieved, unachieved } = computeMilestones([]);
    expect(achieved).toHaveLength(0);
    expect(unachieved).toHaveLength(21);
  });

  it("draw game doesn't trigger win-dependent milestones", () => {
    const entries = [
      makeEntry({
        winner: "draw",
        humanSide: "red",
        blackArchetype: "trickster",
        highlights: makeHighlights({ blunders: 5 }),
      }),
    ];
    const { unachieved } = computeMilestones(entries);
    // controlled-chaos requires a WIN
    expect(unachieved.find((m) => m.id === "controlled-chaos")).toBeDefined();
  });

  it("human playing black side works for archetype-specific milestones", () => {
    const entries = [
      makePlayWin({
        humanSide: "black",
        winner: "black",
        redArchetype: "philosopher",
        blackArchetype: "tactician",
        moveCount: 45,
      }),
    ];
    const { achieved } = computeMilestones(entries);
    // AI is red (philosopher), human is black — The Long Game checks AI archetype
    expect(achieved.find((m) => m.id === "the-long-game")).toBeDefined();
  });
});
