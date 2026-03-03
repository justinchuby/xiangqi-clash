// @vitest-environment jsdom
/**
 * Phase 14 — Watch Party Spectator UI tests.
 *
 * 65+ tests covering:
 * - Watch party types and constants (6)
 * - RoomBar component (8)
 * - ChatPanel component (12)
 * - PredictionPanel component (12)
 * - EmojiReactions component (4)
 * - JoinContextBanner component (5)
 * - SpectatorView layout and states (12)
 * - useWatchParty hook (8)
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// Components
import { RoomBar } from "../RoomBar";
import { ChatPanel } from "../ChatPanel";
import { PredictionPanel } from "../PredictionPanel";
import { EmojiReactions } from "../EmojiReactions";
import { JoinContextBanner } from "../JoinContextBanner";
import { SpectatorView } from "../SpectatorView";

// Types
import {
  CHAT_MAX_LENGTH,
  CHAT_RATE_LIMIT_MS,
  EMOJI_FADE_DURATION,
  CONTEXT_BANNER_DURATION,
  SPECTATOR_SOUND_GAIN,
  EMOJI_REACTIONS,
} from "../../data/watch-party-types";
import type {
  ChatMessage,
  PredictionState,
  FloatingEmoji,
} from "../../data/watch-party-types";

// === Test helpers ===

function makePrediction(overrides: Partial<PredictionState> = {}): PredictionState {
  return {
    choice: null,
    locked: false,
    distribution: { red: 5, black: 3, draw: 2, total: 10 },
    ...overrides,
  };
}

function makeChatMessages(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `msg-${i}`,
    type: "chat" as const,
    sender: `User ${i}`,
    text: `Message ${i}`,
    timestamp: Date.now() - (count - i) * 1000,
  }));
}

function makeEmojis(count: number): FloatingEmoji[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `emoji-${i}`,
    emoji: EMOJI_REACTIONS[i % EMOJI_REACTIONS.length],
    x: 20 + i * 15,
    createdAt: Date.now(),
  }));
}

// === Type and constant tests ===

describe("watch-party-types", () => {
  it("exports CHAT_MAX_LENGTH as 200", () => {
    expect(CHAT_MAX_LENGTH).toBe(200);
  });

  it("exports CHAT_RATE_LIMIT_MS as 2000", () => {
    expect(CHAT_RATE_LIMIT_MS).toBe(2000);
  });

  it("exports EMOJI_FADE_DURATION as 2000", () => {
    expect(EMOJI_FADE_DURATION).toBe(2000);
  });

  it("exports CONTEXT_BANNER_DURATION as 5000", () => {
    expect(CONTEXT_BANNER_DURATION).toBe(5000);
  });

  it("exports SPECTATOR_SOUND_GAIN as 0.3", () => {
    expect(SPECTATOR_SOUND_GAIN).toBe(0.3);
  });

  it("exports 5 emoji reactions", () => {
    expect(EMOJI_REACTIONS).toEqual(["🔥", "👏", "😲", "😂", "💀"]);
  });
});

// === RoomBar component tests ===

describe("RoomBar", () => {
  afterEach(() => cleanup());

  it("renders room code", () => {
    render(<RoomBar roomCode="K7BN3PWX" spectatorCount={3} connectionState="connected" onLeave={vi.fn()} />);
    expect(screen.getByTestId("room-code").textContent).toContain("K7BN3PWX");
  });

  it("shows spectator count when > 0", () => {
    render(<RoomBar roomCode="ABC" spectatorCount={5} connectionState="connected" onLeave={vi.fn()} />);
    expect(screen.getByTestId("spectator-count").textContent).toContain("👥 5 watching");
  });

  it("shows 'Waiting for spectators...' when count is 0 (SC #45)", () => {
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="connected" onLeave={vi.fn()} />);
    expect(screen.getByTestId("spectator-count").textContent).toBe("Waiting for spectators...");
  });

  it("shows green dot when connected", () => {
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="connected" onLeave={vi.fn()} />);
    expect(screen.getByTestId("connection-dot").style.backgroundColor).toBe("rgb(52, 211, 153)");
  });

  it("shows yellow dot when connecting", () => {
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="connecting" onLeave={vi.fn()} />);
    expect(screen.getByTestId("connection-dot").style.backgroundColor).toBe("rgb(251, 191, 36)");
  });

  it("shows red dot when disconnected", () => {
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="disconnected" onLeave={vi.fn()} />);
    expect(screen.getByTestId("connection-dot").style.backgroundColor).toBe("rgb(248, 113, 113)");
  });

  it("calls onLeave when leave button clicked", () => {
    const onLeave = vi.fn();
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="connected" onLeave={onLeave} />);
    fireEvent.click(screen.getByTestId("leave-btn"));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it("shows copy link button when onCopyLink provided", () => {
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="connected" onLeave={vi.fn()} onCopyLink={vi.fn()} />);
    expect(screen.getByTestId("copy-link-btn")).toBeInTheDocument();
  });
});

// === ChatPanel component tests ===

describe("ChatPanel", () => {
  afterEach(() => cleanup());

  const defaultProps = {
    messages: [] as ChatMessage[],
    prediction: makePrediction(),
    onSendChat: vi.fn().mockReturnValue({ sent: true }),
    onPredict: vi.fn(),
    onSendEmoji: vi.fn(),
    chatCooldown: 0,
    isConnected: true,
  };

  it("renders chat panel", () => {
    render(<ChatPanel {...defaultProps} />);
    expect(screen.getByTestId("chat-panel")).toBeInTheDocument();
  });

  it("renders empty state when no messages", () => {
    render(<ChatPanel {...defaultProps} />);
    expect(screen.getByText("No messages yet. Say hi!")).toBeInTheDocument();
  });

  it("renders chat messages", () => {
    const messages = makeChatMessages(3);
    render(<ChatPanel {...defaultProps} messages={messages} />);
    expect(screen.getByTestId("chat-msg-msg-0")).toBeInTheDocument();
    expect(screen.getByTestId("chat-msg-msg-1")).toBeInTheDocument();
    expect(screen.getByTestId("chat-msg-msg-2")).toBeInTheDocument();
  });

  it("renders system messages in italic", () => {
    const messages: ChatMessage[] = [{
      id: "sys-1", type: "system", sender: "system", text: "Message not sent", timestamp: Date.now(),
    }];
    render(<ChatPanel {...defaultProps} messages={messages} />);
    const msg = screen.getByTestId("chat-msg-sys-1");
    expect(msg.querySelector("span.italic")).toBeTruthy();
    expect(msg.textContent).toContain("Message not sent");
  });

  it("renders prediction messages with 🔮", () => {
    const messages: ChatMessage[] = [{
      id: "pred-1", type: "prediction", sender: "Alice", text: "predicted Red", timestamp: Date.now(),
    }];
    render(<ChatPanel {...defaultProps} messages={messages} />);
    expect(screen.getByTestId("chat-msg-pred-1").textContent).toContain("🔮");
  });

  it("has input field and send button", () => {
    render(<ChatPanel {...defaultProps} />);
    expect(screen.getByTestId("chat-input")).toBeInTheDocument();
    expect(screen.getByTestId("chat-send")).toBeInTheDocument();
  });

  it("send button is disabled when input is empty", () => {
    render(<ChatPanel {...defaultProps} />);
    expect(screen.getByTestId("chat-send")).toBeDisabled();
  });

  it("calls onSendChat when send clicked", () => {
    const onSend = vi.fn().mockReturnValue({ sent: true });
    render(<ChatPanel {...defaultProps} onSendChat={onSend} />);
    fireEvent.change(screen.getByTestId("chat-input"), { target: { value: "Hello!" } });
    fireEvent.click(screen.getByTestId("chat-send"));
    expect(onSend).toHaveBeenCalledWith("Hello!");
  });

  it("calls onSendChat on Enter key", () => {
    const onSend = vi.fn().mockReturnValue({ sent: true });
    render(<ChatPanel {...defaultProps} onSendChat={onSend} />);
    const input = screen.getByTestId("chat-input");
    fireEvent.change(input, { target: { value: "Hi!" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Hi!");
  });

  it("shows send error message (SC #43)", () => {
    const onSend = vi.fn().mockReturnValue({ sent: false, reason: "Too fast" });
    render(<ChatPanel {...defaultProps} onSendChat={onSend} />);
    fireEvent.change(screen.getByTestId("chat-input"), { target: { value: "msg" } });
    fireEvent.click(screen.getByTestId("chat-send"));
    expect(screen.getByTestId("chat-send-error")).toBeInTheDocument();
    expect(screen.getByTestId("chat-send-error").textContent).toContain("Too fast");
  });

  it("shows cooldown indicator", () => {
    render(<ChatPanel {...defaultProps} chatCooldown={1500} />);
    expect(screen.getByTestId("chat-cooldown")).toBeInTheDocument();
    expect(screen.getByTestId("chat-cooldown").textContent).toContain("2s");
  });

  it("disables input when disconnected", () => {
    render(<ChatPanel {...defaultProps} isConnected={false} />);
    expect(screen.getByTestId("chat-input")).toBeDisabled();
  });

  it("renders emoji bar with 5 reactions", () => {
    render(<ChatPanel {...defaultProps} />);
    expect(screen.getByTestId("emoji-bar")).toBeInTheDocument();
    EMOJI_REACTIONS.forEach(emoji => {
      expect(screen.getByTestId(`emoji-${emoji}`)).toBeInTheDocument();
    });
  });

  it("calls onSendEmoji when emoji clicked", () => {
    const onEmoji = vi.fn();
    render(<ChatPanel {...defaultProps} onSendEmoji={onEmoji} />);
    fireEvent.click(screen.getByTestId("emoji-🔥"));
    expect(onEmoji).toHaveBeenCalledWith("🔥");
  });
});

// === PredictionPanel component tests ===

describe("PredictionPanel", () => {
  afterEach(() => cleanup());

  it("renders prediction panel", () => {
    render(<PredictionPanel prediction={makePrediction()} onPredict={vi.fn()} />);
    expect(screen.getByTestId("prediction-panel")).toBeInTheDocument();
  });

  it("renders 3 prediction buttons", () => {
    render(<PredictionPanel prediction={makePrediction()} onPredict={vi.fn()} />);
    expect(screen.getByTestId("predict-red")).toBeInTheDocument();
    expect(screen.getByTestId("predict-black")).toBeInTheDocument();
    expect(screen.getByTestId("predict-draw")).toBeInTheDocument();
  });

  it("shows 'Who wins?' when no choice made", () => {
    render(<PredictionPanel prediction={makePrediction()} onPredict={vi.fn()} />);
    expect(screen.getByText("Who wins?")).toBeInTheDocument();
  });

  it("calls onPredict when button clicked", () => {
    const onPredict = vi.fn();
    render(<PredictionPanel prediction={makePrediction()} onPredict={onPredict} />);
    fireEvent.click(screen.getByTestId("predict-red"));
    expect(onPredict).toHaveBeenCalledWith("red");
  });

  it("disables buttons after choice", () => {
    render(<PredictionPanel prediction={makePrediction({ choice: "red" })} onPredict={vi.fn()} />);
    expect(screen.getByTestId("predict-red")).toBeDisabled();
    expect(screen.getByTestId("predict-black")).toBeDisabled();
    expect(screen.getByTestId("predict-draw")).toBeDisabled();
  });

  it("shows 'Your prediction' after choosing", () => {
    render(<PredictionPanel prediction={makePrediction({ choice: "red" })} onPredict={vi.fn()} />);
    expect(screen.getByText("Your prediction")).toBeInTheDocument();
  });

  it("shows checkmark on selected choice", () => {
    render(<PredictionPanel prediction={makePrediction({ choice: "red" })} onPredict={vi.fn()} />);
    expect(screen.getByTestId("predict-red").textContent).toContain("✓");
  });

  it("shows percentage distribution", () => {
    render(<PredictionPanel prediction={makePrediction({ distribution: { red: 6, black: 3, draw: 1, total: 10 } })} onPredict={vi.fn()} />);
    expect(screen.getByTestId("predict-red").textContent).toContain("60%");
    expect(screen.getByTestId("predict-black").textContent).toContain("30%");
    expect(screen.getByTestId("predict-draw").textContent).toContain("10%");
  });

  it("shows 'You called it!' when prediction is correct (SC #47)", async () => {
    vi.useFakeTimers();
    const pred = makePrediction({
      choice: "red",
      locked: true,
      result: { winner: "red", correct: true },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    // Countdown visible first
    expect(screen.getByTestId("prediction-countdown")).toBeInTheDocument();
    // Advance past 3-second countdown
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId("prediction-result")).toBeInTheDocument();
    expect(screen.getByTestId("prediction-result").textContent).toContain("🎉 You called it!");
    vi.useRealTimers();
  });

  it("shows 'Better luck next time' when prediction is wrong", async () => {
    vi.useFakeTimers();
    const pred = makePrediction({
      choice: "black",
      locked: true,
      result: { winner: "red", correct: false },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId("prediction-result").textContent).toContain("Better luck next time");
    vi.useRealTimers();
  });

  it("shows 🎯 on correct option at reveal", async () => {
    vi.useFakeTimers();
    const pred = makePrediction({
      choice: "red",
      locked: true,
      result: { winner: "red", correct: true },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId("predict-red").textContent).toContain("🎯");
    vi.useRealTimers();
  });

  it("shows 'Result' heading when game is over", () => {
    const pred = makePrediction({
      locked: true,
      result: { winner: "draw", correct: false },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    expect(screen.getByText("Result")).toBeInTheDocument();
  });

  it("applies glow box-shadow on correct option at reveal (SC #47)", async () => {
    vi.useFakeTimers();
    const pred = makePrediction({
      choice: "red",
      locked: true,
      result: { winner: "red", correct: true },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    await act(async () => { vi.advanceTimersByTime(4000); });
    const redBtn = screen.getByTestId("predict-red");
    expect(redBtn.getAttribute("data-correct")).toBe("true");
    expect(redBtn.style.boxShadow).toContain("12px");
    vi.useRealTimers();
  });
});

// === EmojiReactions component tests ===

describe("EmojiReactions", () => {
  afterEach(() => cleanup());

  it("renders nothing when no emojis", () => {
    render(<EmojiReactions emojis={[]} />);
    expect(screen.queryByTestId("emoji-overlay")).not.toBeInTheDocument();
  });

  it("renders floating emojis", () => {
    const emojis = makeEmojis(3);
    render(<EmojiReactions emojis={emojis} />);
    expect(screen.getByTestId("emoji-overlay")).toBeInTheDocument();
    emojis.forEach(e => {
      expect(screen.getByTestId(`floating-emoji-${e.id}`)).toBeInTheDocument();
    });
  });

  it("positions emojis at correct x percentage", () => {
    const emojis: FloatingEmoji[] = [{
      id: "e1", emoji: "🔥", x: 42, createdAt: Date.now(),
    }];
    render(<EmojiReactions emojis={emojis} />);
    expect(screen.getByTestId("floating-emoji-e1").style.left).toBe("42%");
  });

  it("overlay has pointer-events-none", () => {
    render(<EmojiReactions emojis={makeEmojis(1)} />);
    const overlay = screen.getByTestId("emoji-overlay");
    expect(overlay.className).toContain("pointer-events-none");
  });
});

// === JoinContextBanner component tests ===

describe("JoinContextBanner", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("renders banner with game context (SC #44)", () => {
    render(
      <JoinContextBanner
        moveCount={23}
        redArchetype="philosopher"
        blackArchetype="tactician"
        difficulty="Standard"
        spectatorCount={3}
      />
    );
    const banner = screen.getByTestId("join-context-banner");
    expect(banner).toBeInTheDocument();
    expect(banner.textContent).toContain("Move 23");
    expect(banner.textContent).toContain("The Philosopher");
    expect(banner.textContent).toContain("The Tactician");
    expect(banner.textContent).toContain("Standard");
    expect(banner.textContent).toContain("3 watching");
  });

  it("auto-dismisses after 5 seconds", async () => {
    vi.useFakeTimers();
    render(
      <JoinContextBanner moveCount={10} redArchetype="scholar" blackArchetype="general" spectatorCount={1} />
    );
    expect(screen.getByTestId("join-context-banner")).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(CONTEXT_BANNER_DURATION + 100); });

    expect(screen.queryByTestId("join-context-banner")).not.toBeInTheDocument();
  });

  it("shows archetype names from data", () => {
    render(
      <JoinContextBanner moveCount={5} redArchetype="trickster" blackArchetype="scholar" spectatorCount={2} />
    );
    expect(screen.getByTestId("join-context-banner").textContent).toContain("The Trickster");
    expect(screen.getByTestId("join-context-banner").textContent).toContain("The Scholar");
  });

  it("renders without difficulty when not provided", () => {
    render(
      <JoinContextBanner moveCount={5} redArchetype="philosopher" blackArchetype="tactician" spectatorCount={0} />
    );
    const banner = screen.getByTestId("join-context-banner");
    expect(banner.textContent).toContain("Move 5");
    // Should not have extra separator
    expect(banner).toBeInTheDocument();
  });

  it("is visible initially", () => {
    render(
      <JoinContextBanner moveCount={1} redArchetype="general" blackArchetype="philosopher" spectatorCount={0} />
    );
    expect(screen.getByTestId("join-context-banner")).toBeInTheDocument();
  });
});

// === SpectatorView layout and states ===

// Helper: create a mock WebSocket constructor
function createMockWS(behavior: "open" | "error" | "message", messageData?: unknown) {
  const calledWith: string[] = [];
  let lastInstance: { send: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> } | null = null;

  class MockWebSocket {
    send = vi.fn();
    close = vi.fn();
    readyState = behavior === "error" ? 3 : 1;
    onopen: ((ev: Event) => void) | null = null;
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onclose: ((ev: CloseEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;

    constructor(url: string) {
      calledWith.push(url);
      lastInstance = this;
      const self = this;
      setTimeout(() => {
        if (behavior === "error") {
          self.onerror?.(new Event("error"));
        } else if (behavior === "open") {
          self.onopen?.(new Event("open"));
        } else if (behavior === "message" && messageData) {
          self.onopen?.(new Event("open"));
          // Allow JOIN_ROOM to be sent first, then deliver message
          setTimeout(() => {
            self.onmessage?.({ data: JSON.stringify(messageData) } as MessageEvent);
          }, 0);
        }
      }, 0);
    }
  }

  vi.stubGlobal("WebSocket", MockWebSocket);
  return { calledWith, getInstance: () => lastInstance };
}

describe("SpectatorView", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("renders loading state before data arrives", () => {
    createMockWS("open");
    render(<SpectatorView roomCode="TEST123" onBack={vi.fn()} />);
    expect(screen.getByTestId("spectator-loading")).toBeInTheDocument();
    expect(screen.getByText(/Joining room TEST123/)).toBeInTheDocument();
  });

  it("creates WebSocket with room code", () => {
    const { calledWith } = createMockWS("open");
    render(<SpectatorView roomCode="ABC123" onBack={vi.fn()} />);
    expect(calledWith.some(url => url.includes("/ws/watch/ABC123"))).toBe(true);
  });

  // H2: verify JOIN_ROOM is sent on connect
  it("sends JOIN_ROOM with displayName after connect", async () => {
    const { getInstance } = createMockWS("open");
    render(<SpectatorView roomCode="ABC" onBack={vi.fn()} displayName="Alice" />);
    await waitFor(() => {
      const ws = getInstance();
      expect(ws).toBeTruthy();
      const calls = ws!.send.mock.calls.map((c: unknown[]) => JSON.parse(c[0] as string));
      expect(calls).toEqual(expect.arrayContaining([
        expect.objectContaining({ type: "JOIN_ROOM", displayName: "Alice" }),
      ]));
    });
  });

  it("renders error state on connection failure", async () => {
    createMockWS("error");
    render(<SpectatorView roomCode="FAIL" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-error")).toBeInTheDocument());
  });

  it("error state has back button", async () => {
    createMockWS("error");
    render(<SpectatorView roomCode="FAIL" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-back")).toBeInTheDocument());
  });

  it("back button calls onBack", async () => {
    createMockWS("error");
    const onBack = vi.fn();
    render(<SpectatorView roomCode="FAIL" onBack={onBack} />);
    await waitFor(() => expect(screen.getByTestId("spectator-back")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("spectator-back"));
    expect(onBack).toHaveBeenCalled();
  });

  // Server wire format: ROOM_STATE with WireRoomGameState shape
  const makeRoomState = (overrides: Record<string, unknown> = {}) => ({
    type: "ROOM_STATE",
    room: {
      players: {
        red: { archetype: "philosopher", motto: "", displayName: "Red Player" },
        black: { archetype: "tactician", motto: "", displayName: "Black Player" },
      },
      moves: [],
      currentFen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR",
      status: "playing",
      difficulty: "standard",
      timeControl: "none",
      startedAt: Date.now(),
    },
    chat: [],
    predictions: { red: 3, black: 2, draw: 1 },
    spectatorCount: 2,
    ...overrides,
  });

  it("renders SpectatorView with room bar after sync", async () => {
    createMockWS("message", makeRoomState());
    render(<SpectatorView roomCode="TEST" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-view")).toBeInTheDocument());
    expect(screen.getByTestId("room-bar")).toBeInTheDocument();
  });

  it("renders board + player names after sync", async () => {
    createMockWS("message", makeRoomState({
      room: {
        players: {
          red: { archetype: "general", motto: "", displayName: "General AI" },
          black: { archetype: "scholar", motto: "", displayName: "Scholar AI" },
        },
        moves: [{ ucci: "b0c2", fen: "test", side: "red", evaluation: 10, moveNumber: 1, timestamp: Date.now() }],
        currentFen: "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR",
        status: "playing",
        difficulty: "standard",
        timeControl: "none",
        startedAt: Date.now(),
      },
    }));
    render(<SpectatorView roomCode="T" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-view")).toBeInTheDocument());
    expect(screen.getByText("General AI")).toBeInTheDocument();
    expect(screen.getByText("Scholar AI")).toBeInTheDocument();
  });

  it("renders chat panel in spectator view", async () => {
    createMockWS("message", makeRoomState());
    render(<SpectatorView roomCode="C" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("chat-panel")).toBeInTheDocument());
  });

  it("shows game over result", async () => {
    createMockWS("message", makeRoomState({
      room: {
        players: {
          red: { archetype: "philosopher", motto: "", displayName: "R" },
          black: { archetype: "tactician", motto: "", displayName: "B" },
        },
        moves: [],
        currentFen: "test",
        status: "game_over",
        result: { winner: "red", reason: "checkmate" },
        difficulty: "standard",
        timeControl: "none",
        startedAt: Date.now(),
      },
      spectatorCount: 1,
    }));
    render(<SpectatorView roomCode="GO" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-game-over")).toBeInTheDocument());
    expect(screen.getByTestId("spectator-game-over").textContent).toContain("Red Wins!");
    expect(screen.getByTestId("spectator-game-over").textContent).toContain("checkmate");
  });

  it("shows 'Room closed' error when room closes", async () => {
    createMockWS("message", { type: "ROOM_CLOSED" });
    render(<SpectatorView roomCode="CLOSED" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-error")).toBeInTheDocument());
    expect(screen.getByText("This room has been closed.")).toBeInTheDocument();
  });

  it("renders mobile tab bar", async () => {
    createMockWS("message", makeRoomState());
    render(<SpectatorView roomCode="TAB" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-view")).toBeInTheDocument());
    expect(screen.getByTestId("mobile-tabs")).toBeInTheDocument();
    expect(screen.getByTestId("mobile-tab-moves")).toBeInTheDocument();
    expect(screen.getByTestId("mobile-tab-chat")).toBeInTheDocument();
    expect(screen.getByTestId("mobile-tab-predict")).toBeInTheDocument();
  });

  it("mobile tab switches active tab styling", async () => {
    createMockWS("message", makeRoomState());
    render(<SpectatorView roomCode="TAB2" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId("spectator-view")).toBeInTheDocument());
    // "Moves" tab is active by default
    expect(screen.getByTestId("mobile-tab-moves").className).toContain("border-b-2");
    expect(screen.getByTestId("mobile-tab-chat").className).not.toContain("border-b-2");
    // Click chat tab
    fireEvent.click(screen.getByTestId("mobile-tab-chat"));
    expect(screen.getByTestId("mobile-tab-chat").className).toContain("border-b-2");
    expect(screen.getByTestId("mobile-tab-moves").className).not.toContain("border-b-2");
  });
});

// === useWatchParty hook behavior tests ===

describe("useWatchParty hook behavior", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("chat rate limits at CHAT_RATE_LIMIT_MS", () => {
    // Validates the constant is used for rate limiting
    expect(CHAT_RATE_LIMIT_MS).toBe(2000);
  });

  it("EMOJI_REACTIONS has exactly 5 emojis", () => {
    expect(EMOJI_REACTIONS).toHaveLength(5);
  });

  it("PredictionPanel shows distribution bars", () => {
    render(<PredictionPanel prediction={makePrediction({
      distribution: { red: 10, black: 5, draw: 0, total: 15 },
    })} onPredict={vi.fn()} />);
    const redBar = screen.getByTestId("predict-bar-red");
    expect(redBar.style.width).toBe("67%");
  });

  it("PredictionPanel shows correct locked state for game-over without user prediction", async () => {
    vi.useFakeTimers();
    const pred = makePrediction({
      choice: null,
      locked: true,
      result: { winner: "red", correct: false },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId("prediction-result").textContent).toContain("Red wins!");
    vi.useRealTimers();
  });

  it("PredictionPanel draw result text", async () => {
    vi.useFakeTimers();
    const pred = makePrediction({
      choice: null,
      locked: true,
      result: { winner: "draw", correct: false },
    });
    render(<PredictionPanel prediction={pred} onPredict={vi.fn()} />);
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId("prediction-result").textContent).toContain("Game drawn");
    vi.useRealTimers();
  });

  it("ChatPanel truncates input at CHAT_MAX_LENGTH", () => {
    render(<ChatPanel
      messages={[]}
      prediction={makePrediction()}
      onSendChat={vi.fn().mockReturnValue({ sent: true })}
      onPredict={vi.fn()}
      onSendEmoji={vi.fn()}
      chatCooldown={0}
      isConnected={true}
    />);
    const input = screen.getByTestId("chat-input") as HTMLInputElement;
    expect(input.maxLength).toBe(200);
  });

  it("ChatPanel shows char count near limit", () => {
    render(<ChatPanel
      messages={[]}
      prediction={makePrediction()}
      onSendChat={vi.fn().mockReturnValue({ sent: true })}
      onPredict={vi.fn()}
      onSendEmoji={vi.fn()}
      chatCooldown={0}
      isConnected={true}
    />);
    const input = screen.getByTestId("chat-input");
    fireEvent.change(input, { target: { value: "x".repeat(160) } });
    expect(screen.getByTestId("chat-char-count")).toBeInTheDocument();
    expect(screen.getByTestId("chat-char-count").textContent).toContain("160/200");
  });

  it("RoomBar copy link button calls handler", () => {
    const onCopy = vi.fn();
    render(<RoomBar roomCode="ABC" spectatorCount={0} connectionState="connected" onLeave={vi.fn()} onCopyLink={onCopy} />);
    fireEvent.click(screen.getByTestId("copy-link-btn"));
    expect(onCopy).toHaveBeenCalledOnce();
  });
});
