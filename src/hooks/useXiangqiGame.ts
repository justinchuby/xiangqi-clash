/**
 * Game loop hook for Xiangqi Clash.
 *
 * Orchestrates two Pikafish engines playing against each other:
 * 1. Red engine analyzes → gets top 3 candidates
 * 2. Best move is applied to the board
 * 3. Black engine analyzes → repeat
 *
 * Handles: turn management, move application, game-over detection,
 * pause/resume, speed control, and state updates.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Side,
  MoveRecord,
  GameStatus,
  GameResult,
  SpeedSetting,
  PikafishCandidate,
} from "../types";
import { STARTING_FEN } from "../types";
import { parseFen } from "../engine/uci-protocol";
import { evaluatePosition, detectCapture } from "../engine/heuristic-eval";
import type { WorkerInMessage, WorkerOutMessage } from "../engine/worker-protocol";

/** Speed → delay between moves in ms */
const SPEED_DELAY: Record<SpeedSetting, number> = {
  slow: 2000,
  medium: 1000,
  fast: 300,
};

/** Maximum moves before declaring a draw */
const MAX_MOVES = 200;

interface UseXiangqiGameOptions {
  wasmJsUrl?: string;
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
  engineStatus: { red: string; black: string };
  speed: SpeedSetting;
  isPaused: boolean;
  thinking: { player: Side; phase: "engine" } | null;
  candidates: PikafishCandidate[];
  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  setSpeed: (s: SpeedSetting) => void;
  resetGame: () => void;
}

export function useXiangqiGame(
  options: UseXiangqiGameOptions = {},
): UseXiangqiGameReturn {
  const { wasmJsUrl, speed: initialSpeed = "medium" } = options;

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
  const [thinking, setThinking] = useState<{ player: Side; phase: "engine" } | null>(null);
  const [candidates, setCandidates] = useState<PikafishCandidate[]>([]);

  // Engine workers (one per side)
  const redWorkerRef = useRef<Worker | null>(null);
  const blackWorkerRef = useRef<Worker | null>(null);
  const [engineStatus, setEngineStatus] = useState({ red: "idle", black: "idle" });

  // Refs for latest state in callbacks
  const fenRef = useRef(fen);
  const statusRef = useRef(status);
  const isPausedRef = useRef(isPaused);
  const speedRef = useRef(speed);
  const moveCountRef = useRef(moveCount);
  const currentTurnRef = useRef(currentTurn);
  const moveHistoryRef = useRef(moveHistory);
  const evalHistoryRef = useRef(evalHistory);
  const gameLoopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  fenRef.current = fen;
  statusRef.current = status;
  isPausedRef.current = isPaused;
  speedRef.current = speed;
  moveCountRef.current = moveCount;
  currentTurnRef.current = currentTurn;
  moveHistoryRef.current = moveHistory;
  evalHistoryRef.current = evalHistory;

  // === Engine Management ===

  const createEngine = useCallback((side: Side): Worker => {
    const worker = new Worker(
      new URL("../engine/pikafish-worker.ts", import.meta.url),
      { type: "module" },
    );

    worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
      const msg = event.data;
      switch (msg.type) {
        case "READY":
          setEngineStatus((prev) => ({
            ...prev,
            [side]: `ready (${msg.engineName})`,
          }));
          break;
        case "ERROR":
          setEngineStatus((prev) => ({ ...prev, [side]: `error: ${msg.message}` }));
          break;
      }
    };

    worker.onerror = () => {
      setEngineStatus((prev) => ({ ...prev, [side]: "crashed" }));
    };

    return worker;
  }, []);

  const initEngines = useCallback(() => {
    // Clean up existing workers
    redWorkerRef.current?.terminate();
    blackWorkerRef.current?.terminate();

    const redWorker = createEngine("red");
    const blackWorker = createEngine("black");

    redWorkerRef.current = redWorker;
    blackWorkerRef.current = blackWorker;

    const initMsg: WorkerInMessage = { type: "INIT", wasmJsUrl };
    redWorker.postMessage(initMsg);
    blackWorker.postMessage(initMsg);

    setEngineStatus({ red: "loading", black: "loading" });
  }, [createEngine, wasmJsUrl]);

  // === Move Application ===

  const applyMove = useCallback(
    (
      move: string,
      newFen: string,
      side: Side,
      engineCandidates: PikafishCandidate[],
    ) => {
      const prevFen = fenRef.current;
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
        isCheck: false, // TODO: detect check from engine output
        capturedPiece: capture.capturedPiece ?? undefined,
        commentary: null,
        reasoning: null,
        thinkingTime: 500,
        confidence: null,
      };

      setFen(newFen);
      setCurrentTurn(newTurn === "w" ? "red" : "black");
      setMoveHistory((prev) => [...prev, record]);
      setEvaluation(eval_);
      setEvalHistory((prev) => [...prev, eval_]);
      setLastMove(move);
      setMoveCount((prev) => prev + 1);
      setIsCheck(false); // TODO
      setCandidates(engineCandidates);
      setThinking(null);
    },
    [],
  );

  // === Game Loop ===

  const requestMove = useCallback(
    (side: Side) => {
      if (statusRef.current !== "playing" || isPausedRef.current) return;

      const worker = side === "red" ? redWorkerRef.current : blackWorkerRef.current;
      if (!worker) return;

      setThinking({ player: side, phase: "engine" });

      // One-time handler for this analysis
      const handler = (event: MessageEvent<WorkerOutMessage>) => {
        const msg = event.data;
        if (msg.type !== "RESULT") return;

        worker.removeEventListener("message", handler);

        if (statusRef.current !== "playing") return;

        // For now, the engine's best move is the move we play.
        // In full mode (Phase 2), the LLM picks from candidates.
        const bestMove = msg.bestMove;

        if (!bestMove) {
          // No legal moves — game over
          setGameResult({
            winner: side === "red" ? "black" : "red",
            reason: "stalemate",
          });
          setStatus("game_over");
          return;
        }

        // Apply the move — construct new FEN from candidates
        // In a real implementation, we'd have the engine output the resulting FEN.
        // For now, we use the eval from the candidate.
        applyMove(bestMove, constructNewFen(fenRef.current, bestMove), side, msg.candidates);

        // Check game-over conditions
        if (moveCountRef.current + 1 >= MAX_MOVES) {
          setGameResult({ winner: "draw", reason: "timeout" });
          setStatus("game_over");
          return;
        }

        // Schedule next move
        const delay = SPEED_DELAY[speedRef.current];
        gameLoopTimerRef.current = setTimeout(() => {
          const nextSide = side === "red" ? "black" : "red";
          requestMove(nextSide);
        }, delay);
      };

      worker.addEventListener("message", handler);

      const analyzeMsg: WorkerInMessage = {
        type: "ANALYZE",
        fen: fenRef.current,
        movetime: 500,
        multipv: 3,
      };
      worker.postMessage(analyzeMsg);
    },
    [applyMove],
  );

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
    setCandidates([]);
    setThinking(null);
    setStatus("playing");

    initEngines();

    // Wait for engines to init, then start
    setTimeout(() => {
      requestMove("red");
    }, 1000);
  }, [initEngines, requestMove]);

  const pauseGame = useCallback(() => {
    setIsPaused(true);
    if (gameLoopTimerRef.current) {
      clearTimeout(gameLoopTimerRef.current);
      gameLoopTimerRef.current = null;
    }
  }, []);

  const resumeGame = useCallback(() => {
    setIsPaused(false);
    requestMove(currentTurnRef.current);
  }, [requestMove]);

  const resetGame = useCallback(() => {
    setStatus("landing");
    setFen(STARTING_FEN);
    setGameResult(null);
    setMoveHistory([]);
    setEvalHistory([0]);
    setMoveCount(0);
    if (gameLoopTimerRef.current) {
      clearTimeout(gameLoopTimerRef.current);
    }
    redWorkerRef.current?.terminate();
    blackWorkerRef.current?.terminate();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (gameLoopTimerRef.current) clearTimeout(gameLoopTimerRef.current);
      redWorkerRef.current?.terminate();
      blackWorkerRef.current?.terminate();
    };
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
    engineStatus,
    speed,
    isPaused,
    thinking,
    candidates,
    startGame,
    pauseGame,
    resumeGame,
    setSpeed,
    resetGame,
  };
}

// === Helpers ===

/**
 * Construct a new FEN after applying a UCCI move.
 *
 * This is a simplified implementation that moves pieces on the board.
 * It doesn't validate legality (the engine ensures legal moves).
 */
function constructNewFen(fen: string, ucciMove: string): string {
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
