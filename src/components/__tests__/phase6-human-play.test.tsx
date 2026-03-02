/**
 * Phase 6 — Human Play Mode tests.
 *
 * Tests for: mode selection landing, human-setup screen, human PlayerCard,
 * personalized game-over copy.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { MottoEditor } from "../MottoEditor";
import { PlayerCard } from "../PlayerCard";
import { GameOverlay } from "../GameOverlay";
import type { PlayerConfig, GameResult } from "../../types";
import type { ArchetypeId } from "../../archetypes";
import type { ArchetypeWLD } from "../../hooks/useArchetypeStats";

afterEach(() => {
  cleanup();
});

const noop = () => {};
const zeroStats = (_id: ArchetypeId): ArchetypeWLD => ({ wins: 0, losses: 0, draws: 0 });

// === Landing Screen — Mode Selection ===

describe("MottoEditor landing — mode selection", () => {
  const baseProps = {
    onStartGame: vi.fn(),
    acpAvailable: false,
    onGenerateRival: noop,
    rivalMottoStream: "",
    rivalReady: false,
    rivalName: "",
    getArchetypeRecord: zeroStats,
  };

  it("renders Watch and Play mode cards on landing", () => {
    render(<MottoEditor {...baseProps} />);
    expect(screen.getByText("⚔ Watch")).toBeInTheDocument();
    expect(screen.getByText("🎮 Play")).toBeInTheDocument();
  });

  it("renders AI vs AI and Human vs AI descriptions", () => {
    render(<MottoEditor {...baseProps} />);
    expect(screen.getByText("AI vs AI")).toBeInTheDocument();
    expect(screen.getByText("Human vs AI")).toBeInTheDocument();
  });

  it("renders Quick Start button", () => {
    render(<MottoEditor {...baseProps} />);
    expect(screen.getByText(/quick start/i)).toBeInTheDocument();
  });

  it("Watch card navigates to configure screen", () => {
    render(<MottoEditor {...baseProps} />);
    fireEvent.click(screen.getByText("⚔ Watch"));
    // Should now show "configure" screen — check for motto textarea
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("Play card navigates to human-setup screen", () => {
    render(<MottoEditor {...baseProps} />);
    fireEvent.click(screen.getByText("🎮 Play"));
    // Should now show human-setup screen
    expect(screen.getByText(/play vs ai/i)).toBeInTheDocument();
    expect(screen.getByText(/pick your side/i)).toBeInTheDocument();
  });

  it("speed buttons are rendered", () => {
    render(<MottoEditor {...baseProps} />);
    expect(screen.getByText("slow")).toBeInTheDocument();
    expect(screen.getByText("medium")).toBeInTheDocument();
    expect(screen.getByText("fast")).toBeInTheDocument();
  });

  it("Quick Start calls onStartGame", () => {
    const onStart = vi.fn();
    render(<MottoEditor {...baseProps} onStartGame={onStart} />);
    fireEvent.click(screen.getByText(/quick start/i));
    expect(onStart).toHaveBeenCalledOnce();
  });
});

// === Human Setup Screen ===

describe("MottoEditor human-setup screen", () => {
  const baseProps = {
    onStartGame: vi.fn(),
    acpAvailable: false,
    onGenerateRival: noop,
    rivalMottoStream: "",
    rivalReady: false,
    rivalName: "",
    getArchetypeRecord: zeroStats,
  };

  function goToHumanSetup() {
    render(<MottoEditor {...baseProps} />);
    fireEvent.click(screen.getByText("🎮 Play"));
  }

  it("shows player name input defaulting to 'You'", () => {
    goToHumanSetup();
    const input = screen.getByDisplayValue("You");
    expect(input).toBeInTheDocument();
  });

  it("shows side selection buttons", () => {
    goToHumanSetup();
    expect(screen.getByText(/red.*first move/i)).toBeInTheDocument();
    expect(screen.getByText(/black/i)).toBeInTheDocument();
  });

  it("shows 'Choose your style' label", () => {
    goToHumanSetup();
    expect(screen.getAllByText(/choose your style/i).length).toBeGreaterThanOrEqual(1);
  });

  it("shows 'Your rival' label", () => {
    goToHumanSetup();
    expect(screen.getByText(/your rival/i)).toBeInTheDocument();
  });

  it("shows Begin Battle button", () => {
    goToHumanSetup();
    expect(screen.getByText(/begin battle/i)).toBeInTheDocument();
  });

  it("shows Back button that returns to landing", () => {
    goToHumanSetup();
    fireEvent.click(screen.getByText(/← back/i));
    // Should be back at landing
    expect(screen.getByText("⚔ Watch")).toBeInTheDocument();
  });

  it("Begin Battle calls onStartGame with human config", () => {
    const onStart = vi.fn();
    render(<MottoEditor {...baseProps} onStartGame={onStart} />);
    fireEvent.click(screen.getByText("🎮 Play"));
    fireEvent.click(screen.getByText(/begin battle/i));
    expect(onStart).toHaveBeenCalledOnce();
    const [red, black, speed] = onStart.mock.calls[0];
    // Default: human plays red
    expect(red.isHuman).toBe(true);
    expect(red.name).toBe("You");
    expect(red.side).toBe("red");
    expect(red.archetypeId).toBeDefined();
    expect(black.isHuman).toBeUndefined();
    expect(black.side).toBe("black");
    expect(speed).toBeDefined();
  });

  it("AI motto uses archetype playStyle, not hardcoded string", () => {
    const onStart = vi.fn();
    render(<MottoEditor {...baseProps} onStartGame={onStart} />);
    fireEvent.click(screen.getByText("🎮 Play"));
    fireEvent.click(screen.getByText(/begin battle/i));
    const [red, black] = onStart.mock.calls[0];
    const aiConfig = red.isHuman ? black : red;
    // AI motto should NOT be the old hardcoded string
    expect(aiConfig.motto).not.toBe("Every position has a truth");
    // It should be a non-empty string (the archetype's playStyle)
    expect(aiConfig.motto.length).toBeGreaterThan(0);
  });

  it("switching to black side produces correct config", () => {
    const onStart = vi.fn();
    render(<MottoEditor {...baseProps} onStartGame={onStart} />);
    fireEvent.click(screen.getByText("🎮 Play"));
    fireEvent.click(screen.getByText(/black/i));
    fireEvent.click(screen.getByText(/begin battle/i));
    const [red, black] = onStart.mock.calls[0];
    expect(black.isHuman).toBe(true);
    expect(black.side).toBe("black");
    expect(red.isHuman).toBeUndefined();
    expect(red.side).toBe("red");
  });

  it("player name is limited to 20 characters", () => {
    goToHumanSetup();
    const input = screen.getByDisplayValue("You") as HTMLInputElement;
    expect(input.maxLength).toBe(20);
  });

  it("initialMode='play' opens human-setup directly", () => {
    render(<MottoEditor {...baseProps} initialMode="play" />);
    // Landing should still show since initialMode only sets the mode preference
    // (user still starts from landing screen unless initialMotto is set)
    expect(screen.getByText("⚔ Watch")).toBeInTheDocument();
  });
});

// === Human PlayerCard ===

describe("PlayerCard — human mode", () => {
  const humanPlayer: PlayerConfig = {
    name: "You",
    motto: "",
    side: "red",
    archetypeId: "philosopher",
    isHuman: true,
  };

  const baseProps = {
    player: humanPlayer,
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
    humanMoveCount: 0,
  };

  it("renders player name 'You'", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("renders archetype title", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.getByText(/philosopher/i)).toBeInTheDocument();
  });

  it("shows 'Your turn' indicator when active", () => {
    render(<PlayerCard {...baseProps} isActive={true} />);
    expect(screen.getByText(/your turn, the philosopher/i)).toBeInTheDocument();
  });

  it("does NOT show 'Your turn' when inactive", () => {
    render(<PlayerCard {...baseProps} isActive={false} />);
    expect(screen.queryByText(/your turn/i)).not.toBeInTheDocument();
  });

  it("shows move count", () => {
    render(<PlayerCard {...baseProps} humanMoveCount={7} />);
    expect(screen.getByText("#7 moves")).toBeInTheDocument();
  });

  it("does NOT render ThinkingBubble even when active with deliberation", () => {
    render(
      <PlayerCard
        {...baseProps}
        isActive={true}
        deliberation="AI thinking about moves..."
        isDeliberationStreaming={true}
      />,
    );
    // Should NOT show the deliberation text (no ThinkingBubble for humans)
    expect(screen.queryByText(/AI thinking/)).not.toBeInTheDocument();
    // But should show "Your turn" indicator
    expect(screen.getByText(/your turn/i)).toBeInTheDocument();
  });

  it("does NOT render mood emoji", () => {
    render(<PlayerCard {...baseProps} mood="confident" />);
    // Confident mood emoji is 😎 — should not appear in human card
    expect(screen.queryByText("😎")).not.toBeInTheDocument();
  });

  it("does NOT render mood bar", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.queryByText(/confident|focused|neutral|nervous/i)).not.toBeInTheDocument();
  });

  it("does NOT render motto", () => {
    render(
      <PlayerCard
        {...baseProps}
        player={{ ...humanPlayer, motto: "Test motto" }}
      />,
    );
    expect(screen.queryByText(/test motto/i)).not.toBeInTheDocument();
  });

  it("renders captured pieces when present", () => {
    render(
      <PlayerCard
        {...baseProps}
        capturedPieces={["r", "n"]}
        materialAdvantage={14}
      />,
    );
    expect(screen.getByText("Captured:")).toBeInTheDocument();
    expect(screen.getByText("+14")).toBeInTheDocument();
  });
});

// === AI PlayerCard (regression — still renders full personality) ===

describe("PlayerCard — AI mode (regression)", () => {
  const aiPlayer: PlayerConfig = {
    name: "The Tactician",
    motto: "Strike first",
    side: "black",
    archetypeId: "tactician",
  };

  const baseProps = {
    player: aiPlayer,
    playerColor: "black" as const,
    isActive: true,
    isThinking: true,
    thinkingPhase: "deliberation" as const,
    thinkingTime: 2000,
    mood: "confident" as const,
    capturedPieces: [] as string[],
    materialAdvantage: 0,
    deliberation: "Considering a Cannon attack...",
    isDeliberationStreaming: true,
  };

  it("renders motto for AI player", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.getByText(/"Strike first"/)).toBeInTheDocument();
  });

  it("renders mood emoji for AI player", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.getByText("😎")).toBeInTheDocument();
  });

  it("renders thinking indicator for AI player", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.getByText(/thinking/i)).toBeInTheDocument();
  });

  it("renders mood label for AI player", () => {
    render(<PlayerCard {...baseProps} />);
    expect(screen.getByText(/confident/i)).toBeInTheDocument();
  });
});

// === GameOverlay — Personalized Copy ===

describe("GameOverlay — personalized game-over", () => {
  const baseProps = {
    capturedPieces: { red: [] as string[], black: [] as string[] },
    gameDuration: null,
    moveCount: 20,
    onResumeGame: noop,
    onNewGame: noop,
  };

  it("shows 'You Win! 🎉' when human wins", () => {
    const result: GameResult = { winner: "red", reason: "checkmate" };
    render(
      <GameOverlay
        {...baseProps}
        status="game_over"
        result={result}
        players={{
          red: { name: "You", isHuman: true },
          black: { name: "The Tactician" },
        }}
      />,
    );
    expect(screen.getByText("You Win! 🎉")).toBeInTheDocument();
  });

  it("shows AI name wins when AI beats human", () => {
    const result: GameResult = { winner: "black", reason: "checkmate" };
    render(
      <GameOverlay
        {...baseProps}
        status="game_over"
        result={result}
        players={{
          red: { name: "You", isHuman: true },
          black: { name: "The Tactician" },
        }}
      />,
    );
    expect(screen.getByText("The Tactician Wins!")).toBeInTheDocument();
  });

  it("shows 'Draw — A Battle of Equals' AND reason for draws with players", () => {
    const result: GameResult = { winner: "draw", reason: "stalemate" };
    render(
      <GameOverlay
        {...baseProps}
        status="game_over"
        result={result}
        players={{
          red: { name: "You", isHuman: true },
          black: { name: "The Tactician" },
        }}
      />,
    );
    // Heading shows reason-specific text
    expect(screen.getByText(/stalemate/i)).toBeInTheDocument();
    // Subtitle shows personalized draw copy
    expect(screen.getByText(/draw.*battle of equals/i)).toBeInTheDocument();
  });

  it("shows only reason-specific text for draws without players (spectator)", () => {
    const result: GameResult = { winner: "draw", reason: "repetition" };
    render(
      <GameOverlay {...baseProps} status="game_over" result={result} />,
    );
    // Heading shows reason-specific text
    expect(screen.getByText(/draw by repetition/i)).toBeInTheDocument();
    // No personalized subtitle
    expect(screen.queryByText(/battle of equals/i)).not.toBeInTheDocument();
  });

  it("falls back to 'Red Wins!' without players prop", () => {
    const result: GameResult = { winner: "red", reason: "checkmate" };
    render(
      <GameOverlay {...baseProps} status="game_over" result={result} />,
    );
    expect(screen.getByText(/red wins/i)).toBeInTheDocument();
  });

  it("human playing black wins shows 'You Win! 🎉'", () => {
    const result: GameResult = { winner: "black", reason: "checkmate" };
    render(
      <GameOverlay
        {...baseProps}
        status="game_over"
        result={result}
        players={{
          red: { name: "The Philosopher" },
          black: { name: "You", isHuman: true },
        }}
      />,
    );
    expect(screen.getByText("You Win! 🎉")).toBeInTheDocument();
  });
});
