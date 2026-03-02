/**
 * Board position and UCCI move utilities.
 *
 * Shared helpers for FEN parsing and UCCI move notation.
 * Used by both frontend (board rendering) and backend (move validation).
 */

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

/**
 * Convert file + rank coordinates to UCCI move string.
 * E.g. (7, 2, 4, 2) → "h2e2"
 */
export function toUcci(
  fromFile: number, fromRank: number,
  toFile: number, toRank: number,
): string {
  return String.fromCharCode("a".charCodeAt(0) + fromFile) + fromRank +
    String.fromCharCode("a".charCodeAt(0) + toFile) + toRank;
}
