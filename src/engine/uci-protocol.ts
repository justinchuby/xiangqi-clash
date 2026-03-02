/**
 * Board position utilities and UCCI move notation helpers.
 *
 * Core utilities for FEN parsing and UCCI move notation used by both
 * frontend (board rendering) and backend (move validation).
 * Also includes legacy UCI protocol functions for compatibility with
 * pikafish-worker.ts (deprecated, pending cleanup).
 */

import type { PikafishCandidate } from "../types";

// === FEN Parsing ===

/**
 * Parse a Xiangqi FEN string into board array.
 * Returns 10 rows × 9 cols (rank 10 at index 0, rank 1 at index 9).
 */
export function parseFen(
  fen: string,
): { board: (string | null)[][]; turn: "w" | "b" } {
  const parts = fen.split(" ");
  const boardStr = parts[0];
  const turn = (parts[1] ?? "w") as "w" | "b";

  const rows = boardStr.split("/");
  const board: (string | null)[][] = [];

  for (const row of rows) {
    const boardRow: (string | null)[] = [];
    for (const ch of row) {
      if (ch >= "1" && ch <= "9") {
        for (let i = 0; i < parseInt(ch, 10); i++) {
          boardRow.push(null);
        }
      } else {
        boardRow.push(ch);
      }
    }
    board.push(boardRow);
  }

  return { board, turn };
}

// === UCCI Move Parsing ===

/**
 * Convert UCCI move string to from/to positions.
 * UCCI: "h2e2" → from: {file: 7, rank: 1}, to: {file: 4, rank: 1}
 * File: a=0, b=1, ..., i=8
 * Rank: 0=rank 0 (bottom for red), 9=rank 9 (top)
 */
export function parseUcciMove(
  ucci: string,
): { from: { file: number; rank: number }; to: { file: number; rank: number } } {
  const fromFile = ucci.charCodeAt(0) - "a".charCodeAt(0);
  const fromRank = parseInt(ucci[1], 10);
  const toFile = ucci.charCodeAt(2) - "a".charCodeAt(0);
  const toRank = parseInt(ucci[3], 10);

  return {
    from: { file: fromFile, rank: fromRank },
    to: { file: toFile, rank: toRank },
  };
}

/**
 * Check if a UCCI move string is valid format (4 chars: file+rank+file+rank).
 */
export function isValidUcciFormat(move: string): boolean {
  if (move.length !== 4) return false;
  const fileChars = "abcdefghi";
  const rankChars = "0123456789";
  return (
    fileChars.includes(move[0]) &&
    rankChars.includes(move[1]) &&
    fileChars.includes(move[2]) &&
    rankChars.includes(move[3])
  );
}

// === UCI Protocol Commands ===

export function buildPositionCommand(fen: string): string {
  return `position fen ${fen}`;
}

export function buildGoCommand(movetime: number, multipv: number): string {
  return `setoption name MultiPV value ${multipv}\ngo movetime ${movetime}`;
}

export function buildInitCommands(): string[] {
  return ["uci", "isready"];
}

/**
 * Parse UCI "info" lines into candidate moves.
 * MultiPV lines look like:
 *   info depth 12 seldepth 18 multipv 1 score cp 45 nodes 123456 nps 456789 pv h2e2 h9g7 ...
 */
export function parseInfoLines(lines: string[]): PikafishCandidate[] {
  const candidateMap = new Map<number, PikafishCandidate>();

  for (const line of lines) {
    if (!line.startsWith("info")) continue;
    const multipvMatch = line.match(/multipv\s+(\d+)/);
    if (!multipvMatch) continue;

    const multipvIndex = parseInt(multipvMatch[1], 10);
    const depthMatch = line.match(/depth\s+(\d+)/);
    const scoreMatch = line.match(/score\s+cp\s+(-?\d+)/);
    const mateMatch = line.match(/score\s+mate\s+(-?\d+)/);
    const pvMatch = line.match(/\bpv\s+(.+)/);
    if (!pvMatch) continue;

    const pv = pvMatch[1].trim().split(/\s+/);
    const move = pv[0];
    const depth = depthMatch ? parseInt(depthMatch[1], 10) : 0;

    let evalScore: number;
    if (mateMatch) {
      const mateIn = parseInt(mateMatch[1], 10);
      evalScore = mateIn > 0 ? 30000 - mateIn * 100 : -30000 - mateIn * 100;
    } else if (scoreMatch) {
      evalScore = parseInt(scoreMatch[1], 10);
    } else {
      evalScore = 0;
    }

    candidateMap.set(multipvIndex, { move, eval: evalScore, pv, depth });
  }

  const sortedKeys = [...candidateMap.keys()].sort((a, b) => a - b);
  return sortedKeys.map((key) => candidateMap.get(key)!);
}

/** Parse UCI "bestmove" line. */
export function parseBestMove(line: string): string | null {
  const match = line.match(/^bestmove\s+(\S+)/);
  return match ? match[1] : null;
}

/** Check if a line indicates UCI is ready. */
export function isReadyOk(line: string): boolean {
  return line.trim() === "readyok";
}

/** Check if a line indicates UCI identification is complete. */
export function isUciOk(line: string): boolean {
  return line.trim() === "uciok";
}
