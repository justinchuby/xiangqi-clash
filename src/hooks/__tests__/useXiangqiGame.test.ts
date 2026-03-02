/**
 * Tests for useXiangqiGame hook — game loop logic.
 *
 * Tests constructNewFen (FEN manipulation) and game loop state management.
 * Does NOT test xiangqi-rules.ts integration (that's covered by its own tests).
 */

import { describe, it, expect } from "vitest";
import { constructNewFen } from "../useXiangqiGame";
import { STARTING_FEN } from "../../types";

describe("constructNewFen", () => {
  it("applies a pawn advance (red P at e3 → e4)", () => {
    // Starting FEN has red pawns at rank 3 (e3 = file 4, rank 3)
    // UCCI: e3e4 means file 4 rank 3 → file 4 rank 4
    const result = constructNewFen(STARTING_FEN, "e3e4");
    // The pawn at rank 3 (row 6 in FEN) should move to rank 4 (row 5)
    const rows = result.split(" ")[0].split("/");
    // Row 5 (rank 4) should contain a P
    expect(rows[5]).toContain("P");
    // Turn should switch to black
    expect(result).toContain(" b ");
  });

  it("applies a cannon move (red C at b2 → b4)", () => {
    const result = constructNewFen(STARTING_FEN, "b2b4");
    const rows = result.split(" ")[0].split("/");
    // Row 5 (rank 4, 0-indexed from top: 9-4=5) should contain a C
    expect(rows[5]).toContain("C");
    // Original cannon position (row 7, rank 2) should be empty
    // Row 7 = rank 2: was "1C5C1" → should lose one C
    expect(result).toContain(" b ");
  });

  it("toggles turn from white to black", () => {
    const result = constructNewFen(STARTING_FEN, "h2e2");
    expect(result.split(" ")[1]).toBe("b");
  });

  it("toggles turn from black to white", () => {
    const afterRed = constructNewFen(STARTING_FEN, "h2e2");
    const afterBlack = constructNewFen(afterRed, "h9e9");
    // Should be back to white's turn
    expect(afterBlack.split(" ")[1]).toBe("w");
  });

  it("increments half-move counter", () => {
    const result = constructNewFen(STARTING_FEN, "h2e2");
    const parts = result.split(" ");
    expect(parseInt(parts[4], 10)).toBe(1); // was 0, now 1
  });

  it("increments full-move counter after black moves", () => {
    const afterRed = constructNewFen(STARTING_FEN, "h2e2");
    const afterBlack = constructNewFen(afterRed, "h9e9");
    const parts = afterBlack.split(" ");
    expect(parseInt(parts[5], 10)).toBe(2); // was 1, now 2
  });

  it("handles captures (piece replaced at destination)", () => {
    // Construct a position where a capture is possible
    // Move red cannon to a position, then capture with it
    const fen1 = constructNewFen(STARTING_FEN, "b2b9");
    // b9 has black knight — the cannon should capture it
    const rows = fen1.split(" ")[0].split("/");
    // Row 0 (rank 9) should have C replacing n at file b (index 1)
    expect(rows[0].charAt(1)).toBe("C");
  });

  it("preserves board dimensions (9 files per row)", () => {
    const result = constructNewFen(STARTING_FEN, "h2e2");
    const rows = result.split(" ")[0].split("/");
    expect(rows).toHaveLength(10); // 10 ranks
    // Each row should expand to exactly 9 squares
    for (const row of rows) {
      let count = 0;
      for (const ch of row) {
        if (ch >= "1" && ch <= "9") count += parseInt(ch, 10);
        else count++;
      }
      expect(count).toBe(9);
    }
  });

  it("returns valid FEN format with 6 parts", () => {
    const result = constructNewFen(STARTING_FEN, "h2e2");
    const parts = result.split(" ");
    expect(parts).toHaveLength(6);
    // Board, turn, castling placeholder, en-passant placeholder, halfmove, fullmove
    expect(parts[1]).toMatch(/^[wb]$/);
    expect(parts[2]).toBe("-");
    expect(parts[3]).toBe("-");
  });
});

describe("game loop state transitions", () => {
  it("STARTING_FEN is valid", () => {
    const parts = STARTING_FEN.split(" ");
    expect(parts).toHaveLength(6);
    expect(parts[1]).toBe("w"); // white (red) to move
    const rows = parts[0].split("/");
    expect(rows).toHaveLength(10);
  });

  it("a sequence of moves produces different FENs", () => {
    const fen1 = constructNewFen(STARTING_FEN, "h2e2");
    const fen2 = constructNewFen(fen1, "h9e9");
    const fen3 = constructNewFen(fen2, "b2d2");
    expect(fen1).not.toBe(STARTING_FEN);
    expect(fen2).not.toBe(fen1);
    expect(fen3).not.toBe(fen2);
  });
});
