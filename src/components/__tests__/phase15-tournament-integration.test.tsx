/**
 * Phase 15 Integration Tests — Tournament polish items.
 *
 * Tests AbandonTournamentDialog, TournamentResumePrompt, TournamentHeader,
 * narrative lines, excluded reactions, landing page link, sound events,
 * and auto-submit.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// Components
import { AbandonTournamentDialog } from "../AbandonTournamentDialog";
import { TournamentResumePrompt, loadTournamentState, saveTournamentState, clearTournamentState } from "../TournamentResumePrompt";
import { TournamentHeader } from "../TournamentHeader";
import { TournamentConfig } from "../TournamentConfig";

// Data
import {
  VICTORY_LINES,
  DEFEAT_LINES,
  EXCLUDED_REACTIONS,
  TOURNAMENT_STATE_KEY,
  TOURNAMENT_PREFS_KEY,
  computePlacements,
  createInitialMatches,
  type TournamentState,
} from "../../data/tournament-types";
import { ARCHETYPE_IDS } from "../../archetypes";
import { VOLUME, type SoundEvent } from "../../hooks/useSoundEngine";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

// === AbandonTournamentDialog ===

describe("AbandonTournamentDialog", () => {
  it("renders nothing when closed", () => {
    const { container } = render(
      <AbandonTournamentDialog isOpen={false} onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders dialog when open", () => {
    render(<AbandonTournamentDialog isOpen={true} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByTestId("abandon-tournament-dialog")).toBeInTheDocument();
    expect(screen.getByText("Quit tournament?")).toBeInTheDocument();
    expect(screen.getByText(/All progress will be lost/)).toBeInTheDocument();
  });

  it("calls onConfirm when Quit clicked", () => {
    const onConfirm = vi.fn();
    render(<AbandonTournamentDialog isOpen={true} onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByTestId("abandon-confirm"));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("calls onCancel when Keep Playing clicked", () => {
    const onCancel = vi.fn();
    render(<AbandonTournamentDialog isOpen={true} onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId("abandon-cancel"));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("calls onCancel when overlay clicked", () => {
    const onCancel = vi.fn();
    render(<AbandonTournamentDialog isOpen={true} onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId("abandon-tournament-dialog"));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("does not call onCancel when dialog body clicked", () => {
    const onCancel = vi.fn();
    render(<AbandonTournamentDialog isOpen={true} onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByText("Quit tournament?"));
    expect(onCancel).not.toHaveBeenCalled();
  });
});

// === TournamentResumePrompt ===

describe("TournamentResumePrompt", () => {
  const makeTournamentState = (overrides: Partial<TournamentState> = {}): TournamentState => ({
    phase: "playing",
    config: {
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    },
    matches: {
      semi1: {
        id: "semi1", red: "philosopher", black: "trickster",
        status: "complete", drawCount: 0,
        result: { winner: "philosopher", loser: "trickster", reason: "checkmate", moveCount: 30, wasRematch: false },
      },
      semi2: {
        id: "semi2", red: "tactician", black: "scholar",
        status: "pending", result: null, drawCount: 0,
      },
      final: {
        id: "final", red: "philosopher", black: "tactician",
        status: "pending", result: null, drawCount: 0,
      },
    },
    currentMatch: "semi2",
    placements: null,
    ...overrides,
  });

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
  });

  it("calls onDismiss when no saved state", () => {
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(null);
    const onDismiss = vi.fn();
    render(<TournamentResumePrompt onResume={vi.fn()} onStartNew={vi.fn()} onDismiss={onDismiss} />);
    expect(onDismiss).toHaveBeenCalled();
  });

  it("renders resume prompt with completed match info", async () => {
    const state = makeTournamentState();
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    render(<TournamentResumePrompt onResume={vi.fn()} onStartNew={vi.fn()} onDismiss={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("tournament-resume-prompt")).toBeInTheDocument());
    expect(screen.getByText("🏆 Resume Tournament?")).toBeInTheDocument();
    expect(screen.getByTestId("resume-completed")).toBeInTheDocument();
    expect(screen.getByText("The Philosopher")).toBeInTheDocument();
  });

  it("shows next match preview", async () => {
    const state = makeTournamentState();
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    render(<TournamentResumePrompt onResume={vi.fn()} onStartNew={vi.fn()} onDismiss={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("resume-next-match")).toBeInTheDocument());
    expect(screen.getByTestId("resume-next-match").textContent).toContain("Semi-Final 2");
  });

  it("Resume button calls onResume with state", async () => {
    const state = makeTournamentState();
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    const onResume = vi.fn();
    render(<TournamentResumePrompt onResume={onResume} onStartNew={vi.fn()} onDismiss={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("resume-continue")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("resume-continue"));
    expect(onResume).toHaveBeenCalledWith(state);
  });

  it("Start New clears state and calls onStartNew", async () => {
    const state = makeTournamentState();
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    const onStartNew = vi.fn();
    render(<TournamentResumePrompt onResume={vi.fn()} onStartNew={onStartNew} onDismiss={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("resume-start-new")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("resume-start-new"));
    expect(localStorage.removeItem).toHaveBeenCalledWith(TOURNAMENT_STATE_KEY);
    expect(onStartNew).toHaveBeenCalled();
  });
});

// === loadTournamentState / saveTournamentState / clearTournamentState ===

describe("tournament localStorage helpers", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
  });

  it("loadTournamentState returns null when empty", () => {
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(null);
    expect(loadTournamentState()).toBeNull();
  });

  it("loadTournamentState returns null for config phase", () => {
    const state = { phase: "config" };
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    expect(loadTournamentState()).toBeNull();
  });

  it("loadTournamentState returns null for champion phase", () => {
    const state = { phase: "champion" };
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    expect(loadTournamentState()).toBeNull();
  });

  it("loadTournamentState returns state for playing phase", () => {
    const state = {
      phase: "playing",
      currentMatch: "semi1",
      config: { archetypes: ["philosopher", "tactician", "scholar", "trickster"] },
      matches: {
        semi1: { id: "semi1", red: "philosopher", black: "trickster", status: "playing", drawCount: 0, result: null },
        semi2: { id: "semi2", red: "tactician", black: "scholar", status: "pending", drawCount: 0, result: null },
        final: { id: "final", red: "philosopher", black: "tactician", status: "pending", drawCount: 0, result: null },
      },
    };
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(state));
    expect(loadTournamentState()).toEqual(state);
  });

  it("saveTournamentState writes to localStorage with savedAt timestamp", () => {
    const state = { phase: "playing" } as TournamentState;
    saveTournamentState(state);
    expect(localStorage.setItem).toHaveBeenCalledOnce();
    const [key, value] = vi.mocked(localStorage.setItem).mock.calls[0];
    expect(key).toBe(TOURNAMENT_STATE_KEY);
    const parsed = JSON.parse(value);
    expect(parsed.phase).toBe("playing");
    expect(typeof parsed.savedAt).toBe("number");
    expect(parsed.savedAt).toBeGreaterThan(0);
  });

  it("clearTournamentState removes from localStorage", () => {
    clearTournamentState();
    expect(localStorage.removeItem).toHaveBeenCalledWith(TOURNAMENT_STATE_KEY);
  });
});

// === TournamentHeader ===

describe("TournamentHeader", () => {
  const makeState = (currentMatch: "semi1" | "semi2" | "final"): TournamentState => ({
    phase: "playing",
    config: {
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    },
    matches: {
      semi1: { id: "semi1", red: "philosopher", black: "trickster", status: "complete", result: { winner: "philosopher", loser: "trickster", reason: "checkmate", moveCount: 25, wasRematch: false }, drawCount: 0 },
      semi2: { id: "semi2", red: "tactician", black: "scholar", status: "playing", result: null, drawCount: 0 },
      final: { id: "final", red: "philosopher", black: "tactician", status: "pending", result: null, drawCount: 0 },
    },
    currentMatch,
    placements: null,
  });

  it("renders round label and match count", () => {
    render(<TournamentHeader state={makeState("semi2")} onAbandon={vi.fn()} />);
    expect(screen.getByTestId("tournament-header")).toBeInTheDocument();
    expect(screen.getByText("Semi-Final 2")).toBeInTheDocument();
    expect(screen.getByTestId("match-count").textContent).toBe("Match 2/3");
  });

  it("shows archetype matchup", () => {
    render(<TournamentHeader state={makeState("semi2")} onAbandon={vi.fn()} />);
    expect(screen.getByTestId("matchup-display")).toBeInTheDocument();
    expect(screen.getByText("The Tactician")).toBeInTheDocument();
    expect(screen.getByText("The Scholar")).toBeInTheDocument();
  });

  it("shows Grand Final for final round", () => {
    render(<TournamentHeader state={makeState("final")} onAbandon={vi.fn()} />);
    expect(screen.getByText("Grand Final")).toBeInTheDocument();
  });

  it("quit button calls onAbandon", () => {
    const onAbandon = vi.fn();
    render(<TournamentHeader state={makeState("semi1")} onAbandon={onAbandon} />);
    fireEvent.click(screen.getByTestId("tournament-quit-btn"));
    expect(onAbandon).toHaveBeenCalledOnce();
  });

  it("returns null when no current match", () => {
    const state = makeState("semi1");
    state.currentMatch = null;
    const { container } = render(<TournamentHeader state={state} onAbandon={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});

// === Narrative Lines ===

describe("Victory/Defeat/Excluded narrative lines", () => {
  it("VICTORY_LINES has entry for all 5 archetypes", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(VICTORY_LINES[id]).toBeTruthy();
      expect(typeof VICTORY_LINES[id]).toBe("string");
      expect(VICTORY_LINES[id].length).toBeGreaterThan(10);
    }
  });

  it("DEFEAT_LINES has entry for all 5 archetypes", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(DEFEAT_LINES[id]).toBeTruthy();
      expect(typeof DEFEAT_LINES[id]).toBe("string");
    }
  });

  it("EXCLUDED_REACTIONS has entry for all 5 archetypes", () => {
    for (const id of ARCHETYPE_IDS) {
      expect(EXCLUDED_REACTIONS[id]).toBeTruthy();
      expect(typeof EXCLUDED_REACTIONS[id]).toBe("string");
    }
  });

  it("each EXCLUDED_REACTIONS starts with an emoji", () => {
    for (const id of ARCHETYPE_IDS) {
      // Unicode emoji: first char code > 127
      expect(EXCLUDED_REACTIONS[id].codePointAt(0)!).toBeGreaterThan(127);
    }
  });
});

// === Excluded archetype reaction in TournamentConfig ===

describe("TournamentConfig excluded reaction", () => {
  it("shows excluded reaction when 4 archetypes selected", () => {
    render(<TournamentConfig onStart={vi.fn()} onBack={vi.fn()} />);
    // Select 4 archetypes
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    fireEvent.click(screen.getByTestId("archetype-card-scholar"));
    fireEvent.click(screen.getByTestId("archetype-card-trickster"));
    // General is excluded
    expect(screen.getByTestId("excluded-reaction")).toBeInTheDocument();
    expect(screen.getByTestId("excluded-reaction").textContent).toContain(EXCLUDED_REACTIONS.general);
  });

  it("does not show reaction when fewer than 4 selected", () => {
    render(<TournamentConfig onStart={vi.fn()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("archetype-card-philosopher"));
    fireEvent.click(screen.getByTestId("archetype-card-tactician"));
    expect(screen.queryByTestId("excluded-reaction")).not.toBeInTheDocument();
  });

  it("config remembers preferences via localStorage (SC #47)", () => {
    render(<TournamentConfig onStart={vi.fn()} onBack={vi.fn()} />);
    // Change difficulty
    fireEvent.click(screen.getByTestId("difficulty-challenging"));
    // Check localStorage was called
    const calls = vi.mocked(localStorage.setItem).mock.calls;
    const prefsCalls = calls.filter(c => c[0] === TOURNAMENT_PREFS_KEY);
    expect(prefsCalls.length).toBeGreaterThan(0);
    const lastPrefs = JSON.parse(prefsCalls[prefsCalls.length - 1][1]);
    expect(lastPrefs.difficulty).toBe("challenging");
  });
});

// === Sound Engine — triumph event ===

describe("Sound engine triumph event", () => {
  it("triumph is a valid SoundEvent with high volume", () => {
    expect(VOLUME["triumph" as SoundEvent]).toBeGreaterThan(0.8);
  });

  it("triumph volume is higher than milestone", () => {
    expect(VOLUME["triumph" as SoundEvent]).toBeGreaterThanOrEqual(VOLUME.milestone);
  });
});

// === Tournament helpers ===

describe("tournament-types helpers", () => {
  it("createInitialMatches seeds #1 vs #4, #2 vs #3", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    });
    expect(matches.semi1.red).toBe("philosopher");
    expect(matches.semi1.black).toBe("trickster");
    expect(matches.semi2.red).toBe("tactician");
    expect(matches.semi2.black).toBe("scholar");
  });

  it("computePlacements returns null for incomplete tournament", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    });
    expect(computePlacements(matches)).toBeNull();
  });

  it("computePlacements returns correct order for complete tournament", () => {
    const matches = createInitialMatches({
      archetypes: ["philosopher", "tactician", "scholar", "trickster"],
      difficulty: "standard",
      speed: "medium",
    });
    // Complete semi1: philosopher beats trickster
    matches.semi1.status = "complete";
    matches.semi1.result = { winner: "philosopher", loser: "trickster", reason: "checkmate", moveCount: 30, wasRematch: false };
    // Complete semi2: scholar beats tactician
    matches.semi2.status = "complete";
    matches.semi2.result = { winner: "scholar", loser: "tactician", reason: "checkmate", moveCount: 25, wasRematch: false };
    // Complete final: philosopher beats scholar
    matches.final.status = "complete";
    matches.final.result = { winner: "philosopher", loser: "scholar", reason: "checkmate", moveCount: 40, wasRematch: false };

    const placements = computePlacements(matches);
    expect(placements).toEqual(["philosopher", "scholar", "trickster", "tactician"]);
  });
});

// === Landing page tournament link ===

describe("MottoEditor tournament link", () => {
  // Lazy import to avoid pulling in heavy deps
  it("renders tournament link when callback provided", async () => {
    const { MottoEditor } = await import("../MottoEditor");
    const onOpenTournament = vi.fn();
    render(
      <MottoEditor
        onStartGame={vi.fn()}
        acpAvailable={false}
        onGenerateRival={vi.fn()}
        rivalMottoStream=""
        rivalReady={false}
        rivalName="Rival"
        getArchetypeRecord={() => ({ wins: 0, losses: 0, draws: 0 })}
        onOpenTournament={onOpenTournament}
      />
    );
    const link = screen.getByTestId("tournament-link");
    expect(link).toBeInTheDocument();
    expect(link.textContent).toContain("Tournament");
    fireEvent.click(link);
    expect(onOpenTournament).toHaveBeenCalledOnce();
  });
});
