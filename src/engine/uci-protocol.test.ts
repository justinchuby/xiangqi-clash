/**
 * Tests for UCI protocol builder and parser.
 */

import { describe, it, expect } from "vitest";
import {
  buildPositionCommand,
  buildGoCommand,
  buildInitCommands,
  parseInfoLines,
  parseBestMove,
  isReadyOk,
  isUciOk,
  parseFen,
  parseUcciMove,
} from "./uci-protocol";

describe("buildPositionCommand", () => {
  it("formats position fen command", () => {
    const fen = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";
    expect(buildPositionCommand(fen)).toBe(`position fen ${fen}`);
  });
});

describe("buildGoCommand", () => {
  it("formats go movetime with multipv", () => {
    const result = buildGoCommand(500, 3);
    expect(result).toContain("setoption name MultiPV value 3");
    expect(result).toContain("go movetime 500");
  });
});

describe("buildInitCommands", () => {
  it("returns uci and isready", () => {
    const cmds = buildInitCommands();
    expect(cmds).toEqual(["uci", "isready"]);
  });
});

describe("parseInfoLines", () => {
  it("parses single multipv line", () => {
    const lines = [
      "info depth 12 seldepth 18 multipv 1 score cp 45 nodes 123456 nps 456789 pv h2e2 h9g7 b0c2",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].move).toBe("h2e2");
    expect(candidates[0].eval).toBe(45);
    expect(candidates[0].depth).toBe(12);
    expect(candidates[0].pv).toEqual(["h2e2", "h9g7", "b0c2"]);
  });

  it("parses multiple multipv lines", () => {
    const lines = [
      "info depth 10 multipv 1 score cp 50 pv h2e2 h9g7",
      "info depth 10 multipv 2 score cp 30 pv b0c2 h9g7",
      "info depth 10 multipv 3 score cp 10 pv e3e4 g6g5",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates).toHaveLength(3);
    expect(candidates[0].move).toBe("h2e2");
    expect(candidates[1].move).toBe("b0c2");
    expect(candidates[2].move).toBe("e3e4");
  });

  it("handles mate scores", () => {
    const lines = [
      "info depth 20 multipv 1 score mate 3 pv h2e2 e9f9 e2e9",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].eval).toBe(30000 - 300); // mate in 3
  });

  it("handles negative mate scores", () => {
    const lines = [
      "info depth 20 multipv 1 score mate -2 pv h2e2 e9f9",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates[0].eval).toBe(-30000 + 200); // mated in 2
  });

  it("keeps latest depth for each multipv", () => {
    const lines = [
      "info depth 8 multipv 1 score cp 30 pv h2e2",
      "info depth 10 multipv 1 score cp 45 pv h2e2 h9g7",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].eval).toBe(45);
    expect(candidates[0].depth).toBe(10);
  });

  it("ignores non-info lines", () => {
    const lines = [
      "bestmove h2e2 ponder h9g7",
      "info depth 10 multipv 1 score cp 50 pv h2e2",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates).toHaveLength(1);
  });

  it("ignores info lines without multipv", () => {
    const lines = [
      "info depth 10 score cp 50 nodes 1000 nps 50000",
    ];
    const candidates = parseInfoLines(lines);
    expect(candidates).toHaveLength(0);
  });
});

describe("parseBestMove", () => {
  it("extracts move from bestmove line", () => {
    expect(parseBestMove("bestmove h2e2 ponder h9g7")).toBe("h2e2");
  });

  it("handles bestmove without ponder", () => {
    expect(parseBestMove("bestmove b0c2")).toBe("b0c2");
  });

  it("returns null for non-bestmove lines", () => {
    expect(parseBestMove("info depth 10 score cp 50")).toBeNull();
  });
});

describe("isReadyOk", () => {
  it("matches readyok", () => {
    expect(isReadyOk("readyok")).toBe(true);
    expect(isReadyOk("  readyok  ")).toBe(true);
    expect(isReadyOk("uciok")).toBe(false);
  });
});

describe("isUciOk", () => {
  it("matches uciok", () => {
    expect(isUciOk("uciok")).toBe(true);
    expect(isUciOk("  uciok  ")).toBe(true);
    expect(isUciOk("readyok")).toBe(false);
  });
});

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
