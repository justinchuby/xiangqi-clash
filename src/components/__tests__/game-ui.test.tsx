/**
 * Tests for GameSetup, StatusBar, MoveHistory, and GameOverlay components.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { GameSetup } from "../GameSetup";
import { StatusBar } from "../StatusBar";
import { MoveHistory } from "../MoveHistory";
import { GameOverlay } from "../GameOverlay";
import type { MoveRecord, GameResult } from "../../types";

afterEach(() => {
  cleanup();
});

// === GameSetup ===

describe("GameSetup", () => {
  it("renders start button", () => {
    render(<GameSetup onStartGame={() => {}} />);
    expect(screen.getByRole("button", { name: /start game/i })).toBeInTheDocument();
  });

  it("renders title", () => {
    render(<GameSetup onStartGame={() => {}} />);
    expect(screen.getByRole("heading", { name: /xiangqi clash/i })).toBeInTheDocument();
  });

  it("calls onStartGame when button is clicked", () => {
    const onStart = vi.fn();
    render(<GameSetup onStartGame={onStart} />);
    fireEvent.click(screen.getByRole("button", { name: /start game/i }));
    expect(onStart).toHaveBeenCalledOnce();
  });
});

// === StatusBar ===

describe("StatusBar", () => {
  const baseProps = {
    status: "playing" as const,
    moveCount: 5,
    currentTurn: "red" as const,
    acpAvailable: true,
    isCheck: false,
    thinking: null,
    gameResult: null,
  };

  it("shows move count and turn during play", () => {
    render(<StatusBar {...baseProps} />);
    expect(screen.getByText("Move 5")).toBeInTheDocument();
    expect(screen.getByText("Red")).toBeInTheDocument();
  });

  it("shows Thinking... when AI is deliberating", () => {
    render(
      <StatusBar
        {...baseProps}
        thinking={{ player: "red", phase: "deliberation" }}
      />,
    );
    expect(screen.getByText("Thinking...")).toBeInTheDocument();
  });

  it("shows Moving... when AI is revealing", () => {
    render(
      <StatusBar
        {...baseProps}
        thinking={{ player: "black", phase: "revealing" }}
      />,
    );
    expect(screen.getByText("Moving...")).toBeInTheDocument();
  });

  it("shows Check! when in check", () => {
    render(<StatusBar {...baseProps} isCheck={true} />);
    expect(screen.getByText("Check!")).toBeInTheDocument();
  });

  it("shows Checkmate! on game over by checkmate", () => {
    render(
      <StatusBar
        {...baseProps}
        status="game_over"
        gameResult={{ winner: "red", reason: "checkmate" }}
      />,
    );
    expect(screen.getByText("Checkmate!")).toBeInTheDocument();
    expect(screen.getByText("5 moves")).toBeInTheDocument();
  });

  it("shows Stalemate on game over by stalemate", () => {
    render(
      <StatusBar
        {...baseProps}
        status="game_over"
        gameResult={{ winner: "draw", reason: "stalemate" }}
      />,
    );
    expect(screen.getByText("Stalemate")).toBeInTheDocument();
  });

  it("shows Draw (Repetition) on repetition", () => {
    render(
      <StatusBar
        {...baseProps}
        status="game_over"
        gameResult={{ winner: "draw", reason: "repetition" }}
      />,
    );
    expect(screen.getByText("Draw (Repetition)")).toBeInTheDocument();
  });

  it("shows Paused when paused", () => {
    render(<StatusBar {...baseProps} status="paused" />);
    expect(screen.getByText(/paused/i)).toBeInTheDocument();
  });

  it("shows correct ACP status text", () => {
    const { rerender } = render(<StatusBar {...baseProps} acpAvailable={true} />);
    expect(screen.getByText(/LLM Connected/)).toBeInTheDocument();

    rerender(<StatusBar {...baseProps} acpAvailable={false} />);
    expect(screen.getByText(/Engine Only/)).toBeInTheDocument();
  });

  it("shows Black turn correctly", () => {
    render(<StatusBar {...baseProps} currentTurn="black" />);
    expect(screen.getByText("Black")).toBeInTheDocument();
  });
});

// === MoveHistory ===

describe("MoveHistory", () => {
  const sampleMoves: MoveRecord[] = [
    {
      moveNumber: 1,
      ucci: "h2e2",
      fen: "test",
      evaluation: 0,
      player: "red",
      isCapture: false,
      isCheck: false,
      commentary: null,
      reasoning: null,
      thinkingTime: 1000,
      confidence: 0.8,
    },
    {
      moveNumber: 2,
      ucci: "h7e7",
      fen: "test2",
      evaluation: -10,
      player: "black",
      isCapture: true,
      isCheck: false,
      commentary: null,
      reasoning: null,
      thinkingTime: 800,
      confidence: 0.6,
    },
    {
      moveNumber: 3,
      ucci: "e2e6",
      fen: "test3",
      evaluation: 50,
      player: "red",
      isCapture: false,
      isCheck: true,
      commentary: null,
      reasoning: null,
      thinkingTime: 1200,
      confidence: 0.9,
    },
  ];

  it("renders empty state", () => {
    render(<MoveHistory moves={[]} />);
    expect(screen.getByText("No moves yet")).toBeInTheDocument();
  });

  it("renders moves in display format", () => {
    render(<MoveHistory moves={sampleMoves} />);
    expect(screen.getByText("H2-E2")).toBeInTheDocument();
    expect(screen.getByText("H7-E7")).toBeInTheDocument();
    expect(screen.getByText("E2-E6")).toBeInTheDocument();
  });

  it("renders correct number of move rows", () => {
    render(<MoveHistory moves={sampleMoves} />);
    // Each move has a unique UCCI display
    expect(screen.getAllByText(/^\d+\.$/)).toHaveLength(3);
  });

  it("shows side indicators (R for red, B for black)", () => {
    render(<MoveHistory moves={sampleMoves} />);
    expect(screen.getAllByText("R")).toHaveLength(2); // moves 1, 3
    expect(screen.getAllByText("B")).toHaveLength(1); // move 2
  });

  it("shows capture indicator on capturing moves", () => {
    render(<MoveHistory moves={sampleMoves} />);
    expect(screen.getAllByTitle("Capture")).toHaveLength(1);
  });

  it("shows check indicator on checking moves", () => {
    render(<MoveHistory moves={sampleMoves} />);
    expect(screen.getAllByTitle("Check")).toHaveLength(1);
  });

  it("renders header", () => {
    render(<MoveHistory moves={[]} />);
    expect(screen.getByText(/move history/i)).toBeInTheDocument();
  });

  it("quality badges have role=img and aria-label", () => {
    const movesWithQuality: MoveRecord[] = [
      {
        moveNumber: 1,
        ucci: "h2e2",
        fen: "test",
        evaluation: 200,
        player: "red",
        isCapture: false,
        isCheck: false,
        commentary: null,
        reasoning: null,
        thinkingTime: 1000,
        confidence: 0.8,
        quality: "brilliant" as const,
        evalDelta: 180,
      },
      {
        moveNumber: 2,
        ucci: "h7e7",
        fen: "test2",
        evaluation: -100,
        player: "black",
        isCapture: false,
        isCheck: false,
        commentary: null,
        reasoning: null,
        thinkingTime: 800,
        confidence: 0.6,
        quality: "blunder" as const,
        evalDelta: -300,
      },
    ];
    render(<MoveHistory moves={movesWithQuality} />);
    const badges = screen.getAllByRole("img");
    expect(badges.length).toBeGreaterThanOrEqual(2);
    expect(badges[0]).toHaveAttribute("aria-label", "Brilliant");
    expect(badges[1]).toHaveAttribute("aria-label", "Blunder");
  });
});

// === GameOverlay ===

describe("GameOverlay", () => {
  const baseProps = {
    capturedPieces: { red: [] as string[], black: [] as string[] },
    gameDuration: null,
    moveCount: 0,
    onResumeGame: () => {},
    onNewGame: () => {},
  };

  describe("paused state", () => {
    it("shows PAUSED text", () => {
      render(<GameOverlay {...baseProps} status="paused" result={null} />);
      expect(screen.getByText(/paused/i)).toBeInTheDocument();
    });

    it("shows Resume button and it calls onResumeGame", () => {
      const onResume = vi.fn();
      render(
        <GameOverlay
          {...baseProps}
          status="paused"
          result={null}
          onResumeGame={onResume}
        />,
      );
      const btn = screen.getByRole("button", { name: /resume/i });
      expect(btn).toBeInTheDocument();
      fireEvent.click(btn);
      expect(onResume).toHaveBeenCalledOnce();
    });
  });

  describe("game over — checkmate", () => {
    const checkmateResult: GameResult = { winner: "red", reason: "checkmate" };

    it("shows Checkmate! and winner", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={checkmateResult}
          moveCount={42}
        />,
      );
      expect(screen.getByText(/checkmate/i)).toBeInTheDocument();
      expect(screen.getByText(/red wins/i)).toBeInTheDocument();
    });

    it("shows Black Wins! when black wins", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={{ winner: "black", reason: "checkmate" }}
        />,
      );
      expect(screen.getByText(/black wins/i)).toBeInTheDocument();
    });

    it("shows move count in stats", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={checkmateResult}
          moveCount={42}
        />,
      );
      expect(screen.getByText("42")).toBeInTheDocument();
    });

    it("shows New Champions button that calls onNewGame", () => {
      const onNew = vi.fn();
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={checkmateResult}
          onNewGame={onNew}
        />,
      );
      const btn = screen.getByRole("button", { name: /new champions/i });
      expect(btn).toBeInTheDocument();
      fireEvent.click(btn);
      expect(onNew).toHaveBeenCalledOnce();
    });
  });

  describe("game over — draw", () => {
    it("shows Stalemate for stalemate", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={{ winner: "draw", reason: "stalemate" }}
        />,
      );
      expect(screen.getAllByText(/stalemate/i).length).toBeGreaterThanOrEqual(1);
    });

    it("shows Draw by Repetition", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={{ winner: "draw", reason: "repetition" }}
        />,
      );
      expect(screen.getAllByText(/draw.*repetition/i).length).toBeGreaterThanOrEqual(1);
    });

    it("shows draw emoji for draws", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={{ winner: "draw", reason: "stalemate" }}
        />,
      );
      expect(screen.getAllByText("🤝").length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("game over — stats", () => {
    it("shows duration when available", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={{ winner: "red", reason: "checkmate" }}
          gameDuration={125}
        />,
      );
      expect(screen.getByText("2m 05s")).toBeInTheDocument();
    });

    it("shows captured pieces as Chinese characters", () => {
      render(
        <GameOverlay
          {...baseProps}
          status="game_over"
          result={{ winner: "red", reason: "checkmate" }}
          capturedPieces={{ red: ["r", "c"], black: ["p"] }}
        />,
      );
      expect(screen.getByText("車 炮")).toBeInTheDocument();
      expect(screen.getByText("卒")).toBeInTheDocument();
    });
  });

  it("returns null for non-overlay status", () => {
    const { container } = render(
      <GameOverlay
        {...baseProps}
        status={"playing" as "paused"}
        result={null}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});
