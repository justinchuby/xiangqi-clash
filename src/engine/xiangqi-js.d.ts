/**
 * Type declarations for xiangqi.js (lengyanyu258/xiangqi.js).
 *
 * xiangqi.js is a CommonJS module that provides Xiangqi move generation,
 * validation, check/checkmate/stalemate detection, and FEN support.
 */

declare module "xiangqi.js" {
  type Color = "r" | "b";
  type PieceSymbol = "k" | "a" | "b" | "n" | "r" | "c" | "p";
  type FlagChar = "n" | "c"; // n = normal, c = capture

  interface BoardPiece {
    type: PieceSymbol;
    color: Color;
  }

  interface VerboseMove {
    color: Color;
    from: string;
    to: string;
    flags: FlagChar;
    piece: string; // uppercase for Red, lowercase for Black
    iccs: string; // UCCI notation e.g. "h2e2"
    captured?: PieceSymbol;
  }

  interface MovesOptions {
    verbose?: boolean;
    square?: string;
  }

  export class Xiangqi {
    constructor(fen?: string);

    /** Get all legal moves. Returns UCCI strings or verbose objects. */
    moves(options?: { verbose: false } | { square?: string }): string[];
    moves(options: { verbose: true; square?: string }): VerboseMove[];

    /** Make a move. Returns move object or null if illegal. */
    move(move: string): VerboseMove | null;

    /** Undo the last move. Returns the move object or null. */
    undo(): VerboseMove | null;

    /** Get the current FEN string. */
    fen(): string;

    /** Load a FEN position. Returns true if valid. */
    load(fen: string): boolean;

    /** Reset to starting position. */
    reset(): void;

    /** Clear the board. */
    clear(): void;

    /** Get the side to move: 'r' (Red) or 'b' (Black). */
    turn(): Color;

    /** Get the piece at a square, or null if empty. */
    get(square: string): BoardPiece | null;

    /** Place a piece on a square. Returns true if successful. */
    put(piece: BoardPiece, square: string): boolean;

    /** Remove a piece from a square. Returns the piece or null. */
    remove(square: string): BoardPiece | null;

    /** Get 10×9 board as 2D array (row 0 = rank 9, row 9 = rank 0). */
    board(): (BoardPiece | null)[][];

    /** Returns ASCII diagram of the current position. */
    ascii(): string;

    /** Game state detection */
    game_over(): boolean;
    in_check(): boolean;
    in_checkmate(): boolean;
    in_stalemate(): boolean;
    in_draw(): boolean;
    in_threefold_repetition(): boolean;
    insufficient_material(): boolean;

    /** Move history */
    history(options?: { verbose: false }): string[];
    history(options: { verbose: true }): VerboseMove[];

    /** PGN support */
    pgn(options?: { max_width?: number; newline_char?: string }): string;
    load_pgn(
      pgn: string,
      options?: { newline_char?: string; sloppy?: boolean },
    ): boolean;

    /** Header information */
    header(...args: string[]): Record<string, string>;

    /** Piece constants */
    readonly PAWN: "p";
    readonly KNIGHT: "n";
    readonly BISHOP: "b";
    readonly ROOK: "r";
    readonly CANNON: "c";
    readonly ADVISOR: "a";
    readonly KING: "k";
    readonly RED: "r";
    readonly BLACK: "b";
  }
}
