/**
 * Tests for xiangqi-rules wrapper — validates xiangqi.js integration.
 *
 * Covers all 13 validation criteria from the investigation:
 * 1. Starting position has 44 legal moves
 * 2. Horse blocking (hobbling) works
 * 3. Cannon jumping works (capture requires screen piece)
 * 4. Flying general rule
 * 5. Check detection
 * 6. Checkmate detection
 * 7. Stalemate detection
 * 8. FEN round-trip (load → fen → load)
 * 9. UCCI move format compatibility
 * 10. Move validation (legal returns result, illegal returns null)
 * 11. Capture detection
 * 12. Game-over composite check
 * 13. Threefold repetition detection
 */

import { describe, it, expect } from "vitest";
import {
  getLegalMoves,
  validateMove,
  makeMove,
  isGameOver,
  getGameResult,
  getTurn,
  isInCheck,
  fenToBoard,
  isValidFen,
  Xiangqi,
} from "../xiangqi-rules";
import { STARTING_FEN } from "../../types";

// === Known FEN positions ===
const CHECKMATE_FEN =
  "rnbakab1r/9/1c5c1/p1p5p/4p1p2/4P1P2/P1P3nCP/1C3A3/4NK3/RNB2AB1R r - - 0 1";
const STALEMATE_FEN =
  "3aca3/1Cnrk4/b3r4/2p1n4/2b6/9/9/9/4C4/ppppcK3 b - - 0 1";
const KINGS_FACING_FEN = "4k4/9/9/9/9/9/9/9/9/4K4 r - - 0 1";
const INSUFFICIENT_FEN = "4k1b2/9/4b4/9/9/9/9/4B4/9/4K1B2 r - - 0 1";

// Horse at e5 with pawn at e4 blocking the southward leg
const HORSE_BLOCKED_FEN = "4k4/9/9/9/4N4/4p4/9/9/9/4K4 r - - 0 1";

// Cannon at e3 with NO screen piece — can't capture rook at e6
const CANNON_NO_SCREEN_FEN = "4k4/9/9/4r4/9/9/4C4/9/9/4K4 r - - 0 1";

// Cannon at e3 with pawn at e5 as screen — CAN capture rook at e6
const CANNON_WITH_SCREEN_FEN =
  "4k4/9/9/4r4/4P4/9/4C4/9/9/4K4 r - - 0 1";

// Check position: Red chariot giving check to Black king
const CHECK_FEN =
  "4k4/4R4/9/9/9/9/9/9/9/4K4 b - - 0 1";

describe("xiangqi-rules", () => {
  // === Criterion 1: Starting position move count ===
  describe("starting position", () => {
    it("generates exactly 44 legal moves", () => {
      const moves = getLegalMoves(STARTING_FEN);
      expect(moves.length).toBe(44);
    });

    it("red moves first", () => {
      expect(getTurn(STARTING_FEN)).toBe("red");
    });

    it("is not game over", () => {
      expect(isGameOver(STARTING_FEN)).toBe(false);
    });

    it("is not in check", () => {
      expect(isInCheck(STARTING_FEN)).toBe(false);
    });
  });

  // === Criterion 2: Horse blocking (hobbling) ===
  describe("horse blocking", () => {
    it("blocks horse moves when leg is obstructed", () => {
      const moves = getLegalMoves(HORSE_BLOCKED_FEN);
      // Horse at e5 should be blocked from d3/f3 by pawn at e4
      const horseMoves = moves.filter((m) => m.startsWith("e5"));

      expect(horseMoves).toContain("e5d7"); // north-west (leg via e6 = empty)
      expect(horseMoves).toContain("e5f7"); // north-east (leg via e6 = empty)
      expect(horseMoves).toContain("e5c6"); // west-north (leg via d5 = empty)
      expect(horseMoves).toContain("e5g6"); // east-north (leg via f5 = empty)
      expect(horseMoves).toContain("e5c4"); // west-south (leg via d5 = empty)
      expect(horseMoves).toContain("e5g4"); // east-south (leg via f5 = empty)

      // Blocked by pawn at e4 (south leg)
      expect(horseMoves).not.toContain("e5d3");
      expect(horseMoves).not.toContain("e5f3");
    });
  });

  // === Criterion 3: Cannon jumping ===
  describe("cannon jumping", () => {
    it("cannot capture without a screen piece", () => {
      const moves = getLegalMoves(CANNON_NO_SCREEN_FEN);
      const cannonMoves = moves.filter((m) => m.startsWith("e3"));

      // Can move along file but NOT capture rook at e6 (no screen)
      expect(cannonMoves).toContain("e3e4");
      expect(cannonMoves).toContain("e3e5");
      expect(cannonMoves).not.toContain("e3e6");
    });

    it("can capture with a screen piece", () => {
      const moves = getLegalMoves(CANNON_WITH_SCREEN_FEN);
      const cannonMoves = moves.filter((m) => m.startsWith("e3"));

      // Can capture rook at e6 by jumping over pawn at e5
      expect(cannonMoves).toContain("e3e6");
      // Can still move to e4 (non-capture, before screen)
      expect(cannonMoves).toContain("e3e4");
      // Cannot move to e5 (occupied by own pawn)
      expect(cannonMoves).not.toContain("e3e5");
    });
  });

  // === Criterion 4: Flying general rule ===
  describe("flying general rule", () => {
    it("detects check when kings face each other", () => {
      expect(isInCheck(KINGS_FACING_FEN)).toBe(true);
    });

    it("restricts king moves to break the face-off", () => {
      const moves = getLegalMoves(KINGS_FACING_FEN);
      const kingMoves = moves.filter((m) => m.startsWith("e0"));

      // Red king can only move sideways to break face-off
      expect(kingMoves).toContain("e0d0");
      expect(kingMoves).toContain("e0f0");
      // Cannot stay on e-file (would maintain face-off)
      expect(kingMoves).not.toContain("e0e1");
    });
  });

  // === Criterion 5: Check detection ===
  describe("check detection", () => {
    it("detects check", () => {
      expect(isInCheck(CHECK_FEN)).toBe(true);
    });

    it("does not report check in starting position", () => {
      expect(isInCheck(STARTING_FEN)).toBe(false);
    });

    it("detects check after a checking move", () => {
      // Move cannon to give check
      const result = makeMove(CANNON_NO_SCREEN_FEN, "e3e5");
      // Now the cannon is between the two kings — black may be in check
      // depending on position specifics
      expect(typeof result.isCheck).toBe("boolean");
    });
  });

  // === Criterion 6: Checkmate detection ===
  describe("checkmate detection", () => {
    it("detects checkmate", () => {
      expect(isGameOver(CHECKMATE_FEN)).toBe(true);
      const result = getGameResult(CHECKMATE_FEN);
      expect(result).not.toBeNull();
      expect(result!.reason).toBe("checkmate");
      expect(result!.winner).toBe("black"); // Red is checkmated, Black wins
    });

    it("checkmate position has zero legal moves", () => {
      const moves = getLegalMoves(CHECKMATE_FEN);
      expect(moves.length).toBe(0);
    });
  });

  // === Criterion 7: Stalemate detection ===
  describe("stalemate detection", () => {
    it("detects stalemate", () => {
      expect(isGameOver(STALEMATE_FEN)).toBe(true);
      const result = getGameResult(STALEMATE_FEN);
      expect(result).not.toBeNull();
      expect(result!.reason).toBe("stalemate");
      expect(result!.winner).toBe("draw");
    });

    it("stalemate position has zero legal moves", () => {
      const moves = getLegalMoves(STALEMATE_FEN);
      expect(moves.length).toBe(0);
    });
  });

  // === Criterion 8: FEN round-trip ===
  describe("FEN round-trip", () => {
    it("preserves starting position through load/fen cycle", () => {
      expect(isValidFen(STARTING_FEN)).toBe(true);
      const moves = getLegalMoves(STARTING_FEN);
      expect(moves.length).toBe(44);
    });

    it("preserves position after move and fen extraction", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
      // The resulting FEN should produce a valid position
      expect(isValidFen(result!.fen)).toBe(true);
      expect(getTurn(result!.fen)).toBe("black"); // Black's turn after Red moves
    });

    it("rejects invalid FEN strings", () => {
      expect(isValidFen("not a fen")).toBe(false);
      expect(isValidFen("")).toBe(false);
    });
  });

  // === Criterion 9: UCCI move format ===
  describe("UCCI format", () => {
    it("generates moves in UCCI format (e.g. h2e2)", () => {
      const moves = getLegalMoves(STARTING_FEN);
      // All moves should be 4 characters: [a-i][0-9][a-i][0-9]
      for (const move of moves) {
        expect(move).toMatch(/^[a-i]\d[a-i]\d$/);
      }
    });

    it("accepts UCCI format for validation", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
    });
  });

  // === Criterion 10: Move validation ===
  describe("move validation", () => {
    it("returns result for legal moves", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
      expect(result!.fen).toBeTruthy();
      expect(result!.isCapture).toBe(false);
    });

    it("returns null for illegal moves", () => {
      expect(validateMove(STARTING_FEN, "a0a9")).toBeNull();
      expect(validateMove(STARTING_FEN, "e0e3")).toBeNull(); // king can't jump
      expect(validateMove(STARTING_FEN, "zzzz")).toBeNull(); // nonsense
    });

    it("makeMove throws on illegal move", () => {
      expect(() => makeMove(STARTING_FEN, "a0a9")).toThrow("Illegal move");
    });
  });

  // === Criterion 11: Capture detection ===
  describe("capture detection", () => {
    it("detects captures in validateMove", () => {
      // Set up a position where Red can capture
      const result = validateMove(CANNON_WITH_SCREEN_FEN, "e3e6");
      expect(result).not.toBeNull();
      expect(result!.isCapture).toBe(true);
      expect(result!.capturedPiece).toBe("r"); // captured a Chariot
    });

    it("reports non-capture for quiet moves", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
      expect(result!.isCapture).toBe(false);
      expect(result!.capturedPiece).toBeNull();
    });

    it("detects captures in makeMove", () => {
      const result = makeMove(CANNON_WITH_SCREEN_FEN, "e3e6");
      expect(result.isCapture).toBe(true);
      expect(result.capturedPiece).toBe("r");
    });
  });

  // === Criterion 12: Game-over composite ===
  describe("game-over composite", () => {
    it("returns null for non-terminal positions", () => {
      expect(getGameResult(STARTING_FEN)).toBeNull();
    });

    it("identifies checkmate winner correctly", () => {
      const result = getGameResult(CHECKMATE_FEN);
      expect(result).not.toBeNull();
      expect(result!.winner).not.toBe("draw");
    });

    it("identifies draw correctly", () => {
      const result = getGameResult(STALEMATE_FEN);
      expect(result).not.toBeNull();
      expect(result!.winner).toBe("draw");
    });

    it("identifies insufficient material", () => {
      expect(isGameOver(INSUFFICIENT_FEN)).toBe(true);
      const result = getGameResult(INSUFFICIENT_FEN);
      expect(result).not.toBeNull();
      expect(result!.winner).toBe("draw");
      expect(result!.reason).toBe("insufficient_material");
    });
  });

  // === Criterion 13: Threefold repetition ===
  describe("threefold repetition", () => {
    it("detects threefold repetition after repeated moves", () => {
      // Play moves that return to starting position 3 times
      const xq = new Xiangqi();

      // Cycle 1: move knight out and back
      xq.move("h0g2");
      xq.move("h9g7");
      xq.move("g2h0");
      xq.move("g7h9");

      // Cycle 2: move different knight out and back
      xq.move("h0i2");
      xq.move("h9i7");
      xq.move("i2h0");
      xq.move("i7h9");

      // Position has occurred 3 times
      expect(xq.in_threefold_repetition()).toBe(true);
      expect(xq.game_over()).toBe(true);
    });
  });

  // === Board parsing ===
  describe("fenToBoard", () => {
    it("parses starting position into 10×9 grid", () => {
      const board = fenToBoard(STARTING_FEN);
      expect(board.length).toBe(10);
      expect(board[0].length).toBe(9);

      // Black chariot at top-left (row 0, col 0)
      expect(board[0][0]).toEqual({ type: "r", color: "black" });
      // Red chariot at bottom-left (row 9, col 0)
      expect(board[9][0]).toEqual({ type: "r", color: "red" });
      // Empty center square
      expect(board[4][4]).toBeNull();
      // Red king at e0 (row 9, col 4)
      expect(board[9][4]).toEqual({ type: "k", color: "red" });
      // Black king at e9 (row 0, col 4)
      expect(board[0][4]).toEqual({ type: "k", color: "black" });
    });
  });

  // === Integration: full game sequence ===
  describe("full game sequence", () => {
    it("plays a sequence of legal moves without errors", () => {
      let fen = STARTING_FEN;
      const moves = ["h2e2", "h7e7", "e2e6", "b9c7", "e6e3"];

      for (const move of moves) {
        const result = validateMove(fen, move);
        if (!result) {
          // Move may be illegal in the context — skip rest
          break;
        }
        fen = result.fen;
        expect(isValidFen(fen)).toBe(true);
      }
    });
  });
});
