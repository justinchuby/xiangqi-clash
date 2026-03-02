/**
 * Tests for board position and UCCI move utilities.
 */

import { describe, it, expect } from "vitest";
import {
  parseFen,
  parseUcciMove,
  isValidUcciFormat,
} from "./uci-protocol";

describe("parseFen", () => {
  it("parses starting position", () => {
    const fen = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    const { board, turn } = parseFen(fen);

    expect(turn).toBe("w");
    expect(board).toHaveLength(10);

    // Row 0 (rank 10): rnbakabnr
    expect(board[0]).toEqual(["r", "n", "b", "a", "k", "a", "b", "n", "r"]);
    // Row 1 (rank 9): 9 empty
    expect(board[1]).toEqual([null, null, null, null, null, null, null, null, null]);
    // Row 2 (rank 8): 1c5c1
    expect(board[2][0]).toBeNull();
    expect(board[2][1]).toBe("c");
    expect(board[2][7]).toBe("c");
    // Row 9 (rank 1): RNBAKABNR
    expect(board[9]).toEqual(["R", "N", "B", "A", "K", "A", "B", "N", "R"]);
  });

  it("defaults to white turn", () => {
    const { turn } = parseFen("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR");
    expect(turn).toBe("w");
  });
});

describe("parseUcciMove", () => {
  it("parses h2e2", () => {
    const { from, to } = parseUcciMove("h2e2");
    expect(from).toEqual({ file: 7, rank: 2 });
    expect(to).toEqual({ file: 4, rank: 2 });
  });

  it("parses a0a9", () => {
    const { from, to } = parseUcciMove("a0a9");
    expect(from).toEqual({ file: 0, rank: 0 });
    expect(to).toEqual({ file: 0, rank: 9 });
  });

  it("parses e3e4", () => {
    const { from, to } = parseUcciMove("e3e4");
    expect(from).toEqual({ file: 4, rank: 3 });
    expect(to).toEqual({ file: 4, rank: 4 });
  });
});

describe("isValidUcciFormat", () => {
  it("accepts valid UCCI moves", () => {
    expect(isValidUcciFormat("h2e2")).toBe(true);
    expect(isValidUcciFormat("a0i9")).toBe(true);
    expect(isValidUcciFormat("e3e4")).toBe(true);
  });

  it("rejects invalid formats", () => {
    expect(isValidUcciFormat("h2e")).toBe(false); // too short
    expect(isValidUcciFormat("h2e2x")).toBe(false); // too long
    expect(isValidUcciFormat("j2e2")).toBe(false); // invalid file
    expect(isValidUcciFormat("")).toBe(false);
  });
});
