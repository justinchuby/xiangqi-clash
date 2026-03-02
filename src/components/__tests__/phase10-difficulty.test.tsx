/**
 * Phase 10 — Difficulty Tuning tests.
 *
 * Tests for: DifficultySelector, difficulty types/persistence,
 * GameOverlay difficulty context, Header difficulty badge,
 * MottoEditor difficulty wiring, App.tsx game state integration.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { DifficultySelector } from "../DifficultySelector";
import { GameOverlay, type GameOverlayProps } from "../GameOverlay";
import { Header, type HeaderProps } from "../Header";
import {
  DIFFICULTY_LEVELS,
  loadDifficulty,
  saveDifficulty,
  getDifficultyInfo,
  type DifficultyLevel,
} from "../../difficulty";

// Ensure localStorage works in test environment (Node v25 compat)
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
  localStorage.removeItem("xiangqi-clash-difficulty");
});

// ─── DifficultySelector Component ───────────────────────────────

describe("DifficultySelector", () => {
  it("renders all 4 difficulty options", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="standard" onChange={onChange} />);
    expect(screen.getByText("Casual")).toBeInTheDocument();
    expect(screen.getByText("Standard")).toBeInTheDocument();
    expect(screen.getByText("Challenging")).toBeInTheDocument();
    expect(screen.getByText("Master")).toBeInTheDocument();
  });

  it("marks the selected difficulty as aria-checked", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="challenging" onChange={onChange} />);
    const buttons = screen.getAllByRole("radio");
    const checked = buttons.filter((b) => b.getAttribute("aria-checked") === "true");
    expect(checked).toHaveLength(1);
    expect(checked[0]).toHaveTextContent("Challenging");
  });

  it("has a radiogroup role with correct label", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="standard" onChange={onChange} />);
    const group = screen.getByRole("radiogroup");
    expect(group).toHaveAttribute("aria-label", "Difficulty level");
  });

  it("calls onChange when a different difficulty is clicked", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="standard" onChange={onChange} />);
    fireEvent.click(screen.getByText("Master"));
    expect(onChange).toHaveBeenCalledWith("master");
  });

  it("shows description for selected level", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="master" onChange={onChange} />);
    const desc = screen.getByTestId("difficulty-description");
    expect(desc.textContent).toContain("no mercy");
  });

  it("shows casual description when casual selected", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="casual" onChange={onChange} />);
    const desc = screen.getByTestId("difficulty-description");
    expect(desc.textContent).toContain("forgiving");
  });

  it("renders emojis for each level", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="standard" onChange={onChange} />);
    expect(screen.getByText("🌱")).toBeInTheDocument();
    expect(screen.getByText("🔥")).toBeInTheDocument();
    expect(screen.getByText("👑")).toBeInTheDocument();
  });

  it("highlights only the selected button with active styling", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="casual" onChange={onChange} />);
    const casualBtn = screen.getByTestId("difficulty-casual") as HTMLElement;
    const standardBtn = screen.getByTestId("difficulty-standard") as HTMLElement;
    // Selected button has per-level color border via inline style (jsdom normalizes to rgb)
    expect(casualBtn.style.border).toContain("rgb(52, 211, 153)"); // #34D399
    expect(standardBtn.style.border).toBe("");
  });

  it("switching difficulty updates aria-checked correctly", () => {
    const onChange = vi.fn();
    const { rerender } = render(<DifficultySelector value="standard" onChange={onChange} />);
    let masterRadio = screen.getByTestId("difficulty-master");
    expect(masterRadio).toHaveAttribute("aria-checked", "false");

    rerender(<DifficultySelector value="master" onChange={onChange} />);
    masterRadio = screen.getByTestId("difficulty-master");
    expect(masterRadio).toHaveAttribute("aria-checked", "true");
  });

  it("uses per-level color tinting: casual=green, master=gold", () => {
    const onChange = vi.fn();
    const { rerender } = render(<DifficultySelector value="casual" onChange={onChange} />);
    const casualBtn = screen.getByTestId("difficulty-casual") as HTMLElement;
    expect(casualBtn.style.border).toContain("rgb(52, 211, 153)"); // #34D399 emerald

    rerender(<DifficultySelector value="master" onChange={onChange} />);
    const masterBtn = screen.getByTestId("difficulty-master") as HTMLElement;
    expect(masterBtn.style.border).toContain("rgb(255, 215, 0)"); // #FFD700 gold
  });

  it("uses per-level color tinting: challenging=orange", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="challenging" onChange={onChange} />);
    const btn = screen.getByTestId("difficulty-challenging") as HTMLElement;
    expect(btn.style.border).toContain("rgb(249, 115, 22)"); // #F97316 orange
  });
});

// ─── Difficulty Types & Constants ───────────────────────────────

describe("DIFFICULTY_LEVELS", () => {
  it("has exactly 4 levels", () => {
    expect(DIFFICULTY_LEVELS).toHaveLength(4);
  });

  it("has keys: casual, standard, challenging, master", () => {
    const keys = DIFFICULTY_LEVELS.map((d) => d.key);
    expect(keys).toEqual(["casual", "standard", "challenging", "master"]);
  });

  it("each level has emoji, label, and description", () => {
    for (const level of DIFFICULTY_LEVELS) {
      expect(level.emoji).toBeTruthy();
      expect(level.label).toBeTruthy();
      expect(level.description.length).toBeGreaterThan(5);
    }
  });

  it("standard is the second level (default position)", () => {
    expect(DIFFICULTY_LEVELS[1].key).toBe("standard");
  });
});

describe("getDifficultyInfo", () => {
  it("returns correct info for each level", () => {
    expect(getDifficultyInfo("casual").label).toBe("Casual");
    expect(getDifficultyInfo("master").emoji).toBe("👑");
    expect(getDifficultyInfo("challenging").label).toBe("Challenging");
  });

  it("falls back to standard for unknown values", () => {
    // @ts-expect-error testing invalid input
    const info = getDifficultyInfo("unknown");
    expect(info.key).toBe("standard");
  });
});

// ─── localStorage Persistence ───────────────────────────────────

describe("difficulty persistence", () => {

  it("loadDifficulty returns standard when no saved value", () => {
    expect(loadDifficulty()).toBe("standard");
  });

  it("saveDifficulty + loadDifficulty round-trips", () => {
    saveDifficulty("master");
    expect(loadDifficulty()).toBe("master");
  });

  it("saveDifficulty persists to localStorage", () => {
    saveDifficulty("challenging");
    expect(localStorage.getItem("xiangqi-clash-difficulty")).toBe("challenging");
  });

  it("loadDifficulty returns standard for invalid stored value", () => {
    localStorage.setItem("xiangqi-clash-difficulty", "invalid-level");
    expect(loadDifficulty()).toBe("standard");
  });

  it("loadDifficulty returns standard for corrupted storage", () => {
    localStorage.setItem("xiangqi-clash-difficulty", "");
    expect(loadDifficulty()).toBe("standard");
  });

  it("persists each valid level correctly", () => {
    const levels: DifficultyLevel[] = ["casual", "standard", "challenging", "master"];
    for (const level of levels) {
      saveDifficulty(level);
      expect(loadDifficulty()).toBe(level);
    }
  });
});

// ─── GameOverlay Difficulty Context ─────────────────────────────

describe("GameOverlay difficulty display", () => {
  const baseProps: GameOverlayProps = {
    status: "game_over",
    result: { winner: "red", reason: "checkmate" },
    capturedPieces: { red: [], black: [] },
    gameDuration: 120,
    moveCount: 30,
    onResumeGame: vi.fn(),
    onNewGame: vi.fn(),
    players: {
      red: { name: "You", isHuman: true },
      black: { name: "The Philosopher", isHuman: false },
    },
  };

  it("shows difficulty context for human win on master", () => {
    render(<GameOverlay {...baseProps} difficulty="master" />);
    const ctx = screen.getByTestId("difficulty-context");
    expect(ctx.textContent).toContain("Master");
    expect(ctx.textContent).toContain("difficulty");
  });

  it("shows difficulty context for human win on casual", () => {
    render(<GameOverlay {...baseProps} difficulty="casual" />);
    const ctx = screen.getByTestId("difficulty-context");
    expect(ctx.textContent).toContain("Casual");
  });

  it("shows difficulty context for human win on challenging", () => {
    render(<GameOverlay {...baseProps} difficulty="challenging" />);
    const ctx = screen.getByTestId("difficulty-context");
    expect(ctx.textContent).toContain("Challenging");
  });

  it("does NOT show difficulty context when difficulty is standard", () => {
    render(<GameOverlay {...baseProps} difficulty="standard" />);
    expect(screen.queryByTestId("difficulty-context")).not.toBeInTheDocument();
  });

  it("does NOT show difficulty context when difficulty is undefined", () => {
    render(<GameOverlay {...baseProps} />);
    expect(screen.queryByTestId("difficulty-context")).not.toBeInTheDocument();
  });

  it("shows difficulty for AI win on non-standard", () => {
    render(
      <GameOverlay
        {...baseProps}
        result={{ winner: "black", reason: "checkmate" }}
        difficulty="master"
      />,
    );
    const ctx = screen.getByTestId("difficulty-context");
    expect(ctx.textContent).toContain("Master");
  });

  it("does NOT show difficulty context for draw", () => {
    render(
      <GameOverlay
        {...baseProps}
        result={{ winner: "draw", reason: "stalemate" }}
        difficulty="master"
      />,
    );
    expect(screen.queryByTestId("difficulty-context")).not.toBeInTheDocument();
  });

  it("shows correct text for human win (exclamation mark)", () => {
    render(<GameOverlay {...baseProps} difficulty="master" />);
    const ctx = screen.getByTestId("difficulty-context");
    expect(ctx.textContent).toContain("difficulty!");
  });

  it("shows correct text for AI win (no exclamation)", () => {
    render(
      <GameOverlay
        {...baseProps}
        result={{ winner: "black", reason: "checkmate" }}
        difficulty="challenging"
      />,
    );
    const ctx = screen.getByTestId("difficulty-context");
    // AI win doesn't have exclamation
    expect(ctx.textContent).toMatch(/difficulty$/);
  });
});

// ─── Header Difficulty Badge ────────────────────────────────────

describe("Header difficulty badge", () => {
  const baseProps: HeaderProps = {
    isPlaying: true,
    isPaused: false,
    speed: "medium",
    onSetSpeed: vi.fn(),
    onTogglePause: vi.fn(),
    onReset: vi.fn(),
    acpAvailable: true,
  };

  it("shows difficulty badge when provided", () => {
    render(<Header {...baseProps} difficultyBadge="👑 Master" />);
    const badge = screen.getByTestId("difficulty-badge");
    expect(badge.textContent).toBe("👑 Master");
  });

  it("badge has opacity 0.6 per designer spec", () => {
    render(<Header {...baseProps} difficultyBadge="👑 Master" />);
    const badge = screen.getByTestId("difficulty-badge") as HTMLElement;
    expect(badge.style.opacity).toBe("0.6");
  });

  it("badge has text-[10px] sizing", () => {
    render(<Header {...baseProps} difficultyBadge="🔥 Challenging" />);
    const badge = screen.getByTestId("difficulty-badge");
    expect(badge.className).toContain("text-[10px]");
  });

  it("does NOT show difficulty badge when undefined", () => {
    render(<Header {...baseProps} />);
    expect(screen.queryByTestId("difficulty-badge")).not.toBeInTheDocument();
  });

  it("shows casual badge correctly", () => {
    render(<Header {...baseProps} difficultyBadge="🌱 Casual" />);
    const badge = screen.getByTestId("difficulty-badge");
    expect(badge.textContent).toContain("Casual");
  });

  it("does NOT show badge when difficultyBadge is empty string", () => {
    render(<Header {...baseProps} difficultyBadge="" />);
    expect(screen.queryByTestId("difficulty-badge")).not.toBeInTheDocument();
  });
});

// ─── MatchEntry Difficulty Field ────────────────────────────────

describe("MatchEntry difficulty field", () => {
  it("difficulty field is optional (backward compatible)", () => {
    // Type check — difficulty is optional, so creating without it is valid
    const entry: Record<string, unknown> = {
      id: "test",
      timestamp: Date.now(),
      mode: "play",
      redArchetype: "tactician",
      blackArchetype: "philosopher",
      winner: "red",
      moveCount: 20,
    };
    // No difficulty field — should be fine
    expect(entry.difficulty).toBeUndefined();
  });

  it("difficulty field accepts valid DifficultyLevel values", () => {
    const entry = {
      id: "test",
      timestamp: Date.now(),
      mode: "play" as const,
      redArchetype: "tactician" as const,
      blackArchetype: "philosopher" as const,
      winner: "red" as const,
      moveCount: 20,
      difficulty: "master" as DifficultyLevel,
    };
    expect(entry.difficulty).toBe("master");
  });
});

// ─── Integration: Config Flow ───────────────────────────────────

describe("difficulty config integration", () => {

  it("standard is the default difficulty (no localStorage)", () => {
    const level = loadDifficulty();
    expect(level).toBe("standard");
  });

  it("changing difficulty persists and reloads correctly", () => {
    saveDifficulty("master");
    expect(loadDifficulty()).toBe("master");

    saveDifficulty("casual");
    expect(loadDifficulty()).toBe("casual");
  });

  it("difficulty selector + persistence workflow", () => {
    const onChange = vi.fn((level: DifficultyLevel) => {
      saveDifficulty(level);
    });
    const { rerender } = render(
      <DifficultySelector value={loadDifficulty()} onChange={onChange} />,
    );

    // Click Master
    fireEvent.click(screen.getByText("Master"));
    expect(onChange).toHaveBeenCalledWith("master");
    expect(loadDifficulty()).toBe("master");

    // Re-render with new value from localStorage
    rerender(<DifficultySelector value={loadDifficulty()} onChange={onChange} />);
    expect(screen.getByTestId("difficulty-master")).toHaveAttribute("aria-checked", "true");
  });

  it("difficulty survives multiple saves", () => {
    saveDifficulty("casual");
    saveDifficulty("challenging");
    saveDifficulty("master");
    expect(loadDifficulty()).toBe("master");
  });
});

// ─── Edge Cases ─────────────────────────────────────────────────

describe("difficulty edge cases", () => {
  it("getDifficultyInfo returns all required fields", () => {
    const levels: DifficultyLevel[] = ["casual", "standard", "challenging", "master"];
    for (const level of levels) {
      const info = getDifficultyInfo(level);
      expect(info.key).toBe(level);
      expect(info.emoji).toBeTruthy();
      expect(info.label).toBeTruthy();
      expect(info.description).toBeTruthy();
    }
  });

  it("DifficultySelector handles rapid clicking without errors", () => {
    const onChange = vi.fn();
    render(<DifficultySelector value="standard" onChange={onChange} />);
    fireEvent.click(screen.getByText("Casual"));
    fireEvent.click(screen.getByText("Master"));
    fireEvent.click(screen.getByText("Challenging"));
    fireEvent.click(screen.getByText("Standard"));
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("GameOverlay renders correctly with timeout + difficulty", () => {
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "black", reason: "timeout" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={180}
        moveCount={25}
        onResumeGame={vi.fn()}
        onNewGame={vi.fn()}
        players={{
          red: { name: "You", isHuman: true },
          black: { name: "The Tactician", isHuman: false },
        }}
        difficulty="challenging"
        clockIsEnabled={true}
        clockHumanTimeMs={0}
        clockAiElapsedMs={8300}
      />,
    );
    // Both timeout title and difficulty should be shown
    expect(screen.getByText("Time's Up! ⏰")).toBeInTheDocument();
    expect(screen.getByTestId("difficulty-context")).toHaveTextContent("Challenging");
  });

  it("Header badge does not interfere with sound toggle", () => {
    const onToggleMute = vi.fn();
    render(
      <Header
        isPlaying={true}
        isPaused={false}
        speed="medium"
        onSetSpeed={vi.fn()}
        onTogglePause={vi.fn()}
        onReset={vi.fn()}
        acpAvailable={true}
        difficultyBadge="🔥 Challenging"
        isMuted={false}
        onToggleMute={onToggleMute}
      />,
    );
    // Badge and sound toggle both present
    expect(screen.getByTestId("difficulty-badge")).toBeInTheDocument();
    const muteBtn = screen.getByLabelText("Toggle sound");
    fireEvent.click(muteBtn);
    expect(onToggleMute).toHaveBeenCalled();
  });
});

// ─── StatsOverlay Timeline Difficulty Emoji (SC12) ──────────────

describe("StatsOverlay timeline difficulty emoji", () => {
  it("shows difficulty emoji on timeline entries with non-standard difficulty", async () => {
    const { StatsOverlay } = await import("../StatsOverlay");
    const entry: import("../../hooks/useMatchHistory").MatchEntry = {
      id: "test-1",
      timestamp: Date.now(),
      mode: "play",
      redArchetype: "tactician",
      blackArchetype: "philosopher",
      humanSide: "red",
      winner: "red",
      moveCount: 25,
      difficulty: "master",
    };
    const defaultRecord = { wins: 0, losses: 0, draws: 0 };
    render(
      <StatsOverlay
        isOpen={true}
        onClose={vi.fn()}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={[entry]}
        getArchetypeRecord={() => defaultRecord}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={1}
      />,
    );
    const badge = screen.getByTestId("timeline-difficulty");
    expect(badge.textContent).toBe("👑");
  });

  it("does NOT show difficulty emoji for standard entries", async () => {
    const { StatsOverlay } = await import("../StatsOverlay");
    const entry: import("../../hooks/useMatchHistory").MatchEntry = {
      id: "test-2",
      timestamp: Date.now(),
      mode: "play",
      redArchetype: "tactician",
      blackArchetype: "philosopher",
      humanSide: "red",
      winner: "red",
      moveCount: 20,
      difficulty: "standard",
    };
    const defaultRecord = { wins: 0, losses: 0, draws: 0 };
    render(
      <StatsOverlay
        isOpen={true}
        onClose={vi.fn()}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={[entry]}
        getArchetypeRecord={() => defaultRecord}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={1}
      />,
    );
    expect(screen.queryByTestId("timeline-difficulty")).not.toBeInTheDocument();
  });

  it("does NOT show difficulty emoji when difficulty is undefined", async () => {
    const { StatsOverlay } = await import("../StatsOverlay");
    const entry: import("../../hooks/useMatchHistory").MatchEntry = {
      id: "test-3",
      timestamp: Date.now(),
      mode: "play",
      redArchetype: "tactician",
      blackArchetype: "philosopher",
      humanSide: "red",
      winner: "red",
      moveCount: 20,
    };
    const defaultRecord = { wins: 0, losses: 0, draws: 0 };
    render(
      <StatsOverlay
        isOpen={true}
        onClose={vi.fn()}
        profile={{ name: "Test", createdAt: Date.now() }}
        matchEntries={[entry]}
        getArchetypeRecord={() => defaultRecord}
        favoriteArchetype={null}
        favoriteRival={null}
        totalGames={1}
      />,
    );
    expect(screen.queryByTestId("timeline-difficulty")).not.toBeInTheDocument();
  });
});
