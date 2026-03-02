/**
 * Game loop hook for Xiangqi Clash.
 *
 * Orchestrates the game between two AI players via WebSocket:
 * 1. Send REQUEST_MOVE to server with FEN + legal moves
 * 2. Server (LLM or random fallback) returns MOVE_RESULT
 * 3. Apply move to board, update state, schedule next turn
 *
 * Handles: turn management, move application, game-over detection,
 * pause/resume, speed control, and state updates.
 */

import { useCallback, useRef, useState } from "react";
import type {
  Side,
  MoveRecord,
  GameStatus,
  GameResult,
  SpeedSetting,
  WSServerMessage,
} from "../types";
import { STARTING_FEN } from "../types";
import { parseFen } from "../engine/uci-protocol";
import { evaluatePosition, detectCapture } from "../engine/heuristic-eval";

/** Speed → delay between moves in ms */
const SPEED_DELAY: Record<SpeedSetting, number> = {
  slow: 2000,
  medium: 1000,
  fast: 300,
};

/** Maximum moves before declaring a draw */
const MAX_MOVES = 200;

interface UseXiangqiGameOptions {
  speed?: SpeedSetting;
}

interface UseXiangqiGameReturn {
  fen: string;
  status: GameStatus;
  currentTurn: Side;
  moveHistory: MoveRecord[];
  evaluation: number;
  evalHistory: number[];
  lastMove: string | null;
  moveCount: number;
  isCheck: boolean;
  gameResult: GameResult | null;
  speed: SpeedSetting;
  isPaused: boolean;
  thinking: { player: Side; phase: "deliberation" | "revealing" } | null;
  deliberation: string;
  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  setSpeed: (s: SpeedSetting) => void;
  resetGame: () => void;
  /** Call this when a WSServerMessage arrives from the WebSocket */
  handleServerMessage: (msg: WSServerMessage) => void;
  /** Call this to request a move — parent wires to useWebSocket.requestMove */
  requestNextMove: () => void;
}

export function useXiangqiGame(
  options: UseXiangqiGameOptions = {},
): UseXiangqiGameReturn {
  const { speed: initialSpeed = "medium" } = options;

  // Game state
  const [fen, setFen] = useState(STARTING_FEN);
  const [status, setStatus] = useState<GameStatus>("landing");
  const [currentTurn, setCurrentTurn] = useState<Side>("red");
  const [moveHistory, setMoveHistory] = useState<MoveRecord[]>([]);
  const [evaluation, setEvaluation] = useState(0);
  const [evalHistory, setEvalHistory] = useState<number[]>([0]);
  const [lastMove, setLastMove] = useState<string | null>(null);
  const [moveCount, setMoveCount] = useState(0);
  const [isCheck, setIsCheck] = useState(false);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [speed, setSpeed] = useState<SpeedSetting>(initialSpeed);
  const [isPaused, setIsPaused] = useState(false);
  const [thinking, setThinking] = useState<{
    player: Side;
    phase: "deliberation" | "revealing";
  } | null>(null);
  const [deliberation, setDeliberation] = useState("");

  // Refs for latest state in callbacks
  const fenRef = useRef(fen);
  const statusRef = useRef(status);
  const isPausedRef = useRef(isPaused);
  const speedRef = useRef(speed);
  const moveCountRef = useRef(moveCount);
  const currentTurnRef = useRef(currentTurn);
  const gameLoopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  fenRef.current = fen;
  statusRef.current = status;
  isPausedRef.current = isPaused;
  speedRef.current = speed;
  moveCountRef.current = moveCount;
  currentTurnRef.current = currentTurn;

  // === Move Application ===

  const applyMove = useCallback(
    (
      move: string,
      side: Side,
      commentary: string | null,
      reasoning: string | null,
      confidence: number | null,
      thinkingTime: number,
    ) => {
      const prevFen = fenRef.current;
      const newFen = constructNewFen(prevFen, move);
      const capture = detectCapture(prevFen, newFen);
      const eval_ = evaluatePosition(newFen);
      const { turn: newTurn } = parseFen(newFen);

      const record: MoveRecord = {
        moveNumber: moveCountRef.current + 1,
        ucci: move,
        fen: newFen,
        evaluation: eval_,
        player: side,
        isCapture: capture.isCapture,
        isCheck: false, // TODO: detect check
        capturedPiece: capture.capturedPiece ?? undefined,
        commentary,
        reasoning,
        thinkingTime,
        confidence,
      };

      setFen(newFen);
      setCurrentTurn(newTurn === "w" ? "red" : "black");
      setMoveHistory((prev) => [...prev, record]);
      setEvaluation(eval_);
      setEvalHistory((prev) => [...prev, eval_]);
      setLastMove(move);
      setMoveCount((prev) => prev + 1);
      setIsCheck(false);
      setThinking(null);
      setDeliberation("");
    },
    [],
  );

  // === Server Message Handler ===

  const handleServerMessage = useCallback(
    (msg: WSServerMessage) => {
      if (statusRef.current !== "playing") return;

      switch (msg.type) {
        case "PRE_MOVE_COMMENTARY":
          setThinking({ player: msg.player, phase: "deliberation" });
          setDeliberation((prev) => prev + msg.reasoning);
          break;

        case "MOVE_RESULT": {
          setThinking({ player: msg.player, phase: "revealing" });

          // Apply move after brief reveal delay
          setTimeout(() => {
            applyMove(
              msg.move,
              msg.player,
              msg.commentary,
              null, // reasoning was streamed via PRE_MOVE_COMMENTARY
              msg.confidence,
              msg.thinkingTime,
            );

            // Check game-over conditions
            if (moveCountRef.current + 1 >= MAX_MOVES) {
              setGameResult({ winner: "draw", reason: "timeout" });
              setStatus("game_over");
              return;
            }

            // Schedule next move request
            if (!isPausedRef.current) {
              const delay = SPEED_DELAY[speedRef.current];
              gameLoopTimerRef.current = setTimeout(() => {
                // Parent should call requestNextMove when this fires
                // We signal readiness by clearing thinking state
              }, delay);
            }
          }, 300);
          break;
        }

        case "ERROR":
          console.error("Server error:", msg.message);
          break;
      }
    },
    [applyMove],
  );

  // === Dummy requestNextMove for parent to wire ===
  const requestNextMove = useCallback(() => {
    if (statusRef.current !== "playing" || isPausedRef.current) return;
    setThinking({ player: currentTurnRef.current, phase: "deliberation" });
    setDeliberation("");
  }, []);

  // === Public API ===

  const startGame = useCallback(() => {
    setFen(STARTING_FEN);
    setCurrentTurn("red");
    setMoveHistory([]);
    setEvaluation(0);
    setEvalHistory([0]);
    setLastMove(null);
    setMoveCount(0);
    setIsCheck(false);
    setGameResult(null);
    setIsPaused(false);
    setThinking(null);
    setDeliberation("");
    setStatus("playing");
  }, []);

  const pauseGame = useCallback(() => {
    setIsPaused(true);
    if (gameLoopTimerRef.current) {
      clearTimeout(gameLoopTimerRef.current);
      gameLoopTimerRef.current = null;
    }
  }, []);

  const resumeGame = useCallback(() => {
    setIsPaused(false);
  }, []);

  const resetGame = useCallback(() => {
    setStatus("landing");
    setFen(STARTING_FEN);
    setGameResult(null);
    setMoveHistory([]);
    setEvalHistory([0]);
    setMoveCount(0);
    setThinking(null);
    setDeliberation("");
    if (gameLoopTimerRef.current) {
      clearTimeout(gameLoopTimerRef.current);
    }
  }, []);

  return {
    fen,
    status,
    currentTurn,
    moveHistory,
    evaluation,
    evalHistory,
    lastMove,
    moveCount,
    isCheck,
    gameResult,
    speed,
    isPaused,
    thinking,
    deliberation,
    startGame,
    pauseGame,
    resumeGame,
    setSpeed,
    resetGame,
    handleServerMessage,
    requestNextMove,
  };
}

// === Helpers ===

/**
 * Construct a new FEN after applying a UCCI move.
 *
 * Moves pieces on the board without legality validation
 * (the server ensures legal moves).
 */
export function constructNewFen(fen: string, ucciMove: string): string {
  const parts = fen.split(" ");
  const boardStr = parts[0];
  const currentTurn = parts[1] || "w";

  // Parse board into 2D array
  const rows = boardStr.split("/");
  const board: (string | null)[][] = [];
  for (const row of rows) {
    const boardRow: (string | null)[] = [];
    for (const ch of row) {
      if (ch >= "1" && ch <= "9") {
        for (let i = 0; i < parseInt(ch, 10); i++) boardRow.push(null);
      } else {
        boardRow.push(ch);
      }
    }
    board.push(boardRow);
  }

  // Parse move
  const fromFile = ucciMove.charCodeAt(0) - "a".charCodeAt(0);
  const fromRank = parseInt(ucciMove[1], 10);
  const toFile = ucciMove.charCodeAt(2) - "a".charCodeAt(0);
  const toRank = parseInt(ucciMove[3], 10);

  // FEN rows: row 0 = rank 9 (top), row 9 = rank 0 (bottom)
  const fromRow = 9 - fromRank;
  const toRow = 9 - toRank;

  // Move piece
  const piece = board[fromRow][fromFile];
  board[fromRow][fromFile] = null;
  board[toRow][toFile] = piece;

  // Reconstruct FEN board string
  const newRows: string[] = [];
  for (const row of board) {
    let rowStr = "";
    let emptyCount = 0;
    for (const cell of row) {
      if (cell === null) {
        emptyCount++;
      } else {
        if (emptyCount > 0) {
          rowStr += emptyCount.toString();
          emptyCount = 0;
        }
        rowStr += cell;
      }
    }
    if (emptyCount > 0) rowStr += emptyCount.toString();
    newRows.push(rowStr);
  }

  // Toggle turn
  const newTurn = currentTurn === "w" ? "b" : "w";

  // Increment move counters
  const halfMove = parseInt(parts[4] || "0", 10) + 1;
  const fullMove = currentTurn === "b"
    ? parseInt(parts[5] || "1", 10) + 1
    : parseInt(parts[5] || "1", 10);

  return `${newRows.join("/")} ${newTurn} - - ${halfMove} ${fullMove}`;
}
