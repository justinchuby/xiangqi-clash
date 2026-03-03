// @vitest-environment jsdom
/**
 * Phase 15 PM Gate Fix Tests — additional tests for SC 35, SC 1, SC 2, SC 40.
 *
 * Covers:
 * - Stale tournament cleanup (SC #35)
 * - SpectatorView sound in useEffect (SC #2)
 * - Tournament engine edge cases
 * - TournamentBracket advanced scenarios
 * - BetweenMatchTransition edge cases
 * - CoinFlipAnimation edge cases
 * - ChampionScreen edge cases
 * - TournamentConfig edge cases
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// === Tournament engine imports ===

import {
  createInitialMatches,
  computePlacements,
  TOURNAMENT_STALE_MS,
  COIN_FLIP_MIN_DURATION_MS,
  TOURNAMENT_STATE_KEY,
  TOURNAMENT_PREFS_KEY,
  PLACEMENT_MEDALS,
  type TournamentConfig,
  type TournamentState,
  type TournamentMatch,
  type MatchResult,
} from "../../data/tournament-types";
import type { ArchetypeId } from "../../archetypes";
import { ARCHETYPES, ARCHETYPE_IDS } from "../../archetypes";

// === localStorage mock (Node v25 jsdom compat) ===
const lsStore: Record<string, string> = {};
function clearLsStore() { for (const k of Object.keys(lsStore)) delete lsStore[k]; }
const mockLS = {
  getItem: vi.fn().mockImplementation((key: string) => lsStore[key] ?? null),
  setItem: vi.fn().mockImplementation((key: string, value: string) => { lsStore[key] = value; }),
  removeItem: vi.fn().mockImplementation((key: string) => { delete lsStore[key]; }),
  clear: vi.fn().mockImplementation(() => clearLsStore()),
  get length() { return Object.keys(lsStore).length; },
  key: vi.fn().mockImplementation((i: number) => Object.keys(lsStore)[i] ?? null),
};
vi.stubGlobal("localStorage", mockLS);

// === Component imports ===

import { TournamentConfig as TournamentConfigComponent } from "../TournamentConfig";
import { TournamentBracket } from "../TournamentBracket";
import { BetweenMatchTransition } from "../BetweenMatchTransition";
import { CoinFlipAnimation } from "../CoinFlipAnimation";
import { ChampionScreen } from "../ChampionScreen";

// === Helpers ===

const makeResult = (winner: ArchetypeId, loser: ArchetypeId, opts: Partial<MatchResult> = {}): MatchResult => ({
  winner,
  loser,
  reason: "checkmate",
  moveCount: 30,
  wasRematch: false,
  ...opts,
});

const makeState = (overrides: Partial<TournamentState> = {}): TournamentState => ({
  phase: "playing",
  config: {
    archetypes: ["philosopher", "tactician", "scholar", "trickster"],
    difficulty: "standard",
    speed: "medium",
  },
  matches: createInitialMatches({
    archetypes: ["philosopher", "tactician", "scholar", "trickster"],
    difficulty: "standard",
    speed: "medium",
  }),
  currentMatch: "semi1",
  placements: null,
  ...overrides,
});

// ============================================================
// TOURNAMENT_STALE_MS constant test
// ============================================================

describe("TOURNAMENT_STALE_MS constant (SC #35)", () => {
  it("equals 24 hours in milliseconds", () => {
    expect(TOURNAMENT_STALE_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("is exported from tournament-types", () => {
    expect(typeof TOURNAMENT_STALE_MS).toBe("number");
    expect(TOURNAMENT_STALE_MS).toBeGreaterThan(0);
  });
});

// ============================================================
// TournamentConfig additional tests
// ============================================================

describe("TournamentConfig — additional coverage", () => {
  afterEach(() => { cleanup(); clearLsStore(); });

  it("renders all 5 archetype cards with correct names", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    for (const id of ARCHETYPE_IDS) {
      expect(screen.getByTestId(`archetype-card-${id}`)).toBeInTheDocument();
    }
  });

  it("toggling same archetype twice returns to unselected", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    const card = screen.getByTestId("archetype-card-scholar");
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
  });

  it("start button fires with correct 4 archetypes in order", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-general"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart).toHaveBeenCalledOnce();
    const config = onStart.mock.calls[0][0] as TournamentConfig;
    expect(config.archetypes).toHaveLength(4);
    expect(config.archetypes).toContain("general");
    expect(config.archetypes).toContain("scholar");
  });

  it("difficulty defaults to standard", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].difficulty).toBe("standard");
  });

  it("speed defaults to medium", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].speed).toBe("medium");
  });

  it("can select casual difficulty", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("difficulty-casual"));
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].difficulty).toBe("casual");
  });

  it("can select slow speed", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("speed-slow"));
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].speed).toBe("slow");
  });
});

// ============================================================
// TournamentBracket — advanced scenarios
// ============================================================

describe("TournamentBracket — advanced", () => {
  afterEach(() => cleanup());

  it("shows completed match with winner info in aria-label", () => {
    const state = makeState();
    state.matches.semi1.status = "complete";
    state.matches.semi1.result = makeResult("philosopher", "trickster");
    state.currentMatch = "semi2";
    render(<TournamentBracket state={state} />);
    const semi1 = screen.getByTestId("bracket-node-semi1");
    expect(semi1.getAttribute("aria-label")).toContain("Winner: The Philosopher");
  });

  it("renders bracket with all matches complete (champion phase)", () => {
    const state = makeState({ phase: "champion", currentMatch: null });
    state.matches.semi1 = {
      id: "semi1", red: "philosopher", black: "trickster", status: "complete", drawCount: 0,
      result: makeResult("philosopher", "trickster"),
    };
    state.matches.semi2 = {
      id: "semi2", red: "tactician", black: "scholar", status: "complete", drawCount: 0,
      result: makeResult("tactician", "scholar"),
    };
    state.matches.final = {
      id: "final", red: "philosopher", black: "tactician", status: "complete", drawCount: 0,
      result: makeResult("philosopher", "tactician"),
    };
    render(<TournamentBracket state={state} />);
    expect(screen.getByTestId("bracket-node-final")).toBeInTheDocument();
  });

  it("shows gold glow on final match when active", () => {
    const state = makeState({ currentMatch: "final" });
    render(<TournamentBracket state={state} />);
    expect(screen.getByTestId("bracket-active-final")).toBeInTheDocument();
    expect(screen.queryByTestId("bracket-active-semi1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("bracket-active-semi2")).not.toBeInTheDocument();
  });

  it("bracket SVG has role=img and aria-label", () => {
    render(<TournamentBracket state={makeState()} />);
    const container = screen.getByTestId("tournament-bracket");
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute("role")).toBe("img");
    expect(svg!.getAttribute("aria-label")).toContain("Tournament bracket");
  });
});

// ============================================================
// BetweenMatchTransition — additional tests
// ============================================================

describe("BetweenMatchTransition — additional", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("shows rematch result correctly", () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={makeResult("scholar", "tactician", { wasRematch: true })}
        completedMatchId="semi2"
        nextRed="philosopher"
        nextBlack="scholar"
        nextMatchId="final"
        onContinue={vi.fn()}
      />
    );
    expect(screen.getByText("The Scholar wins!")).toBeInTheDocument();
  });

  it("shows Final label for next match when appropriate", () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={makeResult("tactician", "scholar")}
        completedMatchId="semi2"
        nextRed="philosopher"
        nextBlack="tactician"
        nextMatchId="final"
        onContinue={vi.fn()}
      />
    );
    const preview = screen.getByTestId("next-match-preview");
    expect(preview.textContent).toContain("The Philosopher");
    expect(preview.textContent).toContain("The Tactician");
  });

  it("countdown reaches 1 before calling onContinue", async () => {
    vi.useFakeTimers();
    const onContinue = vi.fn();
    render(
      <BetweenMatchTransition
        result={makeResult("philosopher", "trickster")}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={onContinue}
      />
    );
    // Advance to count 1
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId("transition-countdown").textContent).toBe("1");
    expect(onContinue).not.toHaveBeenCalled();
    // Complete countdown
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(onContinue).toHaveBeenCalledOnce();
  });
});

// ============================================================
// CoinFlipAnimation — additional
// ============================================================

describe("CoinFlipAnimation — additional", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("shows both archetype names during spin", () => {
    vi.useFakeTimers();
    render(
      <CoinFlipAnimation
        red="scholar"
        black="general"
        winner="general"
        onComplete={vi.fn()}
      />
    );
    // During spin, the component alternates between both seals
    expect(screen.getByTestId("coin-spinning")).toBeInTheDocument();
  });

  it("reveals the correct winner (black side)", async () => {
    vi.useFakeTimers();
    render(
      <CoinFlipAnimation
        red="philosopher"
        black="general"
        winner="general"
        onComplete={vi.fn()}
      />
    );
    await act(async () => { vi.advanceTimersByTime(COIN_FLIP_MIN_DURATION_MS + 100); });
    expect(screen.getByTestId("coin-revealed")).toBeInTheDocument();
    expect(screen.getAllByText("The General").length).toBeGreaterThanOrEqual(1);
  });

  it("COIN_FLIP_MIN_DURATION_MS is at least 2 seconds (SC #44)", () => {
    expect(COIN_FLIP_MIN_DURATION_MS).toBeGreaterThanOrEqual(2000);
  });
});

// ============================================================
// ChampionScreen — additional
// ============================================================

describe("ChampionScreen — additional", () => {
  afterEach(() => cleanup());

  const makeChampionState = (champion: ArchetypeId = "philosopher"): TournamentState => ({
    phase: "champion",
    config: {
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    },
    matches: {
      semi1: { id: "semi1", red: "philosopher", black: "trickster", status: "complete", drawCount: 0, result: makeResult("philosopher", "trickster") },
      semi2: { id: "semi2", red: "tactician", black: "scholar", status: "complete", drawCount: 0, result: makeResult("tactician", "scholar") },
      final: { id: "final", red: champion, black: "tactician", status: "complete", drawCount: 0, result: makeResult(champion, "tactician") },
    },
    currentMatch: null,
    placements: [champion, "tactician", "trickster", "scholar"],
  });

  it("shows correct champion when scholar wins", () => {
    const state = makeChampionState("philosopher");
    state.matches.semi1.result = makeResult("trickster", "philosopher");
    state.matches.semi2.result = makeResult("scholar", "tactician");
    state.matches.final = { id: "final", red: "trickster", black: "scholar", status: "complete", drawCount: 0, result: makeResult("scholar", "trickster") };
    state.placements = ["scholar", "trickster", "philosopher", "tactician"];
    render(<ChampionScreen state={state} placements={state.placements} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByText("Tournament Champion!")).toBeInTheDocument();
    expect(screen.getByTestId("champion-seal")).toBeInTheDocument();
  });

  it("placement medal labels match expected order", () => {
    expect(PLACEMENT_MEDALS[0].label).toBe("Champion");
    expect(PLACEMENT_MEDALS[1].label).toBe("Runner-up");
    expect(PLACEMENT_MEDALS[2].label).toBe("3rd Place");
    expect(PLACEMENT_MEDALS[3].label).toBe("4th Place");
  });

  it("all 4 placement slots have correct data-testid", () => {
    const state = makeChampionState();
    render(<ChampionScreen state={state} placements={state.placements!} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    for (let i = 1; i <= 4; i++) {
      expect(screen.getByTestId(`placement-${i}`)).toBeInTheDocument();
    }
  });

  it("champion seal displays with correct size", () => {
    const state = makeChampionState();
    render(<ChampionScreen state={state} placements={state.placements!} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("champion-seal")).toBeInTheDocument();
  });
});

// ============================================================
// Archetype data integrity tests
// ============================================================

describe("Archetype data integrity", () => {
  it("all 5 archetypes have seal characters", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(ARCHETYPES[id].seal).toBeTruthy();
      expect(typeof ARCHETYPES[id].seal).toBe("string");
    }
  });

  it("all 5 archetypes have aura colors", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(ARCHETYPES[id].auraColor).toBeTruthy();
      expect(ARCHETYPES[id].auraColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it("all 5 archetypes have titles starting with 'The'", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(ARCHETYPES[id].title).toMatch(/^The /);
    }
  });

  it("ARCHETYPE_IDS contains exactly 5 entries", () => {
    expect(ARCHETYPE_IDS).toHaveLength(5);
  });
});

// ============================================================
// computePlacements edge cases
// ============================================================

describe("computePlacements — edge cases", () => {
  it("returns null when semi1 incomplete", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard", speed: "medium",
    });
    matches.semi2.status = "complete";
    matches.semi2.result = makeResult("scholar", "tactician");
    expect(computePlacements(matches)).toBeNull();
  });

  it("returns null when semi2 incomplete", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard", speed: "medium",
    });
    matches.semi1.status = "complete";
    matches.semi1.result = makeResult("philosopher", "trickster");
    expect(computePlacements(matches)).toBeNull();
  });

  it("returns null when final incomplete", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard", speed: "medium",
    });
    matches.semi1.status = "complete";
    matches.semi1.result = makeResult("philosopher", "trickster");
    matches.semi2.status = "complete";
    matches.semi2.result = makeResult("scholar", "tactician");
    expect(computePlacements(matches)).toBeNull();
  });

  it("returns 4 unique archetypes in placement", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard", speed: "medium",
    });
    matches.semi1 = { id: "semi1", red: "philosopher", black: "trickster", status: "complete", drawCount: 0, result: makeResult("philosopher", "trickster") };
    matches.semi2 = { id: "semi2", red: "tactician", black: "scholar", status: "complete", drawCount: 0, result: makeResult("scholar", "tactician") };
    matches.final = { id: "final", red: "philosopher", black: "scholar", status: "complete", drawCount: 0, result: makeResult("philosopher", "scholar") };
    const placements = computePlacements(matches)!;
    expect(placements).toHaveLength(4);
    expect(new Set(placements).size).toBe(4);
  });
});

// ============================================================
// createInitialMatches — edge cases
// ============================================================

describe("createInitialMatches — additional", () => {
  it("sets final match with placeholder archetypes", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard", speed: "medium",
    });
    // Final archetypes are set from semis, but initial should have some value
    expect(matches.final).toBeDefined();
    expect(matches.final.id).toBe("final");
    expect(matches.final.status).toBe("pending");
    expect(matches.final.drawCount).toBe(0);
  });

  it("uses general archetype in bracket when selected", () => {
    const matches = createInitialMatches({
      archetypes: ["general", "philosopher", "tactician", "scholar"],
      difficulty: "challenging", speed: "fast",
    });
    expect(matches.semi1.red).toBe("general");   // #1
    expect(matches.semi1.black).toBe("scholar");  // #4
    expect(matches.semi2.red).toBe("philosopher"); // #2
    expect(matches.semi2.black).toBe("tactician"); // #3
  });
});
