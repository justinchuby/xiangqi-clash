/**
 * Phase 9 Tests — Time Control Config, Clock Integration, Game-Over
 *
 * Covers: TimeControlSelector UI, useChessClock hook, clock ↔ game integration,
 * timeout → game-over, GameOverlay clock display, match history time fields.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { renderHook } from "@testing-library/react";

afterEach(() => cleanup());

// =============================================================================
// TimeControlSelector
// =============================================================================

describe("TimeControlSelector", () => {
  it("renders all 4 presets + custom button", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    render(<TimeControlSelector value="none" onChange={() => {}} />);
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(screen.getByText("Blitz")).toBeInTheDocument();
    expect(screen.getByText("Rapid")).toBeInTheDocument();
    expect(screen.getByText("Classical")).toBeInTheDocument();
    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("highlights the selected preset", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    const { container } = render(<TimeControlSelector value="rapid" onChange={() => {}} />);
    const rapidBtn = container.querySelector("[aria-checked='true']") as HTMLElement;
    expect(rapidBtn).not.toBeNull();
    expect(rapidBtn.textContent).toContain("Rapid");
  });

  it("calls onChange with correct config when preset clicked", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    const onChange = vi.fn();
    render(<TimeControlSelector value="none" onChange={onChange} />);
    fireEvent.click(screen.getByText("Blitz"));
    expect(onChange).toHaveBeenCalledWith("blitz", { initialTime: 180, increment: 2 });
  });

  it("calls onChange with rapid config", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    const onChange = vi.fn();
    render(<TimeControlSelector value="none" onChange={onChange} />);
    fireEvent.click(screen.getByText("Rapid"));
    expect(onChange).toHaveBeenCalledWith("rapid", { initialTime: 600, increment: 5 });
  });

  it("shows description for selected preset", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    render(<TimeControlSelector value="blitz" onChange={() => {}} />);
    expect(screen.getByText(/3 min \+ 2s/)).toBeInTheDocument();
  });

  it("shows custom sliders when Custom clicked", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    const onChange = vi.fn();
    render(<TimeControlSelector value="none" onChange={onChange} />);
    fireEvent.click(screen.getByText("Custom"));
    expect(screen.getByLabelText("Base time in minutes")).toBeInTheDocument();
    expect(screen.getByLabelText("Fischer increment in seconds")).toBeInTheDocument();
  });

  it("custom slider fires onChange with computed seconds", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    const onChange = vi.fn();
    render(<TimeControlSelector value="none" onChange={onChange} />);
    fireEvent.click(screen.getByText("Custom"));
    // Default custom is 10 min + 5s
    expect(onChange).toHaveBeenCalledWith("none", { initialTime: 600, increment: 5 });
  });

  it("has correct ARIA role for radiogroup", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    render(<TimeControlSelector value="none" onChange={() => {}} />);
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
  });

  it("None preset passes zero config", async () => {
    const { TimeControlSelector } = await import("../../components/TimeControlSelector");
    const onChange = vi.fn();
    render(<TimeControlSelector value="blitz" onChange={onChange} />);
    fireEvent.click(screen.getByText("None"));
    expect(onChange).toHaveBeenCalledWith("none", { initialTime: 0, increment: 0 });
  });
});

// =============================================================================
// useChessClock hook
// =============================================================================

describe("useChessClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns idle state when config has no time", async () => {
    const { useChessClock } = await import("../../hooks/useChessClock");
    const { result } = renderHook(() =>
      useChessClock({ initialTime: 0, increment: 0 }, "red", "red"),
    );
    const [snapshot] = result.current;
    expect(snapshot.isEnabled).toBe(false);
    expect(snapshot.state).toBe("idle");
  });

  it("starts with correct initial time", async () => {
    const { useChessClock } = await import("../../hooks/useChessClock");
    const { result } = renderHook(() =>
      useChessClock({ initialTime: 300, increment: 5 }, "red", "red"),
    );
    const [snapshot] = result.current;
    expect(snapshot.humanTimeMs).toBe(300_000);
    expect(snapshot.isEnabled).toBe(true);
    expect(snapshot.state).toBe("idle");
  });

  it("start transitions to running state", async () => {
    const { useChessClock } = await import("../../hooks/useChessClock");
    const { result } = renderHook(() =>
      useChessClock({ initialTime: 300, increment: 0 }, "red", "red"),
    );

    act(() => {
      result.current[1].start();
    });

    expect(result.current[0].state).toBe("running");
  });

  it("pause/resume transitions state correctly", async () => {
    const { useChessClock } = await import("../../hooks/useChessClock");
    const { result } = renderHook(() =>
      useChessClock({ initialTime: 300, increment: 0 }, "red", "red"),
    );

    act(() => result.current[1].start());
    expect(result.current[0].state).toBe("running");

    act(() => result.current[1].pause());
    expect(result.current[0].state).toBe("paused");

    act(() => result.current[1].resume());
    expect(result.current[0].state).toBe("running");
  });

  it("stop transitions to stopped state", async () => {
    const { useChessClock } = await import("../../hooks/useChessClock");
    const { result } = renderHook(() =>
      useChessClock({ initialTime: 300, increment: 0 }, "red", "red"),
    );

    act(() => result.current[1].start());
    act(() => result.current[1].stop());
    expect(result.current[0].state).toBe("stopped");
  });

  it("reset returns to initial state", async () => {
    const { useChessClock } = await import("../../hooks/useChessClock");
    const { result } = renderHook(() =>
      useChessClock({ initialTime: 300, increment: 0 }, "red", "red"),
    );

    act(() => result.current[1].start());
    act(() => result.current[1].reset());
    expect(result.current[0].state).toBe("idle");
    expect(result.current[0].humanTimeMs).toBe(300_000);
  });
});

// =============================================================================
// ClockDisplay
// =============================================================================

describe("ClockDisplay", () => {
  it("renders nothing when not enabled", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    const { container } = render(
      <ClockDisplay timeMs={60000} side="red" isHuman={true} isActive={false} lastIncrement={null} isEnabled={false} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders human countdown display", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    render(
      <ClockDisplay timeMs={120000} side="red" isHuman={true} isActive={true} lastIncrement={null} isEnabled={true} />,
    );
    expect(screen.getByTestId("clock-red")).toBeInTheDocument();
    expect(screen.getByTestId("clock-time-red").textContent).toBe("2:00");
  });

  it("renders AI elapsed display", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    render(
      <ClockDisplay timeMs={5300} side="black" isHuman={false} isActive={true} lastIncrement={null} isEnabled={true} />,
    );
    expect(screen.getByTestId("clock-black")).toBeInTheDocument();
    expect(screen.getByTestId("clock-time-black").textContent).toBe("5.3s");
  });

  it("shows increment flash", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    render(
      <ClockDisplay timeMs={120000} side="red" isHuman={true} isActive={true} lastIncrement={5} isEnabled={true} />,
    );
    expect(screen.getByTestId("increment-flash").textContent).toBe("+5s");
  });

  it("shows red color for low time (<=30s)", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    render(
      <ClockDisplay timeMs={15000} side="red" isHuman={true} isActive={true} lastIncrement={null} isEnabled={true} />,
    );
    const display = screen.getByTestId("clock-time-red");
    // jsdom normalizes hex to rgb
    expect(display.style.color).toBe("rgb(239, 68, 68)");
  });

  it("shows red color and pulse for critical time (<=10s)", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    render(
      <ClockDisplay timeMs={5000} side="red" isHuman={true} isActive={true} lastIncrement={null} isEnabled={true} />,
    );
    const display = screen.getByTestId("clock-time-red");
    // jsdom normalizes hex to rgb
    expect(display.style.color).toBe("rgb(239, 68, 68)");
    expect(display.style.animation).toContain("clock-pulse");
  });

  it("AI clock shows dash when not active", async () => {
    const { ClockDisplay } = await import("../../components/ClockDisplay");
    render(
      <ClockDisplay timeMs={0} side="black" isHuman={false} isActive={false} lastIncrement={null} isEnabled={true} />,
    );
    expect(screen.getByTestId("clock-time-black").textContent).toBe("—");
  });
});

// =============================================================================
// formatTime / formatElapsed
// =============================================================================

describe("ClockDisplay formatTime", () => {
  it("formats 0 as 0:00.0", async () => {
    const { formatTime } = await import("../../components/ClockDisplay");
    expect(formatTime(0)).toBe("0:00.0");
  });

  it("formats seconds < 10 with tenths", async () => {
    const { formatTime } = await import("../../components/ClockDisplay");
    expect(formatTime(5300)).toBe("5.3");
  });

  it("formats minutes:seconds for >= 10s", async () => {
    const { formatTime } = await import("../../components/ClockDisplay");
    expect(formatTime(120000)).toBe("2:00");
    expect(formatTime(65000)).toBe("1:05");
  });

  it("formatElapsed formats correctly", async () => {
    const { formatElapsed } = await import("../../components/ClockDisplay");
    expect(formatElapsed(12300)).toBe("12.3s");
    expect(formatElapsed(0)).toBe("0.0s");
  });
});

// =============================================================================
// GameOverlay timeout display
// =============================================================================

describe("GameOverlay timeout result", () => {
  it("shows Time's Up title for timeout game-over", async () => {
    const { GameOverlay } = await import("../../components/GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "black", reason: "timeout" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={180}
        moveCount={20}
        onResumeGame={() => {}}
        onNewGame={() => {}}
        players={{ red: { name: "You", isHuman: true }, black: { name: "AI", isHuman: false } }}
      />,
    );
    expect(screen.getByText("Time's Up! ⏰")).toBeInTheDocument();
  });

  it("shows ⏰ emoji for timeout", async () => {
    const { GameOverlay } = await import("../../components/GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "black", reason: "timeout" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={180}
        moveCount={20}
        onResumeGame={() => {}}
        onNewGame={() => {}}
      />,
    );
    expect(screen.getByText("⏰")).toBeInTheDocument();
  });

  it("shows clock state in game-over when enabled", async () => {
    const { GameOverlay } = await import("../../components/GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "red", reason: "checkmate" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={300}
        moveCount={40}
        onResumeGame={() => {}}
        onNewGame={() => {}}
        clockIsEnabled={true}
        clockHumanTimeMs={107000}
        clockAiElapsedMs={8300}
      />,
    );
    expect(screen.getByText("Your time:")).toBeInTheDocument();
    expect(screen.getByText("AI thinking:")).toBeInTheDocument();
    expect(screen.getByText("8.3s")).toBeInTheDocument();
  });

  it("does NOT show clock state when disabled", async () => {
    const { GameOverlay } = await import("../../components/GameOverlay");
    render(
      <GameOverlay
        status="game_over"
        result={{ winner: "red", reason: "checkmate" }}
        capturedPieces={{ red: [], black: [] }}
        gameDuration={300}
        moveCount={40}
        onResumeGame={() => {}}
        onNewGame={() => {}}
      />,
    );
    expect(screen.queryByText("Your time:")).not.toBeInTheDocument();
  });
});

// =============================================================================
// forceGameOver in useXiangqiGame
// =============================================================================

describe("useXiangqiGame forceGameOver", () => {
  it("exposes forceGameOver function", async () => {
    const { useXiangqiGame } = await import("../../hooks/useXiangqiGame");
    const { result } = renderHook(() => useXiangqiGame());
    expect(typeof result.current.forceGameOver).toBe("function");
  });

  it("forceGameOver sets game_over status with timeout reason", async () => {
    const { useXiangqiGame } = await import("../../hooks/useXiangqiGame");
    const { result } = renderHook(() => useXiangqiGame());

    act(() => {
      result.current.startGame();
    });
    expect(result.current.status).toBe("playing");

    act(() => {
      result.current.forceGameOver({ winner: "black", reason: "timeout" });
    });
    expect(result.current.status).toBe("game_over");
    expect(result.current.gameResult).toEqual({ winner: "black", reason: "timeout" });
  });
});

// =============================================================================
// TIME_PRESETS
// =============================================================================

describe("TIME_PRESETS", () => {
  it("blitz is 3min + 2s", async () => {
    const { TIME_PRESETS } = await import("../../hooks/useChessClock");
    expect(TIME_PRESETS.blitz).toEqual({ initialTime: 180, increment: 2 });
  });

  it("rapid is 10min + 5s", async () => {
    const { TIME_PRESETS } = await import("../../hooks/useChessClock");
    expect(TIME_PRESETS.rapid).toEqual({ initialTime: 600, increment: 5 });
  });

  it("classical is 30min + 0s", async () => {
    const { TIME_PRESETS } = await import("../../hooks/useChessClock");
    expect(TIME_PRESETS.classical).toEqual({ initialTime: 1800, increment: 0 });
  });

  it("none is 0 + 0", async () => {
    const { TIME_PRESETS } = await import("../../hooks/useChessClock");
    expect(TIME_PRESETS.none).toEqual({ initialTime: 0, increment: 0 });
  });
});
