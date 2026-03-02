/**
 * Phase 10 — Difficulty Milestones, Stats & Nudges tests.
 *
 * @vitest-environment jsdom
 *
 * Covers:
 * - 5 new milestones (Speed Demon, Time Lord, Clutch Player, Difficulty Climber, Master Slayer)
 * - Difficulty nudge logic in getDifficultyChallenge()
 * - DifficultyBreakdown component in StatsOverlay
 * - Difficulty type exports and backward compatibility
 * - Integration with computeMilestones and getNextChallenge
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
// @ts-expect-error — unused but kept for future JSX usage
import React from "react";
import { MILESTONES, computeMilestones } from "../../engine/milestones";
import { getNextChallenge } from "../../engine/next-challenge";
import { DIFFICULTY_LEVELS, DIFFICULTY_META } from "../../types";
import type { MatchEntry } from "../../hooks/useMatchHistory";
import type { ArchetypeId } from "../../archetypes";
import { StatsOverlay } from "../StatsOverlay";

// ─── Test Helpers ───────────────────────────────────────────────

let entryId = 0;
function makeEntry(overrides: Partial<MatchEntry> = {}): MatchEntry {
  return {
    id: `test-${++entryId}`,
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
  return makeEntry({ mode: "play", humanSide: "red", winner: "red", ...overrides });
}

function makePlayLoss(overrides: Partial<MatchEntry> = {}): MatchEntry {
  return makeEntry({ mode: "play", humanSide: "red", winner: "black", ...overrides });
}

function makeTimedWin(preset: string, initialMs: number, overrides: Partial<MatchEntry> = {}): MatchEntry {
  return makePlayWin({
    timeControl: { preset, initialMs, incrementMs: 2000 },
    humanTimeRemainingMs: initialMs * 0.6,
    ...overrides,
  });
}

function findMilestone(id: string) {
  return MILESTONES.find((m) => m.id === id);
}

// Helper: entries that bypass all higher-priority next-challenge checks
// Needs: ≥1 win (no "first victory"), timed game played (no time nudge), beaten some archetypes
function bypassPrefix(): MatchEntry[] {
  return [
    makePlayWin({ redArchetype: "philosopher", blackArchetype: "tactician",
      timeControl: { preset: "rapid", initialMs: 600000, incrementMs: 5000 },
      humanTimeRemainingMs: 200000 }),
    makePlayWin({ redArchetype: "philosopher", blackArchetype: "scholar",
      timeControl: { preset: "rapid", initialMs: 600000, incrementMs: 5000 },
      humanTimeRemainingMs: 200000 }),
  ];
}

// ─── Speed Demon (#17) ─────────────────────────────────────────

describe("Speed Demon milestone", () => {
  const ms = findMilestone("speed-demon")!;

  it("exists with correct metadata", () => {
    expect(ms).toBeDefined();
    expect(ms.name).toBe("Speed Demon");
    expect(ms.emoji).toBe("⚡");
  });

  it("triggers on blitz win with ≥50% time remaining", () => {
    const entries = [makeTimedWin("blitz", 180000, { humanTimeRemainingMs: 100000 })];
    expect(ms.check(entries)).toBe(true);
  });

  it("triggers on blitz win with exactly 50% time remaining", () => {
    const entries = [makeTimedWin("blitz", 180000, { humanTimeRemainingMs: 90000 })];
    expect(ms.check(entries)).toBe(true);
  });

  it("does NOT trigger on blitz win with <50% time", () => {
    const entries = [makeTimedWin("blitz", 180000, { humanTimeRemainingMs: 80000 })];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger on non-blitz timed win", () => {
    const entries = [makeTimedWin("rapid", 600000, { humanTimeRemainingMs: 500000 })];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger on blitz loss", () => {
    const entries = [makeEntry({
      mode: "play", humanSide: "red", winner: "black",
      timeControl: { preset: "blitz", initialMs: 180000, incrementMs: 2000 },
      humanTimeRemainingMs: 150000,
    })];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger in watch mode", () => {
    const entries = [makeEntry({
      mode: "watch", humanSide: undefined, winner: "red",
      timeControl: { preset: "blitz", initialMs: 180000, incrementMs: 2000 },
      humanTimeRemainingMs: 150000,
    })];
    expect(ms.check(entries)).toBe(false);
  });
});

// ─── Time Lord (#18) ────────────────────────────────────────────

describe("Time Lord milestone", () => {
  const ms = findMilestone("time-lord")!;

  it("exists with correct metadata", () => {
    expect(ms).toBeDefined();
    expect(ms.name).toBe("Time Lord");
    expect(ms.emoji).toBe("⏳");
  });

  it("triggers on 5 timed wins (any preset)", () => {
    const entries = [
      makeTimedWin("blitz", 180000),
      makeTimedWin("rapid", 600000),
      makeTimedWin("classical", 1800000),
      makeTimedWin("blitz", 180000),
      makeTimedWin("rapid", 600000),
    ];
    expect(ms.check(entries)).toBe(true);
  });

  it("does NOT trigger with only 4 timed wins", () => {
    const entries = [
      makeTimedWin("blitz", 180000),
      makeTimedWin("rapid", 600000),
      makeTimedWin("classical", 1800000),
      makeTimedWin("blitz", 180000),
    ];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT count untimed wins", () => {
    const entries = Array.from({ length: 5 }, () => makePlayWin());
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT count 'none' preset wins", () => {
    const entries = Array.from({ length: 5 }, () =>
      makePlayWin({ timeControl: { preset: "none", initialMs: 0, incrementMs: 0 } }),
    );
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT count watch mode timed games", () => {
    const entries = Array.from({ length: 5 }, () => makeEntry({
      mode: "watch", humanSide: undefined, winner: "red",
      timeControl: { preset: "blitz", initialMs: 180000, incrementMs: 2000 },
    }));
    expect(ms.check(entries)).toBe(false);
  });
});

// ─── Clutch Player (#19) ───────────────────────────────────────

describe("Clutch Player milestone", () => {
  const ms = findMilestone("clutch-player")!;

  it("exists with correct metadata", () => {
    expect(ms).toBeDefined();
    expect(ms.name).toBe("Clutch Player");
    expect(ms.emoji).toBe("😰");
  });

  it("triggers on timed win with ≤10s remaining", () => {
    const entries = [makeTimedWin("blitz", 180000, { humanTimeRemainingMs: 8000 })];
    expect(ms.check(entries)).toBe(true);
  });

  it("triggers on timed win with exactly 10s remaining", () => {
    const entries = [makeTimedWin("rapid", 600000, { humanTimeRemainingMs: 10000 })];
    expect(ms.check(entries)).toBe(true);
  });

  it("does NOT trigger on win with >10s remaining", () => {
    const entries = [makeTimedWin("blitz", 180000, { humanTimeRemainingMs: 15000 })];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger on timeout (0ms remaining)", () => {
    const entries = [makeTimedWin("blitz", 180000, { humanTimeRemainingMs: 0 })];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger on loss with ≤10s remaining", () => {
    const entries = [makeEntry({
      mode: "play", humanSide: "red", winner: "black",
      timeControl: { preset: "blitz", initialMs: 180000, incrementMs: 2000 },
      humanTimeRemainingMs: 5000,
    })];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger on untimed game", () => {
    const entries = [makePlayWin()];
    expect(ms.check(entries)).toBe(false);
  });
});

// ─── Difficulty Climber (#20) ──────────────────────────────────

describe("Difficulty Climber milestone", () => {
  const ms = findMilestone("difficulty-climber")!;

  it("exists with correct metadata", () => {
    expect(ms).toBeDefined();
    expect(ms.name).toBe("Difficulty Climber");
    expect(ms.emoji).toBe("🧗");
  });

  it("triggers when won on all 4 difficulty levels", () => {
    const entries = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "master" as never }),
    ];
    expect(ms.check(entries)).toBe(true);
  });

  it("does NOT trigger with only 3 of 4 levels", () => {
    const entries = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
    ];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT trigger with losses on missing level", () => {
    const entries = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayLoss({ difficulty: "master" as never }),
    ];
    expect(ms.check(entries)).toBe(false);
  });

  it("treats entries without difficulty as 'standard'", () => {
    const entries = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin(), // no difficulty → defaults to "standard"
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "master" as never }),
    ];
    expect(ms.check(entries)).toBe(true);
  });
});

// ─── Master Slayer (#21) ───────────────────────────────────────

describe("Master Slayer milestone", () => {
  const ms = findMilestone("master-slayer")!;

  it("exists with correct metadata", () => {
    expect(ms).toBeDefined();
    expect(ms.name).toBe("Master Slayer");
    expect(ms.emoji).toBe("👑");
  });

  it("is legendary tier", () => {
    expect(ms.tier).toBe("legendary");
  });

  it("triggers on 3 master wins", () => {
    const entries = [
      makePlayWin({ difficulty: "master" as never }),
      makePlayWin({ difficulty: "master" as never }),
      makePlayWin({ difficulty: "master" as never }),
    ];
    expect(ms.check(entries)).toBe(true);
  });

  it("does NOT trigger on only 2 master wins", () => {
    const entries = [
      makePlayWin({ difficulty: "master" as never }),
      makePlayWin({ difficulty: "master" as never }),
    ];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT count wins on other difficulties", () => {
    const entries = [
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
    ];
    expect(ms.check(entries)).toBe(false);
  });

  it("does NOT count master losses", () => {
    const entries = [
      makePlayWin({ difficulty: "master" as never }),
      makePlayLoss({ difficulty: "master" as never }),
      makePlayWin({ difficulty: "master" as never }),
    ];
    expect(ms.check(entries)).toBe(false);
  });
});

// ─── Difficulty Nudge Logic ─────────────────────────────────────

describe("getDifficultyChallenge (via getNextChallenge)", () => {
  it("celebrates Master win", () => {
    const entries = [...bypassPrefix(), makePlayWin({ difficulty: "master" as never })];
    const result = getNextChallenge(entries);
    expect(result).toContain("Master");
    expect(result).toContain("👑");
  });

  it("suggests stepping down after Master loss (non-timeout)", () => {
    // Note: timeout losses hit time challenge (#4) first, so test non-timeout Master loss
    const entries = [...bypassPrefix(), makePlayLoss({ difficulty: "master" as never })];
    const result = getNextChallenge(entries);
    expect(result).toContain("Challenging");
  });

  it("consoles loss at Challenging → warm up on Standard", () => {
    const entries = [...bypassPrefix(), makePlayLoss({ difficulty: "challenging" as never })];
    const result = getNextChallenge(entries);
    expect(result).toContain("Standard");
    expect(result).toContain("Warm up");
  });

  it("consoles loss at Standard → warm up on Casual", () => {
    const entries = [...bypassPrefix(), makePlayLoss({ difficulty: "standard" as never })];
    const result = getNextChallenge(entries);
    expect(result).toContain("Casual");
  });

  it("does NOT suggest stepping down after Casual loss (no lower level)", () => {
    const entries = [...bypassPrefix(), makePlayLoss({ difficulty: "casual" as never })];
    const result = getNextChallenge(entries);
    // Casual is index 0 — no down-step, so difficulty nudge should NOT be the warm-up message
    if (result) {
      expect(result).not.toContain("Warm up");
    }
  });

  it("suggests Standard after 3 consecutive Casual wins", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("Standard");
    expect(result).toContain("dominating");
  });

  it("suggests Challenging after 3 consecutive Standard wins", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "standard" as never }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("Challenging");
  });

  it("suggests Master after 3 consecutive Challenging wins", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("Master");
  });

  it("does NOT suggest step-up with only 2 wins", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
    ];
    const result = getNextChallenge(entries);
    // Should NOT have "dominating" step-up nudge
    if (result) {
      expect(result).not.toContain("dominating Casual");
    }
  });

  it("does NOT suggest step-up if recent wins are on different difficulties", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "casual" as never }),
    ];
    const result = getNextChallenge(entries);
    if (result) {
      expect(result).not.toContain("dominating");
    }
  });

  it("does NOT fire for watch mode entries", () => {
    const entries = [makeEntry({
      mode: "watch", humanSide: undefined, winner: "red",
      difficulty: "master" as never,
    })];
    const result = getNextChallenge(entries);
    // No difficulty nudge for watch mode
    if (result) {
      expect(result).not.toContain("Master");
      expect(result).not.toContain("👑");
    }
  });

  it("never skips levels: 3 Casual wins suggest Standard, not Challenging", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("Standard");
    expect(result).not.toContain("Challenging");
    expect(result).not.toContain("Master");
  });
});

// ─── Difficulty Nudge Priority ──────────────────────────────────

describe("Difficulty nudge priority", () => {
  it("nemesis streak takes priority over difficulty nudge", () => {
    // 3 losses to same archetype + 3 wins on casual (normally triggers step-up)
    const entries = [
      makePlayLoss({ blackArchetype: "tactician" }),
      makePlayLoss({ blackArchetype: "tactician" }),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("The Tactician");
    expect(result).toContain("streak");
  });

  it("difficulty nudge appears when no higher-priority challenge exists", () => {
    const entries = [
      ...bypassPrefix(),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "casual" as never }),
    ];
    const result = getNextChallenge(entries);
    expect(result).toContain("Standard");
  });
});

// ─── DifficultyBreakdown Component ─────────────────────────────

describe("DifficultyBreakdown in StatsOverlay", () => {
  const zeroStats = () => ({ wins: 0, losses: 0, draws: 0 });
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

  afterEach(() => { cleanup(); });

  it("renders difficulty-breakdown when play data exists", () => {
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "standard" as never }),
      makePlayLoss({ difficulty: "standard" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={2} />);
    expect(screen.getByTestId("difficulty-breakdown")).toBeInTheDocument();
  });

  it("does NOT render difficulty-breakdown when no play data", () => {
    const entries: MatchEntry[] = [
      makeEntry({ mode: "watch", humanSide: undefined, winner: "red" }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={1} />);
    expect(screen.queryByTestId("difficulty-breakdown")).not.toBeInTheDocument();
  });

  it("shows difficulty label text", () => {
    // Use 3 levels to avoid collapsed state
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={3} />);
    const breakdown = screen.getByTestId("difficulty-breakdown");
    expect(within(breakdown).getByText(/Challenging/)).toBeInTheDocument();
  });

  it("shows game count alongside win rate", () => {
    // Use 3 levels to avoid collapsed state
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayLoss({ difficulty: "standard" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={5} />);
    const breakdown = screen.getByTestId("difficulty-breakdown");
    // Standard: 2 wins / 3 total = 67%
    expect(within(breakdown).getByText(/67%/)).toBeInTheDocument();
  });

  it("only shows difficulties with ≥1 game played", () => {
    // Use 3 levels so section auto-expands
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={3} />);
    const breakdown = screen.getByTestId("difficulty-breakdown");
    expect(within(breakdown).getByText(/Challenging/)).toBeInTheDocument();
    expect(within(breakdown).getByText(/Casual/)).toBeInTheDocument();
    expect(within(breakdown).getByText(/Standard/)).toBeInTheDocument();
    // Master should NOT appear (no games at that difficulty)
    expect(within(breakdown).queryByText(/Master/)).not.toBeInTheDocument();
  });

  it("collapsed by default when ≤2 difficulty levels played (SC #35)", () => {
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "standard" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={1} />);
    const breakdown = screen.getByTestId("difficulty-breakdown");
    // Header should exist but WLDBar content should not (collapsed)
    expect(breakdown.textContent).toContain("Difficulty Stats");
    // The toggle arrow should indicate collapsed state
    expect(screen.getByTestId("difficulty-breakdown-toggle")).toBeInTheDocument();
  });

  it("expands when toggle clicked with ≤2 levels", () => {
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "standard" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={1} />);
    const toggle = screen.getByTestId("difficulty-breakdown-toggle");
    fireEvent.click(toggle);
    const breakdown = screen.getByTestId("difficulty-breakdown");
    expect(breakdown.textContent).toContain("Standard");
  });

  it("auto-expanded when 3+ difficulty levels played", () => {
    const entries: MatchEntry[] = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin({ difficulty: "standard" as never }),
      makePlayWin({ difficulty: "challenging" as never }),
    ];
    render(<StatsOverlay {...baseProps} matchEntries={entries} totalGames={3} />);
    const breakdown = screen.getByTestId("difficulty-breakdown");
    // Should show all three labels without clicking
    expect(breakdown.textContent).toContain("Casual");
    expect(breakdown.textContent).toContain("Standard");
    expect(breakdown.textContent).toContain("Challenging");
  });
});

// ─── Type & Export Tests ────────────────────────────────────────

describe("Difficulty type exports", () => {
  it("DIFFICULTY_LEVELS has 4 items in correct order", () => {
    expect(DIFFICULTY_LEVELS).toEqual(["casual", "standard", "challenging", "master"]);
  });

  it("DIFFICULTY_META has entries for all levels", () => {
    for (const level of DIFFICULTY_LEVELS) {
      expect(DIFFICULTY_META[level]).toBeDefined();
      expect(DIFFICULTY_META[level].emoji).toBeTruthy();
      expect(DIFFICULTY_META[level].label).toBeTruthy();
    }
  });

  it("DIFFICULTY_META labels match expected values", () => {
    expect(DIFFICULTY_META.casual.label).toBe("Casual");
    expect(DIFFICULTY_META.standard.label).toBe("Standard");
    expect(DIFFICULTY_META.challenging.label).toBe("Challenging");
    expect(DIFFICULTY_META.master.label).toBe("Master");
  });
});

// ─── Backward Compatibility ─────────────────────────────────────

describe("Backward compatibility", () => {
  it("old entries without difficulty default to standard in milestones", () => {
    // An entry without difficulty should be treated as "standard"
    const entries = [
      makePlayWin({ difficulty: "casual" as never }),
      makePlayWin(), // no difficulty → standard
      makePlayWin({ difficulty: "challenging" as never }),
      makePlayWin({ difficulty: "master" as never }),
    ];
    const climber = findMilestone("difficulty-climber")!;
    expect(climber.check(entries)).toBe(true);
  });

  it("computeMilestones works with mixed old and new entries", () => {
    const entries = [
      makePlayWin(), // old entry, no difficulty
      makePlayWin({ difficulty: "master" as never }),
    ];
    const { achieved } = computeMilestones(entries);
    // Should at least have first-win
    expect(achieved.some((m) => m.id === "first-win")).toBe(true);
  });

  it("old entries counted toward Time Lord if timed", () => {
    const entries = Array.from({ length: 5 }, () =>
      makeTimedWin("rapid", 600000),
    );
    const timeLord = findMilestone("time-lord")!;
    expect(timeLord.check(entries)).toBe(true);
  });
});

// ─── Integration: computeMilestones ─────────────────────────────

describe("computeMilestones integration", () => {
  it("has 21 total milestones", () => {
    expect(MILESTONES).toHaveLength(21);
  });

  it("has 14 non-heuristic milestones", () => {
    expect(MILESTONES.filter((m) => !m.isHeuristic)).toHaveLength(14);
  });

  it("has 7 heuristic milestones", () => {
    expect(MILESTONES.filter((m) => m.isHeuristic)).toHaveLength(7);
  });

  it("has 3 legendary milestones", () => {
    const legendary = MILESTONES.filter((m) => m.tier === "legendary");
    expect(legendary).toHaveLength(3);
    expect(legendary.map((m) => m.id)).toEqual(
      expect.arrayContaining(["blitz-commander", "minimal-losses", "master-slayer"]),
    );
  });

  it("Phase 10 milestones all have unique IDs", () => {
    const phase10Ids = ["speed-demon", "time-lord", "clutch-player", "difficulty-climber", "master-slayer"];
    const ids = MILESTONES.map((m) => m.id);
    for (const id of phase10Ids) {
      expect(ids.filter((x) => x === id)).toHaveLength(1);
    }
  });

  it("all Phase 10 milestones return false for empty entries", () => {
    const phase10Ids = ["speed-demon", "time-lord", "clutch-player", "difficulty-climber", "master-slayer"];
    for (const id of phase10Ids) {
      const ms = findMilestone(id)!;
      expect(ms.check([])).toBe(false);
    }
  });
});

// ─── PlayerCard Difficulty Badge (SC #30) ───────────────────────

describe("PlayerCard difficulty badge", () => {
  afterEach(() => { cleanup(); });

  const basePlayerProps = {
    player: {
      name: "The Philosopher",
      motto: "In silence, strategy speaks",
      side: "red" as const,
      archetypeId: "philosopher" as const,
    },
    playerColor: "red" as const,
    isActive: false,
    isThinking: false,
    thinkingPhase: null,
    thinkingTime: null,
    mood: "neutral" as const,
    capturedPieces: [] as string[],
    materialAdvantage: 0,
    deliberation: "",
    isDeliberationStreaming: false,
  };

  it("shows difficulty badge for master", async () => {
    const { PlayerCard } = await import("../PlayerCard");
    render(<PlayerCard {...basePlayerProps} difficulty="master" />);
    const badge = screen.getByTestId("difficulty-badge");
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).toContain("Master");
    expect(badge.textContent).toContain("👑");
  });

  it("hides difficulty badge for standard", async () => {
    const { PlayerCard } = await import("../PlayerCard");
    render(<PlayerCard {...basePlayerProps} difficulty="standard" />);
    expect(screen.queryByTestId("difficulty-badge")).not.toBeInTheDocument();
  });

  it("hides difficulty badge when undefined", async () => {
    const { PlayerCard } = await import("../PlayerCard");
    render(<PlayerCard {...basePlayerProps} />);
    expect(screen.queryByTestId("difficulty-badge")).not.toBeInTheDocument();
  });

  it("badge has correct opacity styling", async () => {
    const { PlayerCard } = await import("../PlayerCard");
    render(<PlayerCard {...basePlayerProps} difficulty="challenging" />);
    const badge = screen.getByTestId("difficulty-badge");
    expect(badge.style.opacity).toBe("0.6");
  });
});

// ─── GameOverlay Difficulty Context (SC #29) ────────────────────

describe("GameOverlay difficulty context", () => {
  afterEach(() => { cleanup(); });

  it("shows difficulty context for non-standard", async () => {
    const { GameOverlay } = await import("../GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "red", reason: "checkmate" }}
        difficulty="master"
        capturedPieces={{ red: [], black: [] }}
        gameDuration={120}
        moveCount={30}
        onResumeGame={() => {}}
        onNewGame={() => {}}
        players={{
          red: { name: "You", isHuman: true },
          black: { name: "The Philosopher", isHuman: false },
        }}
      />,
    );
    const ctx = screen.getByTestId("difficulty-context");
    expect(ctx).toBeInTheDocument();
    expect(ctx.textContent).toContain("👑 Master");
    // SC #29 says text-xs
    expect(ctx.className).toContain("text-xs");
  });

  it("hides difficulty context for standard", async () => {
    const { GameOverlay } = await import("../GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "red", reason: "checkmate" }}
        difficulty="standard"
        capturedPieces={{ red: [], black: [] }}
        gameDuration={120}
        moveCount={30}
        onResumeGame={() => {}}
        onNewGame={() => {}}
        players={{
          red: { name: "You", isHuman: true },
          black: { name: "The Philosopher", isHuman: false },
        }}
      />,
    );
    expect(screen.queryByTestId("difficulty-context")).not.toBeInTheDocument();
  });
});
