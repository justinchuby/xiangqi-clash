/**
 * Tests for xiangqi-rules wrapper -- validates elephantops integration.
 *
 * Covers key validation criteria:
 * 1. Starting position has 44 legal moves
 * 2. Horse blocking (hobbling) works
 * 3. Cannon jumping works (capture requires screen piece)
 * 4. Flying general rule
 * 5. Check detection
 * 6. Game-over detection
 * 7. FEN round-trip
 * 8. UCCI move format (0-indexed ranks)
 * 9. Move validation
 * 10. Capture detection
 * 11. Board parsing (fenToBoard)
 * 12. Random legal move selection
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
  getRandomLegalMove,
  applyMove,
} from "../xiangqi-rules";
import { STARTING_FEN } from "../../types";

// === Known FEN positions ===

// Horse at e5 with black pawn at e4 blocking the southward leg
const HORSE_BLOCKED_FEN = "4k4/9/9/9/4N4/4p4/9/9/9/4K4 w - - 0 1";

// Cannon at e3 with NO screen piece -- can't capture rook at e7
const CANNON_NO_SCREEN_FEN = "5k3/9/4r4/9/9/9/4C4/9/9/3K5 w - - 0 1";

// Cannon at e3 with pawn at e5 as screen -- CAN capture rook at e7
const CANNON_WITH_SCREEN_FEN = "5k3/9/4r4/9/4P4/9/4C4/9/9/3K5 w - - 0 1";

// Check position: Red chariot giving check to Black king
const CHECK_FEN = "4k4/4R4/9/9/9/9/9/9/9/4K4 b - - 0 1";

// Kings facing each other on same file (flying general)
const KINGS_FACING_FEN = "4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1";

describe("xiangqi-rules", () => {
  // === Starting position ===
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

  // === Horse blocking (hobbling) ===
  describe("horse blocking", () => {
    it("blocks horse moves when leg is obstructed", () => {
      const moves = getLegalMoves(HORSE_BLOCKED_FEN);
      const horseMoves = moves.filter((m) => m.startsWith("e5"));

      // South leg (e4) is blocked by black pawn
      expect(horseMoves).not.toContain("e5d3");
      expect(horseMoves).not.toContain("e5f3");

      // Other legs should be unblocked
      expect(horseMoves).toContain("e5d7");
      expect(horseMoves).toContain("e5f7");
      expect(horseMoves).toContain("e5c6");
      expect(horseMoves).toContain("e5g6");
      expect(horseMoves).toContain("e5c4");
      expect(horseMoves).toContain("e5g4");
    });
  });

  // === Cannon jumping ===
  describe("cannon jumping", () => {
    it("cannot capture without a screen piece", () => {
      const moves = getLegalMoves(CANNON_NO_SCREEN_FEN);
      const cannonMoves = moves.filter((m) => m.startsWith("e3"));
      expect(cannonMoves).not.toContain("e3e7");
      expect(cannonMoves).toContain("e3e4");
      expect(cannonMoves).toContain("e3e5");
      expect(cannonMoves).toContain("e3e6");
    });

    it("can capture with a screen piece", () => {
      const moves = getLegalMoves(CANNON_WITH_SCREEN_FEN);
      const cannonMoves = moves.filter((m) => m.startsWith("e3"));
      expect(cannonMoves).toContain("e3e7");
      expect(cannonMoves).toContain("e3e4");
      expect(cannonMoves).not.toContain("e3e5");
    });
  });

  // === Flying general rule ===
  describe("flying general rule", () => {
    it("rejects positions where kings face each other", () => {
      // elephantops prevents creating this position entirely
      expect(isValidFen(KINGS_FACING_FEN)).toBe(false);
    });

    it("king cannot move to create a face-off", () => {
      // Red king at d0, black king at e9 — king can move to e0 sideways
      // but e0 would face e9 (flying general) so it should be blocked
      const fen = "4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1";
      if (isValidFen(fen)) {
        const moves = getLegalMoves(fen);
        const kingMoves = moves.filter((m) => m.startsWith("d0"));
        // King at d0 should NOT be able to move to e0 (would face black king at e9)
        expect(kingMoves).not.toContain("d0e0");
      }
    });
  });

  // === Check detection ===
  describe("check detection", () => {
    it("detects check", () => {
      expect(isInCheck(CHECK_FEN)).toBe(true);
    });

    it("does not report check in starting position", () => {
      expect(isInCheck(STARTING_FEN)).toBe(false);
    });
  });

  // === Game-over detection ===
  describe("game-over detection", () => {
    it("starting position is not game over", () => {
      expect(isGameOver(STARTING_FEN)).toBe(false);
      expect(getGameResult(STARTING_FEN)).toBeNull();
    });
  });

  // === FEN round-trip ===
  describe("FEN round-trip", () => {
    it("preserves starting position", () => {
      expect(isValidFen(STARTING_FEN)).toBe(true);
      expect(getLegalMoves(STARTING_FEN).length).toBe(44);
    });

    it("preserves position after move", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
      expect(isValidFen(result!.fen)).toBe(true);
      expect(getTurn(result!.fen)).toBe("black");
    });

    it("rejects invalid FEN strings", () => {
      expect(isValidFen("not a fen")).toBe(false);
      expect(isValidFen("")).toBe(false);
    });
  });

  // === FEN validation guard (CR fix: invalid FEN must not crash) ===
  describe("FEN validation guard", () => {
    it("getLegalMoves returns empty array for invalid FEN", () => {
      expect(getLegalMoves("not-a-fen")).toEqual([]);
      expect(getLegalMoves("")).toEqual([]);
    });

    it("validateMove returns null for invalid FEN", () => {
      expect(validateMove("garbage", "h2e2")).toBeNull();
    });

    it("isGameOver returns false for invalid FEN", () => {
      expect(isGameOver("garbage")).toBe(false);
    });

    it("isInCheck returns false for invalid FEN", () => {
      expect(isInCheck("garbage")).toBe(false);
    });

    it("getGameResult returns null for invalid FEN", () => {
      expect(getGameResult("garbage")).toBeNull();
    });

    it("getRandomLegalMove returns null for invalid FEN", () => {
      expect(getRandomLegalMove("garbage")).toBeNull();
    });
  });

  // === UCCI format ===
  describe("UCCI format", () => {
    it("generates moves in 4-char UCCI format", () => {
      const moves = getLegalMoves(STARTING_FEN);
      for (const move of moves) {
        expect(move).toMatch(/^[a-i]\d[a-i]\d$/);
      }
    });

    it("includes known starting moves", () => {
      const moves = getLegalMoves(STARTING_FEN);
      expect(moves).toContain("h2e2");
      expect(moves).toContain("b0a2");
      expect(moves).toContain("b0c2");
    });
  });

  // === Move validation ===
  describe("move validation", () => {
    it("returns result for legal moves", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
      expect(result!.fen).toBeTruthy();
      expect(result!.isCapture).toBe(false);
    });

    it("returns null for illegal moves", () => {
      expect(validateMove(STARTING_FEN, "a0a9")).toBeNull();
      expect(validateMove(STARTING_FEN, "e0e3")).toBeNull();
      expect(validateMove(STARTING_FEN, "zzzz")).toBeNull();
    });

    it("makeMove throws on illegal move", () => {
      expect(() => makeMove(STARTING_FEN, "a0a9")).toThrow("Illegal move");
    });

    it("applyMove returns new FEN", () => {
      const newFen = applyMove(STARTING_FEN, "h2e2");
      expect(newFen).toBeTruthy();
      expect(newFen).not.toBe(STARTING_FEN);
      expect(getTurn(newFen)).toBe("black");
    });

    it("applyMove throws on illegal move", () => {
      expect(() => applyMove(STARTING_FEN, "a0a9")).toThrow("Illegal move");
    });
  });

  // === Capture detection ===
  describe("capture detection", () => {
    it("detects captures in validateMove", () => {
      const result = validateMove(CANNON_WITH_SCREEN_FEN, "e3e7");
      expect(result).not.toBeNull();
      expect(result!.isCapture).toBe(true);
      expect(result!.capturedPiece).toBe("r");
    });

    it("reports non-capture for quiet moves", () => {
      const result = validateMove(STARTING_FEN, "h2e2");
      expect(result).not.toBeNull();
      expect(result!.isCapture).toBe(false);
      expect(result!.capturedPiece).toBeNull();
    });

    it("detects captures in makeMove", () => {
      const result = makeMove(CANNON_WITH_SCREEN_FEN, "e3e7");
      expect(result.isCapture).toBe(true);
      expect(result.capturedPiece).toBe("r");
    });
  });

  // === makeMove returns state ===
  describe("makeMove state", () => {
    it("returns check/checkmate/gameOver booleans", () => {
      const moves = getLegalMoves(CHECK_FEN);
      expect(moves.length).toBeGreaterThan(0);
      const result = makeMove(CHECK_FEN, moves[0]);
      expect(typeof result.isCheck).toBe("boolean");
      expect(typeof result.isCheckmate).toBe("boolean");
      expect(typeof result.isGameOver).toBe("boolean");
    });
  });

  // === Board parsing ===
  describe("fenToBoard", () => {
    it("parses starting position into 10x9 grid", () => {
      const board = fenToBoard(STARTING_FEN);
      expect(board.length).toBe(10);
      expect(board[0].length).toBe(9);
      expect(board[0][0]).toEqual({ type: "r", color: "black" });
      expect(board[9][0]).toEqual({ type: "r", color: "red" });
      expect(board[4][4]).toBeNull();
      expect(board[9][4]).toEqual({ type: "k", color: "red" });
      expect(board[0][4]).toEqual({ type: "k", color: "black" });
    });
  });

  // === Random move ===
  describe("getRandomLegalMove", () => {
    it("returns a legal move from the starting position", () => {
      const move = getRandomLegalMove(STARTING_FEN);
      expect(move).not.toBeNull();
      expect(move).toMatch(/^[a-i]\d[a-i]\d$/);
      expect(getLegalMoves(STARTING_FEN)).toContain(move);
    });
  });

  // === Integration ===
  describe("full game sequence", () => {
    it("plays a sequence of legal moves", () => {
      let fen = STARTING_FEN;
      for (const move of ["h2e2", "h7e7"]) {
        const result = validateMove(fen, move);
        if (!result) break;
        fen = result.fen;
        expect(isValidFen(fen)).toBe(true);
      }
      expect(getTurn(fen)).toBe("red");
    });

    it("plays 10 random moves without crashing", () => {
      let fen = STARTING_FEN;
      for (let i = 0; i < 10; i++) {
        const move = getRandomLegalMove(fen);
        if (!move) break;
        fen = applyMove(fen, move);
        expect(isValidFen(fen)).toBe(true);
      }
    });
  });
});