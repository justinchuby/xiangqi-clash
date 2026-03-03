/**
 * Phase 11 — ReplayViewer UI tests.
 *
 * Tests for: PlaybackControls, MoveListPanel, AdvantageChart,
 * MaterialDisplay, ReplayError, ReplayViewer (integration + keyboard).
 *
 * 55+ test cases covering all components and interactions.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, afterEach, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { PlaybackControls } from "../PlaybackControls";
import { MoveListPanel } from "../MoveListPanel";
import { AdvantageChart } from "../AdvantageChart";
import { MaterialDisplay } from "../MaterialDisplay";
import { ReplayError } from "../ReplayError";
import { ReplayViewer } from "../ReplayViewer";
import type { GameReplay, ReplayMove } from "../../data/replay-types";
import { PLAYBACK_SPEEDS, DEFAULT_PLAYBACK_SPEED } from "../../data/replay-types";
import { STARTING_FEN } from "../../types";

// ─── Test Fixtures ─────────────────────────────────────────────

function makeMoves(count: number): ReplayMove[] {
  // Generate realistic-looking moves with varying evals
  const ucciMoves = [
    "h2e2", "b9c7", "h0g2", "h9g7", "i0h0", "a9b9",
    "c3c4", "c6c5", "b0c2", "g6g5", "a0b0", "b7b0",
    "c2b4", "c7a6", "g0e2", "a6b8", "b4c6", "e6e5",
    "e2c4", "g7f5", "g2f4", "f5d4", "f4e6", "d4f3",
    "e0e1", "b8c6", "h0h9", "i9h9", "b0b9", "h9h0",
    "b9b0", "h0h9", "b0b9", "h9h0", "b9b0", "h0h9",
    "b0b9", "h9h0", "b9b0", "h0h9",
  ];
  const moves: ReplayMove[] = [];
  let eval_ = 0;
  for (let i = 0; i < count; i++) {
    eval_ += (i % 2 === 0 ? 1 : -1) * (Math.floor(i * 7) % 50 + 5);
    const quality =
      i === 2 ? "brilliant" as const :
      i === 5 ? "blunder" as const :
      i === 8 ? "great" as const :
      i === 11 ? "mistake" as const :
      undefined;
    moves.push({
      ucci: ucciMoves[i % ucciMoves.length],
      eval: eval_,
      quality,
    });
  }
  return moves;
}

function makeReplay(moveCount = 10): GameReplay {
  return {
    version: 1,
    timestamp: Date.now(),
    players: {
      red: { archetype: "philosopher", motto: "Test red" },
      black: { archetype: "tactician", motto: "Test black" },
    },
    mode: "watch",
    moves: makeMoves(moveCount),
    result: { winner: "red", reason: "checkmate" },
  };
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
// PlaybackControls
// ═══════════════════════════════════════════════════════════════

describe("PlaybackControls", () => {
  const defaultProps = {
    currentMove: 5,
    totalMoves: 20,
    isPlaying: false,
    playbackSpeed: DEFAULT_PLAYBACK_SPEED,
    onStepBack: vi.fn(),
    onStepForward: vi.fn(),
    onJumpToStart: vi.fn(),
    onJumpToEnd: vi.fn(),
    onTogglePlay: vi.fn(),
    onJumpTo: vi.fn(),
    onSpeedChange: vi.fn(),
  };

  it("renders all transport buttons", () => {
    render(<PlaybackControls {...defaultProps} />);
    expect(screen.getByTestId("btn-jump-start")).toBeInTheDocument();
    expect(screen.getByTestId("btn-step-back")).toBeInTheDocument();
    expect(screen.getByTestId("btn-step-forward")).toBeInTheDocument();
    expect(screen.getByTestId("btn-jump-end")).toBeInTheDocument();
    expect(screen.getByTestId("btn-auto-play")).toBeInTheDocument();
  });

  it("renders move counter with correct text", () => {
    render(<PlaybackControls {...defaultProps} />);
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 5 / 20");
  });

  it("renders slider with correct range", () => {
    render(<PlaybackControls {...defaultProps} />);
    const slider = screen.getByTestId("move-slider") as HTMLInputElement;
    expect(slider).toHaveAttribute("min", "0");
    expect(slider).toHaveAttribute("max", "20");
    expect(slider.value).toBe("5");
  });

  it("disables back/start buttons at move 0", () => {
    render(<PlaybackControls {...defaultProps} currentMove={0} />);
    expect(screen.getByTestId("btn-jump-start")).toBeDisabled();
    expect(screen.getByTestId("btn-step-back")).toBeDisabled();
    expect(screen.getByTestId("btn-step-forward")).not.toBeDisabled();
    expect(screen.getByTestId("btn-jump-end")).not.toBeDisabled();
  });

  it("disables forward/end buttons at last move", () => {
    render(<PlaybackControls {...defaultProps} currentMove={20} />);
    expect(screen.getByTestId("btn-step-forward")).toBeDisabled();
    expect(screen.getByTestId("btn-jump-end")).toBeDisabled();
    expect(screen.getByTestId("btn-step-back")).not.toBeDisabled();
    expect(screen.getByTestId("btn-jump-start")).not.toBeDisabled();
  });

  it("calls onStepForward when ▶ clicked", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onStepForward={fn} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(fn).toHaveBeenCalledOnce();
  });

  it("calls onStepBack when ◀ clicked", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onStepBack={fn} />);
    fireEvent.click(screen.getByTestId("btn-step-back"));
    expect(fn).toHaveBeenCalledOnce();
  });

  it("calls onJumpToStart when ◀◀ clicked", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onJumpToStart={fn} />);
    fireEvent.click(screen.getByTestId("btn-jump-start"));
    expect(fn).toHaveBeenCalledOnce();
  });

  it("calls onJumpToEnd when ▶▶ clicked", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onJumpToEnd={fn} />);
    fireEvent.click(screen.getByTestId("btn-jump-end"));
    expect(fn).toHaveBeenCalledOnce();
  });

  it("calls onTogglePlay when auto-play button clicked", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onTogglePlay={fn} />);
    fireEvent.click(screen.getByTestId("btn-auto-play"));
    expect(fn).toHaveBeenCalledOnce();
  });

  it("shows pause icon when isPlaying is true", () => {
    render(<PlaybackControls {...defaultProps} isPlaying={true} />);
    expect(screen.getByTestId("btn-auto-play")).toHaveTextContent("⏸");
  });

  it("calls onJumpTo when slider changes", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onJumpTo={fn} />);
    fireEvent.change(screen.getByTestId("move-slider"), { target: { value: "12" } });
    expect(fn).toHaveBeenCalledWith(12);
  });

  it("renders speed selector with all options", () => {
    render(<PlaybackControls {...defaultProps} />);
    const select = screen.getByTestId("speed-selector") as HTMLSelectElement;
    expect(select.options).toHaveLength(PLAYBACK_SPEEDS.length);
  });

  it("calls onSpeedChange when speed selected", () => {
    const fn = vi.fn();
    render(<PlaybackControls {...defaultProps} onSpeedChange={fn} />);
    fireEvent.change(screen.getByTestId("speed-selector"), { target: { value: "500" } });
    expect(fn).toHaveBeenCalledWith(500);
  });

  it("has correct aria-labels on buttons", () => {
    render(<PlaybackControls {...defaultProps} />);
    expect(screen.getByLabelText("Jump to start")).toBeInTheDocument();
    expect(screen.getByLabelText("Step back")).toBeInTheDocument();
    expect(screen.getByLabelText("Step forward")).toBeInTheDocument();
    expect(screen.getByLabelText("Jump to end")).toBeInTheDocument();
    expect(screen.getByLabelText("Start auto-play")).toBeInTheDocument();
  });
});

// ═══════════════════════════════════════════════════════════════
// MoveListPanel
// ═══════════════════════════════════════════════════════════════

describe("MoveListPanel", () => {
  it("renders empty state when no moves", () => {
    render(<MoveListPanel moves={[]} currentMove={0} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("move-list-empty")).toHaveTextContent("No moves yet");
  });

  it("renders all move rows", () => {
    const moves = makeMoves(5);
    render(<MoveListPanel moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("move-row-1")).toBeInTheDocument();
    expect(screen.getByTestId("move-row-5")).toBeInTheDocument();
  });

  it("highlights current move row with aria-selected", () => {
    const moves = makeMoves(5);
    render(<MoveListPanel moves={moves} currentMove={3} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("move-row-3")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("move-row-1")).toHaveAttribute("aria-selected", "false");
  });

  it("displays UCCI notation for each move", () => {
    const moves = makeMoves(3);
    render(<MoveListPanel moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    // First move's UCCI
    expect(screen.getByTestId("move-row-1")).toHaveTextContent(moves[0].ucci);
  });

  it("displays eval values with +/- formatting", () => {
    const moves: ReplayMove[] = [
      { ucci: "h2e2", eval: 50 },
      { ucci: "b9c7", eval: -30 },
    ];
    render(<MoveListPanel moves={moves} currentMove={0} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("move-eval-1")).toHaveTextContent("+50cp");
    expect(screen.getByTestId("move-eval-2")).toHaveTextContent("-30cp");
  });

  it("shows quality badges for notable moves", () => {
    const moves = makeMoves(10);
    render(<MoveListPanel moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    // Move 3 (index 2) is brilliant
    expect(screen.getByTestId("move-quality-3")).toHaveTextContent("✨");
    // Move 6 (index 5) is blunder
    expect(screen.getByTestId("move-quality-6")).toHaveTextContent("💥");
  });

  it("calls onJumpTo when move row clicked", () => {
    const fn = vi.fn();
    const moves = makeMoves(5);
    render(<MoveListPanel moves={moves} currentMove={1} onJumpTo={fn} />);
    fireEvent.click(screen.getByTestId("move-row-3"));
    expect(fn).toHaveBeenCalledWith(3);
  });

  it("has listbox role and option roles", () => {
    const moves = makeMoves(3);
    render(<MoveListPanel moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
  });
});

// ═══════════════════════════════════════════════════════════════
// AdvantageChart
// ═══════════════════════════════════════════════════════════════

describe("AdvantageChart", () => {
  it("returns null when no moves", () => {
    const { container } = render(
      <AdvantageChart moves={[]} currentMove={0} onJumpTo={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders chart when moves exist", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("advantage-chart")).toBeInTheDocument();
  });

  it("renders midline", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("chart-midline")).toBeInTheDocument();
  });

  it("renders polyline", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("chart-line")).toBeInTheDocument();
  });

  it("renders current move marker", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={3} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("chart-marker")).toBeInTheDocument();
    expect(screen.getByTestId("chart-marker-dot")).toBeInTheDocument();
  });

  it("does not render marker at move 0", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={0} onJumpTo={vi.fn()} />);
    expect(screen.queryByTestId("chart-marker")).not.toBeInTheDocument();
  });

  it("renders quality dots for notable moves", () => {
    const moves = makeMoves(10);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    // Move 3 (index 2) is brilliant
    expect(screen.getByTestId("quality-dot-3")).toBeInTheDocument();
    // Move 6 (index 5) is blunder
    expect(screen.getByTestId("quality-dot-6")).toBeInTheDocument();
  });

  it("renders clickable overlay area", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByTestId("chart-click-area")).toBeInTheDocument();
  });

  it("renders axis labels (Red/Black)", () => {
    const moves = makeMoves(5);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    expect(screen.getByText("Red")).toBeInTheDocument();
    expect(screen.getByText("Black")).toBeInTheDocument();
  });

  it("quality dots have correct colors", () => {
    const moves = makeMoves(10);
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    // Brilliant = gold #FFD700
    const brilliantDot = screen.getByTestId("quality-dot-3");
    expect(brilliantDot).toHaveAttribute("fill", "#FFD700");
    // Blunder = red #EF4444
    const blunderDot = screen.getByTestId("quality-dot-6");
    expect(blunderDot).toHaveAttribute("fill", "#EF4444");
  });
});

// ═══════════════════════════════════════════════════════════════
// MaterialDisplay
// ═══════════════════════════════════════════════════════════════

describe("MaterialDisplay", () => {
  it("renders with starting position FEN", () => {
    render(<MaterialDisplay fen={STARTING_FEN} />);
    expect(screen.getByTestId("material-display")).toBeInTheDocument();
  });

  it("shows Red and Black material rows", () => {
    render(<MaterialDisplay fen={STARTING_FEN} />);
    expect(screen.getByTestId("material-red")).toBeInTheDocument();
    expect(screen.getByTestId("material-black")).toBeInTheDocument();
  });

  it("displays Chinese piece names for Red", () => {
    render(<MaterialDisplay fen={STARTING_FEN} />);
    const redRow = screen.getByTestId("material-red");
    // Red should have 車 (Chariot), 馬 (Horse), 相 (Elephant), 仕 (Advisor), 炮 (Cannon), 兵 (Soldier)
    expect(redRow.textContent).toContain("車");
    expect(redRow.textContent).toContain("馬");
    expect(redRow.textContent).toContain("炮");
    expect(redRow.textContent).toContain("兵");
  });

  it("displays Chinese piece names for Black", () => {
    render(<MaterialDisplay fen={STARTING_FEN} />);
    const blackRow = screen.getByTestId("material-black");
    // Black should have 象 (Elephant), 士 (Advisor), 砲 (Cannon), 卒 (Soldier)
    expect(blackRow.textContent).toContain("象");
    expect(blackRow.textContent).toContain("士");
    expect(blackRow.textContent).toContain("砲");
    expect(blackRow.textContent).toContain("卒");
  });

  it("shows equal totals for starting position", () => {
    render(<MaterialDisplay fen={STARTING_FEN} />);
    const redTotal = screen.getByTestId("material-red-total");
    const blackTotal = screen.getByTestId("material-black-total");
    // Both should be equal — same material
    expect(redTotal.textContent).toBe(blackTotal.textContent);
  });

  it("highlights Red total when Red has material advantage", () => {
    // FEN with Black missing a Chariot (r=90cp)
    const fen = "1nbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    render(<MaterialDisplay fen={fen} />);
    const redTotal = screen.getByTestId("material-red-total");
    // Red total should be colored red (advantage)
    expect(redTotal.style.color).toBe("rgb(239, 68, 68)");
  });

  it("highlights Black total when Black has material advantage", () => {
    // FEN with Red missing a Chariot (R=90cp)
    const fen = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/1NBAKABNR w - - 0 1";
    render(<MaterialDisplay fen={fen} />);
    const blackTotal = screen.getByTestId("material-black-total");
    expect(blackTotal.style.color).toBe("rgb(99, 102, 241)");
  });
});

// ═══════════════════════════════════════════════════════════════
// ReplayError
// ═══════════════════════════════════════════════════════════════

describe("ReplayError", () => {
  it("renders error message", () => {
    render(<ReplayError onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-error")).toBeInTheDocument();
    expect(screen.getByText("Replay data is invalid")).toBeInTheDocument();
    expect(screen.getByText("or corrupted.")).toBeInTheDocument();
  });

  it("renders back button", () => {
    render(<ReplayError onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-error-back")).toHaveTextContent("← Back to Game");
  });

  it("calls onBack when back button clicked", () => {
    const fn = vi.fn();
    render(<ReplayError onBack={fn} />);
    fireEvent.click(screen.getByTestId("replay-error-back"));
    expect(fn).toHaveBeenCalledOnce();
  });
});

// ═══════════════════════════════════════════════════════════════
// ReplayViewer (Integration)
// ═══════════════════════════════════════════════════════════════

describe("ReplayViewer", () => {
  it("renders error state when replay is null", () => {
    render(<ReplayViewer replay={null} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-error")).toBeInTheDocument();
  });

  it("renders error state when error prop is true", () => {
    render(<ReplayViewer replay={makeReplay()} error={true} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-error")).toBeInTheDocument();
  });

  it("renders replay viewer with valid replay", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-viewer")).toBeInTheDocument();
  });

  it("shows back button in header", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-back")).toHaveTextContent("← Back to Game");
  });

  it("calls onBack when back button clicked", () => {
    const fn = vi.fn();
    render(<ReplayViewer replay={makeReplay()} onBack={fn} />);
    fireEvent.click(screen.getByTestId("replay-back"));
    expect(fn).toHaveBeenCalledOnce();
  });

  it("shows player names in header", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const header = screen.getByTestId("replay-header");
    expect(header.textContent).toContain("Philosopher");
    expect(header.textContent).toContain("Tactician");
  });

  it("shows result text in header", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-result")).toHaveTextContent(/wins by checkmate/i);
  });

  it("shows human side context for play mode", () => {
    const replay = makeReplay();
    replay.mode = "play";
    replay.humanSide = "red";
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    const header = screen.getByTestId("replay-header");
    expect(header.textContent).toContain("You played as Red");
  });

  it("renders playback controls", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("playback-controls")).toBeInTheDocument();
  });

  it("renders move list", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("move-list")).toBeInTheDocument();
  });

  it("renders advantage chart", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("advantage-chart")).toBeInTheDocument();
  });

  it("renders material display", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("material-display")).toBeInTheDocument();
  });

  it("starts at move 0 with starting position", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 10");
  });

  it("step forward advances current move", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");
  });

  it("step back decreases current move", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    // Go forward twice
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 2 / 10");
    // Go back once
    fireEvent.click(screen.getByTestId("btn-step-back"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");
  });

  it("jump to start resets to move 0", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    fireEvent.click(screen.getByTestId("btn-jump-start"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 10");
  });

  it("jump to end goes to last move", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-jump-end"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 10 / 10");
  });

  it("slider changes move position", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.change(screen.getByTestId("move-slider"), { target: { value: "7" } });
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 7 / 10");
  });

  it("clicking move list row jumps to that move", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("move-row-5"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 5 / 10");
  });

  it("current move is highlighted in move list", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(screen.getByTestId("move-row-1")).toHaveAttribute("aria-selected", "true");
  });

  it("has region role with aria-label", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByRole("region")).toHaveAttribute("aria-label", "Game replay viewer");
  });

  it("has tabIndex for keyboard focus", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-viewer")).toHaveAttribute("tabindex", "0");
  });

  it("draw result shows correct text", () => {
    const replay = makeReplay();
    replay.result = { winner: "draw", reason: "stalemate" };
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    expect(screen.getByTestId("replay-result")).toHaveTextContent("Draw by stalemate");
  });
});

// ═══════════════════════════════════════════════════════════════
// Keyboard Shortcuts
// ═══════════════════════════════════════════════════════════════

describe("Keyboard shortcuts", () => {
  it("ArrowRight steps forward", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    fireEvent.keyDown(viewer, { key: "ArrowRight" });
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");
  });

  it("ArrowLeft steps back", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    // First go forward
    fireEvent.keyDown(viewer, { key: "ArrowRight" });
    fireEvent.keyDown(viewer, { key: "ArrowRight" });
    // Then back
    fireEvent.keyDown(viewer, { key: "ArrowLeft" });
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");
  });

  it("Home jumps to start", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    fireEvent.keyDown(viewer, { key: "ArrowRight" });
    fireEvent.keyDown(viewer, { key: "ArrowRight" });
    fireEvent.keyDown(viewer, { key: "Home" });
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 10");
  });

  it("End jumps to end", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    fireEvent.keyDown(viewer, { key: "End" });
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 10 / 10");
  });

  it("Space toggles auto-play", () => {
    vi.useFakeTimers();
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    // Toggle on
    fireEvent.keyDown(viewer, { key: " " });
    expect(screen.getByTestId("btn-auto-play")).toHaveTextContent("⏸");
    // Toggle off
    fireEvent.keyDown(viewer, { key: " " });
    expect(screen.getByTestId("btn-auto-play")).toHaveTextContent("▶|");
    vi.useRealTimers();
  });

  it("does not step past total moves", () => {
    const replay = makeReplay(3);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    // Press right 10 times — should cap at 3
    for (let i = 0; i < 10; i++) {
      fireEvent.keyDown(viewer, { key: "ArrowRight" });
    }
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 3 / 3");
  });

  it("does not step before move 0", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    const viewer = screen.getByTestId("replay-viewer");
    fireEvent.keyDown(viewer, { key: "ArrowLeft" });
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 10");
  });
});

// ═══════════════════════════════════════════════════════════════
// Auto-play
// ═══════════════════════════════════════════════════════════════

describe("Auto-play", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("advances moves at default speed", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    // Start auto-play
    fireEvent.click(screen.getByTestId("btn-auto-play"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 10");

    // Advance one interval
    act(() => vi.advanceTimersByTime(DEFAULT_PLAYBACK_SPEED));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");

    // Advance another
    act(() => vi.advanceTimersByTime(DEFAULT_PLAYBACK_SPEED));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 2 / 10");
  });

  it("stops at end of moves", () => {
    const replay = makeReplay(3);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-auto-play"));

    // Advance past all moves
    act(() => vi.advanceTimersByTime(DEFAULT_PLAYBACK_SPEED * 5));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 3 / 3");
    // Should have stopped playing
    expect(screen.getByTestId("btn-auto-play")).toHaveTextContent("▶|");
  });

  it("pauses when auto-play button clicked again", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-auto-play"));
    act(() => vi.advanceTimersByTime(DEFAULT_PLAYBACK_SPEED));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");

    // Pause
    fireEvent.click(screen.getByTestId("btn-auto-play"));
    act(() => vi.advanceTimersByTime(DEFAULT_PLAYBACK_SPEED * 5));
    // Should stay at move 1
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");
  });

  it("respects speed change during auto-play", () => {
    render(<ReplayViewer replay={makeReplay()} onBack={vi.fn()} />);
    // Change to fast (500ms)
    fireEvent.change(screen.getByTestId("speed-selector"), { target: { value: "500" } });
    fireEvent.click(screen.getByTestId("btn-auto-play"));

    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 10");
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 2 / 10");
  });
});

// ═══════════════════════════════════════════════════════════════
// Replay Types
// ═══════════════════════════════════════════════════════════════

describe("Replay types", () => {
  it("PLAYBACK_SPEEDS has 4 options", () => {
    expect(PLAYBACK_SPEEDS).toHaveLength(4);
  });

  it("PLAYBACK_SPEEDS are ordered fast to slow", () => {
    const values = PLAYBACK_SPEEDS.map((s) => s.value);
    expect(values[0]).toBeLessThan(values[1]);
    expect(values[1]).toBeLessThan(values[2]);
    expect(values[2]).toBeLessThan(values[3]);
  });

  it("DEFAULT_PLAYBACK_SPEED is 1000ms (Normal)", () => {
    expect(DEFAULT_PLAYBACK_SPEED).toBe(1000);
  });

  it("GameReplay interface shape is valid", () => {
    const replay = makeReplay();
    expect(replay.version).toBe(1);
    expect(replay.players.red.archetype).toBe("philosopher");
    expect(replay.players.black.archetype).toBe("tactician");
    expect(replay.moves).toHaveLength(10);
    expect(replay.result.winner).toBe("red");
    expect(replay.result.reason).toBe("checkmate");
  });
});

// ═══════════════════════════════════════════════════════════════
// Edge Cases
// ═══════════════════════════════════════════════════════════════

describe("Edge cases", () => {
  it("handles replay with 0 moves", () => {
    const replay = makeReplay(0);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 0");
    expect(screen.getByTestId("move-list-empty")).toBeInTheDocument();
  });

  it("handles replay with 1 move", () => {
    const replay = makeReplay(1);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 0 / 1");
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 1");
  });

  it("handles large eval values (clamped in chart)", () => {
    const moves: ReplayMove[] = [
      { ucci: "h2e2", eval: 1000 },
      { ucci: "b9c7", eval: -800 },
    ];
    render(<AdvantageChart moves={moves} currentMove={1} onJumpTo={vi.fn()} />);
    // Should render without error (evals clamped to ±500)
    expect(screen.getByTestId("chart-line")).toBeInTheDocument();
  });

  it("ReplayViewer does not render chart for 0-move replay", () => {
    const replay = makeReplay(0);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    expect(screen.queryByTestId("advantage-chart")).not.toBeInTheDocument();
  });
});

// ═══════════════════════════════════════════════════════════════
// Replay sounds
// ═══════════════════════════════════════════════════════════════

describe("Replay sounds", () => {
  it("plays 'move' sound on step forward", () => {
    const playSound = vi.fn();
    const replay = makeReplay(5);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} playSound={playSound} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(playSound).toHaveBeenCalledWith("move");
  });

  it("plays 'capture' sound for capture moves", () => {
    const playSound = vi.fn();
    const replay: GameReplay = {
      ...makeReplay(3),
      moves: [
        { ucci: "h2e2", eval: 10, isCapture: true },
        { ucci: "b9c7", eval: -5 },
        { ucci: "h0g2", eval: 15 },
      ],
    };
    render(<ReplayViewer replay={replay} onBack={vi.fn()} playSound={playSound} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(playSound).toHaveBeenCalledWith("capture");
  });

  it("plays 'check' sound for check moves (overrides capture)", () => {
    const playSound = vi.fn();
    const replay: GameReplay = {
      ...makeReplay(3),
      moves: [
        { ucci: "h2e2", eval: 10, isCheck: true, isCapture: true },
        { ucci: "b9c7", eval: -5 },
        { ucci: "h0g2", eval: 15 },
      ],
    };
    render(<ReplayViewer replay={replay} onBack={vi.fn()} playSound={playSound} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(playSound).toHaveBeenCalledWith("check");
  });

  it("does not play sound on step back", () => {
    const playSound = vi.fn();
    const replay = makeReplay(5);
    render(<ReplayViewer replay={replay} onBack={vi.fn()} playSound={playSound} />);
    // Step forward first
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    playSound.mockClear();
    // Step back
    fireEvent.click(screen.getByTestId("btn-step-back"));
    expect(playSound).not.toHaveBeenCalled();
  });

  it("does not play sound when playSound not provided", () => {
    const replay = makeReplay(5);
    // No playSound prop — should not throw
    render(<ReplayViewer replay={replay} onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId("btn-step-forward"));
    expect(screen.getByTestId("move-counter")).toHaveTextContent("Move 1 / 5");
  });
});
