// @vitest-environment jsdom
/**
 * Phase 15 — Tournament Mode component + integration tests.
 *
 * Covers: tournament-types, TournamentConfig, TournamentBracket,
 * BetweenMatchTransition, CoinFlipAnimation, ChampionScreen,
 * TournamentView orchestration.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// Ensure localStorage works in test environment (Node v25 compat)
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

import {
  createInitialMatches,
  computePlacements,
  BRACKET_NODE_WIDTH,
  BRACKET_NODE_HEIGHT,
  TRANSITION_COUNTDOWN_STEPS,
  COIN_FLIP_MIN_DURATION_MS,
  CHAMPION_PARTICLE_COUNT,
  CHAMPION_ENTRANCE_DURATION,
  PLACEMENT_MEDALS,
  TOURNAMENT_PREFS_KEY,
  TOURNAMENT_STATE_KEY,
  type TournamentConfig,
  type TournamentState,
  type MatchResult,
} from "../../data/tournament-types";

import { TournamentConfig as TournamentConfigComponent } from "../TournamentConfig";
import { TournamentBracket } from "../TournamentBracket";
import { BetweenMatchTransition } from "../BetweenMatchTransition";
import { CoinFlipAnimation } from "../CoinFlipAnimation";
import { ChampionScreen } from "../ChampionScreen";
import { TournamentView } from "../TournamentView";
import type { ArchetypeId } from "../../archetypes";

// === Type + constant tests ===

describe("tournament-types", () => {
  it("constants have correct values", () => {
    expect(BRACKET_NODE_WIDTH).toBe(180);
    expect(BRACKET_NODE_HEIGHT).toBe(72);
    expect(TRANSITION_COUNTDOWN_STEPS).toBe(5);
    expect(COIN_FLIP_MIN_DURATION_MS).toBe(2000);
    expect(CHAMPION_PARTICLE_COUNT).toBe(32);
    expect(CHAMPION_ENTRANCE_DURATION).toBe(1.3);
  });

  it("PLACEMENT_MEDALS has 4 entries with correct places", () => {
    expect(PLACEMENT_MEDALS).toHaveLength(4);
    expect(PLACEMENT_MEDALS[0].label).toBe("Champion");
    expect(PLACEMENT_MEDALS[1].label).toBe("Runner-up");
    expect(PLACEMENT_MEDALS[2].label).toBe("3rd Place");
    expect(PLACEMENT_MEDALS[3].label).toBe("4th Place");
  });

  it("createInitialMatches seeds #1 vs #4, #2 vs #3", () => {
    const config: TournamentConfig = {
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    };
    const matches = createInitialMatches(config);
    expect(matches.semi1.red).toBe("philosopher"); // #1
    expect(matches.semi1.black).toBe("trickster");  // #4
    expect(matches.semi2.red).toBe("tactician");    // #2
    expect(matches.semi2.black).toBe("scholar");    // #3
  });

  it("createInitialMatches sets all matches to pending", () => {
    const config: TournamentConfig = {
      archetypes: ["general", "philosopher", "tactician", "scholar"],
      difficulty: "casual",
      speed: "fast",
    };
    const matches = createInitialMatches(config);
    expect(matches.semi1.status).toBe("pending");
    expect(matches.semi2.status).toBe("pending");
    expect(matches.final.status).toBe("pending");
  });

  it("computePlacements returns null if final not complete", () => {
    const config: TournamentConfig = {
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    };
    const matches = createInitialMatches(config);
    expect(computePlacements(matches)).toBeNull();
  });

  it("computePlacements returns correct order", () => {
    const makeResult = (winner: ArchetypeId, loser: ArchetypeId): MatchResult => ({
      winner, loser, reason: "checkmate", moveCount: 30, wasRematch: false,
    });
    const matches: TournamentState["matches"] = {
      semi1: {
        id: "semi1", red: "philosopher", black: "trickster",
        status: "complete", drawCount: 0,
        result: makeResult("philosopher", "trickster"),
      },
      semi2: {
        id: "semi2", red: "tactician", black: "scholar",
        status: "complete", drawCount: 0,
        result: makeResult("scholar", "tactician"),
      },
      final: {
        id: "final", red: "philosopher", black: "scholar",
        status: "complete", drawCount: 0,
        result: makeResult("philosopher", "scholar"),
      },
    };
    const placements = computePlacements(matches);
    expect(placements).toEqual(["philosopher", "scholar", "trickster", "tactician"]);
  });
});

// === TournamentConfig tests ===

describe("TournamentConfig", () => {
  afterEach(() => { cleanup(); clearLsStore(); });

  it("renders config screen with archetype cards", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByTestId("tournament-config")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-selection")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-card-philosopher")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-card-tactician")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-card-scholar")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-card-trickster")).toBeInTheDocument();
    expect(screen.getByTestId("archetype-card-general")).toBeInTheDocument();
  });

  it("start button disabled with fewer than 4 selections", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByTestId("tournament-start")).toBeDisabled();
  });

  it("start button enabled after selecting 4 archetypes", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    expect(screen.getByTestId("tournament-start")).not.toBeDisabled();
  });

  it("selecting a 5th archetype does nothing (max 4)", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("archetype-card-general")); // 5th — should be ignored
    // General should not be pressed
    expect(screen.getByTestId("archetype-card-general").getAttribute("aria-pressed")).toBe("false");
  });

  it("deselecting an archetype works", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    expect(screen.getByTestId("archetype-card-philosopher").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    expect(screen.getByTestId("archetype-card-philosopher").getAttribute("aria-pressed")).toBe("false");
  });

  it("shows bracket preview when 4 selected", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    const preview = screen.getByTestId("bracket-preview");
    expect(preview.textContent).toContain("Semi 1:");
    expect(preview.textContent).toContain("Semi 2:");
    expect(preview.textContent).toContain("Final:");
  });

  it("shows empty bracket preview when less than 4", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    const preview = screen.getByTestId("bracket-preview");
    expect(preview.textContent).toContain("Select 3 more");
  });

  it("shuffle button selects 4 random archetypes", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("shuffle-btn"));
    // After shuffle, start should be enabled
    expect(screen.getByTestId("tournament-start")).not.toBeDisabled();
  });

  it("calls onStart with config", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart).toHaveBeenCalledOnce();
    const config = onStart.mock.calls[0][0];
    expect(config.archetypes).toHaveLength(4);
    expect(config.difficulty).toBe("standard"); // default
    expect(config.speed).toBe("medium"); // default
  });

  it("back button calls onBack", () => {
    const onBack = vi.fn();
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={onBack} />);
    fireEvent.click(screen.getByTestId("tournament-back"));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("difficulty selector changes difficulty", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("difficulty-challenging"));
    // Select 4 and start
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].difficulty).toBe("challenging");
  });

  it("speed selector changes speed", () => {
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("speed-fast"));
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].speed).toBe("fast");
  });

  it("saves prefs to localStorage (SC #47)", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("difficulty-master"));
    fireEvent.click(screen.getByTestId("speed-slow"));
    // Check the mock was called with correct values
    const setCalls = mockLS.setItem.mock.calls.filter(
      (c: string[]) => c[0] === TOURNAMENT_PREFS_KEY
    );
    expect(setCalls.length).toBeGreaterThan(0);
    const lastCall = setCalls[setCalls.length - 1];
    const saved = JSON.parse(lastCall[1]);
    expect(saved.difficulty).toBe("master");
    expect(saved.speed).toBe("slow");
  });

  it("loads saved prefs from localStorage (SC #47)", () => {
    mockLS.getItem.mockImplementation((key: string): string | null => {
      if (key === TOURNAMENT_PREFS_KEY) return JSON.stringify({ difficulty: "challenging", speed: "fast" });
      return null;
    });
    const onStart = vi.fn();
    render(<TournamentConfigComponent onStart={onStart} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(onStart.mock.calls[0][0].difficulty).toBe("challenging");
    expect(onStart.mock.calls[0][0].speed).toBe("fast");
  });

  it("shows seed badges on selected archetypes", () => {
    render(<TournamentConfigComponent onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    expect(screen.getByTestId("seed-badge-philosopher").textContent).toContain("Seed #1");
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    expect(screen.getByTestId("seed-badge-tactician").textContent).toContain("Seed #2");
  });
});

// === TournamentBracket tests ===

describe("TournamentBracket", () => {
  afterEach(() => cleanup());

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

  it("renders bracket SVG", () => {
    render(<TournamentBracket state={makeState()} />);
    expect(screen.getByTestId("tournament-bracket")).toBeInTheDocument();
  });

  it("renders 3 match nodes", () => {
    render(<TournamentBracket state={makeState()} />);
    expect(screen.getByTestId("bracket-node-semi1")).toBeInTheDocument();
    expect(screen.getByTestId("bracket-node-semi2")).toBeInTheDocument();
    expect(screen.getByTestId("bracket-node-final")).toBeInTheDocument();
  });

  it("highlights active match with gold glow", () => {
    render(<TournamentBracket state={makeState({ currentMatch: "semi1" })} />);
    expect(screen.getByTestId("bracket-active-semi1")).toBeInTheDocument();
    expect(screen.queryByTestId("bracket-active-semi2")).not.toBeInTheDocument();
  });

  it("has aria-labels on match nodes (SC #45)", () => {
    render(<TournamentBracket state={makeState()} />);
    const semi1 = screen.getByTestId("bracket-node-semi1");
    const ariaLabel = semi1.getAttribute("aria-label");
    expect(ariaLabel).toContain("Semi-Final 1");
    expect(ariaLabel).toContain("The Philosopher");
    expect(ariaLabel).toContain("The Trickster");
  });

  it("renders connector lines", () => {
    render(<TournamentBracket state={makeState()} />);
    const connectors = screen.getAllByTestId("bracket-connector");
    expect(connectors.length).toBe(2);
  });
});

// === BetweenMatchTransition tests ===

describe("BetweenMatchTransition", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  const baseResult: MatchResult = {
    winner: "philosopher",
    loser: "trickster",
    reason: "checkmate",
    moveCount: 34,
    wasRematch: false,
  };

  it("renders transition overlay", () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={vi.fn()}
      />
    );
    expect(screen.getByTestId("between-match-transition")).toBeInTheDocument();
  });

  it("shows winner name and reason", () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={vi.fn()}
      />
    );
    expect(screen.getByText("The Philosopher wins!")).toBeInTheDocument();
    expect(screen.getByTestId("transition-content").textContent).toContain("checkmate");
    expect(screen.getByTestId("transition-content").textContent).toContain("34 moves");
  });

  it("shows next match preview with archetype seals", () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={vi.fn()}
      />
    );
    const preview = screen.getByTestId("next-match-preview");
    expect(preview.textContent).toContain("The Tactician");
    expect(preview.textContent).toContain("The Scholar");
    expect(preview.textContent).toContain("VS");
  });

  it("countdown starts at 5 and decrements", async () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={vi.fn()}
      />
    );
    expect(screen.getByTestId("transition-countdown").textContent).toBe("5");
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByTestId("transition-countdown").textContent).toBe("4");
  });

  it("calls onContinue after countdown", async () => {
    vi.useFakeTimers();
    const onContinue = vi.fn();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={onContinue}
      />
    );
    await act(async () => { vi.advanceTimersByTime(5500); });
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it("skip button calls onContinue immediately", () => {
    vi.useFakeTimers();
    const onContinue = vi.fn();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={onContinue}
      />
    );
    fireEvent.click(screen.getByTestId("transition-skip"));
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it("countdown numbers grow bolder as they decrease", async () => {
    vi.useFakeTimers();
    render(
      <BetweenMatchTransition
        result={baseResult}
        completedMatchId="semi1"
        nextRed="tactician"
        nextBlack="scholar"
        nextMatchId="semi2"
        onContinue={vi.fn()}
      />
    );
    // At 5, font is semibold
    expect(screen.getByTestId("transition-countdown").querySelector("span")?.className).toContain("font-semibold");
    await act(async () => { vi.advanceTimersByTime(3000); });
    // At 2, font is black
    expect(screen.getByTestId("transition-countdown").querySelector("span")?.className).toContain("font-black");
  });
});

// === CoinFlipAnimation tests ===

describe("CoinFlipAnimation", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("renders spinning state initially", () => {
    vi.useFakeTimers();
    render(
      <CoinFlipAnimation
        red="philosopher"
        black="tactician"
        winner="philosopher"
        onComplete={vi.fn()}
      />
    );
    expect(screen.getByTestId("coin-flip-overlay")).toBeInTheDocument();
    expect(screen.getByTestId("coin-spinning")).toBeInTheDocument();
    expect(screen.getByText("Flipping...")).toBeInTheDocument();
  });

  it("shows 'Double Draw — Coin Flip!' title", () => {
    vi.useFakeTimers();
    render(
      <CoinFlipAnimation
        red="philosopher"
        black="tactician"
        winner="philosopher"
        onComplete={vi.fn()}
      />
    );
    expect(screen.getByText("Double Draw — Coin Flip!")).toBeInTheDocument();
  });

  it("reveals winner after minimum duration (SC #44)", async () => {
    vi.useFakeTimers();
    render(
      <CoinFlipAnimation
        red="philosopher"
        black="tactician"
        winner="philosopher"
        onComplete={vi.fn()}
      />
    );
    // Still spinning before 2s
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByTestId("coin-spinning")).toBeInTheDocument();
    // Revealed after 2s
    await act(async () => { vi.advanceTimersByTime(1100); });
    expect(screen.getByTestId("coin-revealed")).toBeInTheDocument();
    expect(screen.getAllByText("The Philosopher").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("advances by coin flip!")).toBeInTheDocument();
  });

  it("calls onComplete after reveal + delay", async () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(
      <CoinFlipAnimation
        red="philosopher"
        black="tactician"
        winner="philosopher"
        onComplete={onComplete}
      />
    );
    // Reveal at 2s
    await act(async () => { vi.advanceTimersByTime(COIN_FLIP_MIN_DURATION_MS); });
    // Complete after additional 1.5s
    await act(async () => { vi.advanceTimersByTime(1600); });
    expect(onComplete).toHaveBeenCalledOnce();
  });
});

// === ChampionScreen tests ===

describe("ChampionScreen", () => {
  afterEach(() => cleanup());

  const makePlacements = (): ArchetypeId[] => ["philosopher", "tactician", "scholar", "trickster"];

  const makeState = (): TournamentState => ({
    phase: "champion",
    config: {
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    },
    matches: {
      semi1: { id: "semi1", red: "philosopher", black: "trickster", status: "complete", drawCount: 0, result: { winner: "philosopher", loser: "trickster", reason: "checkmate", moveCount: 30, wasRematch: false } },
      semi2: { id: "semi2", red: "tactician", black: "scholar", status: "complete", drawCount: 0, result: { winner: "tactician", loser: "scholar", reason: "checkmate", moveCount: 25, wasRematch: false } },
      final: { id: "final", red: "philosopher", black: "tactician", status: "complete", drawCount: 0, result: { winner: "philosopher", loser: "tactician", reason: "checkmate", moveCount: 40, wasRematch: false } },
    },
    currentMatch: null,
    placements: makePlacements(),
  });

  it("renders champion screen", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("champion-screen")).toBeInTheDocument();
  });

  it("shows champion name", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    // Philosopher appears in champion heading AND placement list
    expect(screen.getAllByText(/The Philosopher/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Tournament Champion!")).toBeInTheDocument();
  });

  it("shows 64px champion seal", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("champion-seal")).toBeInTheDocument();
  });

  it("renders all 4 placements", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("placement-1")).toBeInTheDocument();
    expect(screen.getByTestId("placement-2")).toBeInTheDocument();
    expect(screen.getByTestId("placement-3")).toBeInTheDocument();
    expect(screen.getByTestId("placement-4")).toBeInTheDocument();
  });

  it("placements show correct labels", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("placement-1").textContent).toContain("Champion");
    expect(screen.getByTestId("placement-2").textContent).toContain("Runner-up");
    expect(screen.getByTestId("placement-3").textContent).toContain("3rd Place");
    expect(screen.getByTestId("placement-4").textContent).toContain("4th Place");
  });

  it("renders particles", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("champion-particles")).toBeInTheDocument();
  });

  it("renders bracket", () => {
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={vi.fn()} />);
    expect(screen.getByTestId("tournament-bracket")).toBeInTheDocument();
  });

  it("New Tournament button calls handler", () => {
    const onNew = vi.fn();
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={onNew} onHome={vi.fn()} />);
    fireEvent.click(screen.getByTestId("champion-new-tournament"));
    expect(onNew).toHaveBeenCalledOnce();
  });

  it("Home button calls handler", () => {
    const onHome = vi.fn();
    render(<ChampionScreen state={makeState()} placements={makePlacements()} onNewTournament={vi.fn()} onHome={onHome} />);
    fireEvent.click(screen.getByTestId("champion-home"));
    expect(onHome).toHaveBeenCalledOnce();
  });
});

// === TournamentView orchestration tests ===

describe("TournamentView", () => {
  afterEach(async () => {
    cleanup();
    // Flush pending effects (useTournament's persist effect may fire after cleanup)
    await new Promise(r => setTimeout(r, 0));
    clearLsStore();
    mockLS.getItem.mockImplementation((key: string) => lsStore[key] ?? null);
  });

  it("renders config screen initially", () => {
    render(<TournamentView onBack={vi.fn()} />);
    expect(screen.getByTestId("tournament-config")).toBeInTheDocument();
  });

  it("back button exits tournament", () => {
    const onBack = vi.fn();
    render(<TournamentView onBack={onBack} />);
    fireEvent.click(screen.getByTestId("tournament-back"));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("starting tournament shows tournament view with bracket", () => {
    render(<TournamentView onBack={vi.fn()} />);
    // Select 4 and start
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(screen.getByTestId("tournament-view")).toBeInTheDocument();
    expect(screen.getByTestId("bracket-sidebar")).toBeInTheDocument();
    expect(screen.getByTestId("tournament-header")).toBeInTheDocument();
  });

  it("tournament header shows current match label", () => {
    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    expect(screen.getByTestId("tournament-header").textContent).toContain("Semi-Final 1");
  });

  it("cancel button shows confirmation dialog (SC #43)", () => {
    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    fireEvent.click(screen.getByTestId("tournament-quit-btn"));
    expect(screen.getByTestId("abandon-tournament-dialog")).toBeInTheDocument();
    expect(screen.getByText("Quit tournament?")).toBeInTheDocument();
    expect(screen.getByText(/All progress will be lost/)).toBeInTheDocument();
  });

  it("cancel confirm — keep playing dismisses dialog", () => {
    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    fireEvent.click(screen.getByTestId("tournament-quit-btn"));
    fireEvent.click(screen.getByTestId("abandon-cancel"));
    expect(screen.queryByTestId("abandon-tournament-dialog")).not.toBeInTheDocument();
  });

  it("cancel confirm — quit exits tournament", () => {
    const onBack = vi.fn();
    render(<TournamentView onBack={onBack} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    fireEvent.click(screen.getByTestId("tournament-quit-btn"));
    fireEvent.click(screen.getByTestId("abandon-confirm"));
    expect(onBack).toHaveBeenCalled();
  });

  it("saves state to localStorage on tournament start", () => {
    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    const setCalls = mockLS.setItem.mock.calls.filter(
      (c: string[]) => c[0] === TOURNAMENT_STATE_KEY
    );
    expect(setCalls.length).toBeGreaterThan(0);
    const parsed = JSON.parse(setCalls[setCalls.length - 1][1]);
    expect(parsed.phase).toBe("playing");
    expect(parsed.currentMatch).toBe("semi1");
  });

  it("shows resume prompt when state exists in localStorage (SC #46)", () => {
    const savedState: TournamentState = {
      phase: "playing",
      config: { archetypes: ["philosopher", "tactician", "scholar", "trickster"], difficulty: "standard", speed: "medium" },
      matches: createInitialMatches({ archetypes: ["philosopher", "tactician", "scholar", "trickster"], difficulty: "standard", speed: "medium" }),
      currentMatch: "semi2",
      placements: null,
    };
    savedState.matches.semi1.status = "complete";
    savedState.matches.semi1.result = { winner: "philosopher", loser: "trickster", reason: "checkmate", moveCount: 30, wasRematch: false };
    const savedJSON = JSON.stringify(savedState);
    // Override getItem to return saved state for tournament key
    const origGetItem = mockLS.getItem.getMockImplementation()!;
    mockLS.getItem.mockImplementation((key: string) =>
      key === TOURNAMENT_STATE_KEY ? savedJSON : origGetItem(key)
    );

    render(<TournamentView onBack={vi.fn()} />);
    expect(screen.getByTestId("tournament-resume-prompt")).toBeInTheDocument();
    expect(screen.getByText(/Resume Tournament/)).toBeInTheDocument();
    const completed = screen.getByTestId("resume-completed");
    expect(completed.textContent).toContain("The Philosopher");
    const nextMatch = screen.getByTestId("resume-next-match");
    expect(nextMatch.textContent).toContain("Semi-Final 2");
    mockLS.getItem.mockImplementation(origGetItem);
  });

  it("resume prompt — accept restores tournament", () => {
    const savedState: TournamentState = {
      phase: "playing",
      config: { archetypes: ["philosopher", "tactician", "scholar", "trickster"], difficulty: "standard", speed: "medium" },
      matches: createInitialMatches({ archetypes: ["philosopher", "tactician", "scholar", "trickster"], difficulty: "standard", speed: "medium" }),
      currentMatch: "semi1",
      placements: null,
    };
    const savedJSON = JSON.stringify(savedState);
    const origGetItem = mockLS.getItem.getMockImplementation()!;
    mockLS.getItem.mockImplementation((key: string) =>
      key === TOURNAMENT_STATE_KEY ? savedJSON : origGetItem(key)
    );

    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("resume-continue"));
    expect(screen.getByTestId("tournament-view")).toBeInTheDocument();
    mockLS.getItem.mockImplementation(origGetItem);
  });

  it("resume prompt — decline shows config", () => {
    const savedState: TournamentState = {
      phase: "playing",
      config: { archetypes: ["philosopher", "tactician", "scholar", "trickster"], difficulty: "standard", speed: "medium" },
      matches: createInitialMatches({ archetypes: ["philosopher", "tactician", "scholar", "trickster"], difficulty: "standard", speed: "medium" }),
      currentMatch: "semi1",
      placements: null,
    };
    const savedJSON = JSON.stringify(savedState);
    const origGetItem = mockLS.getItem.getMockImplementation()!;
    mockLS.getItem.mockImplementation((key: string) =>
      key === TOURNAMENT_STATE_KEY ? savedJSON : origGetItem(key)
    );

    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("resume-start-new"));
    expect(screen.getByTestId("tournament-config")).toBeInTheDocument();
    mockLS.getItem.mockImplementation(origGetItem);
  });

  it("renders 65/35 split layout with bracket sidebar", () => {
    render(<TournamentView onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    fireEvent.click(screen.getByTestId("tournament-start"));
    const sidebar = screen.getByTestId("bracket-sidebar");
    expect(sidebar.className).toContain("35%");
  });
});
