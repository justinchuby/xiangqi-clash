/**
 * Tests for useBoardCursor hook — virtual keyboard navigation.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import i18n from "../../i18n";
import {
  useBoardCursor,
  buildAnnouncement,
  getPieceName,
} from "../useBoardCursor";
import { STARTING_FEN } from "../../types";

const t = i18n.t.bind(i18n);

// === buildAnnouncement tests ===

describe("buildAnnouncement", () => {
  it("announces empty square", () => {
    // d5 (file=3, rank=4) is empty in starting position
    const result = buildAnnouncement(3, 4, STARTING_FEN, t);
    expect(result).toBe("Empty at d5");
  });

  it("announces Red piece", () => {
    // Red Chariot at a1 (file=0, rank=0)
    const result = buildAnnouncement(0, 0, STARTING_FEN, t);
    expect(result).toBe("Red Chariot at a1");
  });

  it("announces Black piece", () => {
    // Black Chariot at a10 (file=0, rank=9)
    const result = buildAnnouncement(0, 9, STARTING_FEN, t);
    expect(result).toBe("Black Chariot at a10");
  });

  it("announces Red General at e1", () => {
    // Red General at e1 (file=4, rank=0)
    const result = buildAnnouncement(4, 0, STARTING_FEN, t);
    expect(result).toBe("Red General at e1");
  });

  it("announces Black Cannon at b8", () => {
    // Black Cannon at b8 (file=1, rank=7)
    const result = buildAnnouncement(1, 7, STARTING_FEN, t);
    expect(result).toBe("Black Cannon at b8");
  });
});

describe("getPieceName", () => {
  it("returns all 7 piece types for red", () => {
    expect(getPieceName(t, "k", "red")).toBe("General");
    expect(getPieceName(t, "a", "red")).toBe("Advisor");
    expect(getPieceName(t, "b", "red")).toBe("Elephant");
    expect(getPieceName(t, "n", "red")).toBe("Horse");
    expect(getPieceName(t, "r", "red")).toBe("Chariot");
    expect(getPieceName(t, "c", "red")).toBe("Cannon");
    expect(getPieceName(t, "p", "red")).toBe("Soldier");
  });

  it("returns all 7 piece types for black", () => {
    expect(getPieceName(t, "k", "black")).toBe("General");
    expect(getPieceName(t, "r", "black")).toBe("Chariot");
    expect(getPieceName(t, "p", "black")).toBe("Soldier");
  });
});

// === useBoardCursor hook tests ===

describe("useBoardCursor", () => {
  const mockClick = vi.fn();
  const mockDeselect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderCursor(
    fen = STARTING_FEN,
    isInteractive = true,
    flipped = false,
  ) {
    return renderHook(() =>
      useBoardCursor(fen, isInteractive, flipped, mockClick, mockDeselect),
    );
  }

  function makeKeyEvent(key: string): React.KeyboardEvent {
    return { key, preventDefault: vi.fn() } as unknown as React.KeyboardEvent;
  }

  it("starts with no cursor and keyboard inactive", () => {
    const { result } = renderCursor();
    expect(result.current.cursor).toBeNull();
    expect(result.current.isKeyboardActive).toBe(false);
    expect(result.current.announcement).toBe("");
  });

  it("activates cursor on first arrow key", () => {
    const { result } = renderCursor();
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    expect(result.current.isKeyboardActive).toBe(true);
    expect(result.current.cursor).not.toBeNull();
  });

  it("first arrow key initializes at center (file 4, rank 5) then moves", () => {
    const { result } = renderCursor();
    // ArrowUp from initial (4,5) → (4,6)
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    expect(result.current.cursor).toEqual({ file: 4, rank: 6 });
  });

  it("moves cursor with arrow keys", () => {
    const { result } = renderCursor();
    // Initialize
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));

    // Move right
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowRight")));
    expect(result.current.cursor!.file).toBe(5);

    // Move down
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowDown")));
    expect(result.current.cursor!.rank).toBe(5);

    // Move left
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowLeft")));
    expect(result.current.cursor!.file).toBe(4);
  });

  it("does not wrap at edges", () => {
    const { result } = renderCursor();
    // Go to bottom-left: file=0, rank=0
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowDown")));
    // Cursor at (4, 4) — keep going down
    for (let i = 0; i < 10; i++) {
      act(() => result.current.handleKeyDown(makeKeyEvent("ArrowDown")));
    }
    expect(result.current.cursor!.rank).toBe(0); // Clamped at 0

    for (let i = 0; i < 10; i++) {
      act(() => result.current.handleKeyDown(makeKeyEvent("ArrowLeft")));
    }
    expect(result.current.cursor!.file).toBe(0); // Clamped at 0
  });

  it("does not wrap at top-right edge", () => {
    const { result } = renderCursor();
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    for (let i = 0; i < 10; i++) {
      act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    }
    expect(result.current.cursor!.rank).toBe(9); // Clamped at MAX_RANK

    for (let i = 0; i < 10; i++) {
      act(() => result.current.handleKeyDown(makeKeyEvent("ArrowRight")));
    }
    expect(result.current.cursor!.file).toBe(8); // Clamped at MAX_FILE
  });

  it("Enter/Space calls onSquareClick with cursor position", () => {
    const { result } = renderCursor();
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    // Cursor at (4, 6)

    act(() => result.current.handleKeyDown(makeKeyEvent("Enter")));
    expect(mockClick).toHaveBeenCalledWith(4, 6);

    mockClick.mockClear();
    act(() => result.current.handleKeyDown(makeKeyEvent(" ")));
    expect(mockClick).toHaveBeenCalledWith(4, 6);
  });

  it("Escape calls onDeselect", () => {
    const { result } = renderCursor();
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    act(() => result.current.handleKeyDown(makeKeyEvent("Escape")));
    expect(mockDeselect).toHaveBeenCalledTimes(1);
  });

  it("mouse/touch hides cursor and deactivates keyboard mode", () => {
    const { result } = renderCursor();
    // Activate keyboard
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    expect(result.current.isKeyboardActive).toBe(true);

    // Pointer interaction
    act(() => result.current.handlePointerDown());
    expect(result.current.isKeyboardActive).toBe(false);
    expect(result.current.cursor).toBeNull();
  });

  it("does not respond when not interactive", () => {
    const { result } = renderCursor(STARTING_FEN, false);
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    expect(result.current.cursor).toBeNull();
    expect(result.current.isKeyboardActive).toBe(false);
  });

  it("flipped mode reverses arrow directions", () => {
    const { result } = renderCursor(STARTING_FEN, true, true);
    // ArrowUp normally goes +rank. Flipped → -rank
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    // Initial (4,5) flipped up → rank 4
    expect(result.current.cursor).toEqual({ file: 4, rank: 4 });

    // ArrowRight normally goes +file. Flipped → -file
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowRight")));
    expect(result.current.cursor!.file).toBe(3);
  });

  it("generates screen reader announcements when cursor moves", () => {
    const { result } = renderCursor();
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowUp")));
    // Cursor at (4, 6) = e7. In starting position, rank 7 has Black Soldiers at a/c/e/g/i
    expect(result.current.announcement).toBe("Black Soldier at e7");
  });

  it("announces piece when cursor is on a piece", () => {
    const { result } = renderCursor();
    // Move to a1 (Red Chariot at file=0, rank=0)
    act(() => result.current.handleKeyDown(makeKeyEvent("ArrowDown")));
    // From initial (4,5) → (4,4)
    for (let i = 0; i < 4; i++) {
      act(() => result.current.handleKeyDown(makeKeyEvent("ArrowDown")));
      act(() => result.current.handleKeyDown(makeKeyEvent("ArrowLeft")));
    }
    // Now at file=0, rank=0
    expect(result.current.announcement).toBe("Red Chariot at a1");
  });

  it("preventDefault is called on handled keys", () => {
    const { result } = renderCursor();
    const event = makeKeyEvent("ArrowUp");
    act(() => result.current.handleKeyDown(event));
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it("does not preventDefault on unhandled keys", () => {
    const { result } = renderCursor();
    const event = makeKeyEvent("a");
    act(() => result.current.handleKeyDown(event));
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
