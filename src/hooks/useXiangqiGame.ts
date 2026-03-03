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

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Side,
  MoveRecord,
  GameStatus,
  GameResult,
  SpeedSetting,
  GameMode,
  ThinkingPhase,
  WSServerMessage,
} from "../types";
import { STARTING_FEN } from "../types";
import { evaluatePosition, detectCapture, classifyMoveQuality, isMaterialSacrifice, computeAdaptiveDelay } from "../engine/heuristic-eval";
import type { MoveQuality } from "../engine/heuristic-eval";
import {
  getLegalMoves,
  makeMove,
  isGameOver,
  getGameResult,
  getTurn,
} from "../engine/xiangqi-rules";
import { detectOpening } from "../engine/opening-detection";
import type { RecognizedOpening } from "../data/opening-types";
import { toRecognizedOpening } from "../data/opening-adapter";

/** Speed → delay between moves in ms */
const SPEED_DELAY: Record<SpeedSetting, number> = {
  slow: 2000,
  medium: 1000,
  fast: 300,
};

/** Maximum moves before declaring a draw */
const MAX_MOVES = 200;

/** Client-side timeout for server move response (ms) */
const MOVE_RESPONSE_TIMEOUT = 30_000;

interface UseXiangqiGameOptions {
  speed?: SpeedSetting;
  /** Game mode: spectator (AI vs AI) or play (Human vs AI) */
  gameMode?: GameMode;
  /** Which side the human plays (only used in 'play' mode) */
  humanSide?: Side;
  /** Called when the game loop needs the next move from the server */
  onRequestMove?: (params: {
    player: Side;
    fen: string;
    legalMoves: string[];
    moveNumber: number;
    gameHistory: string[];
    opponentMoveQuality?: MoveQuality | null;
    opponentEvalDelta?: number;
  }) => void;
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
  thinking: { player: Side; phase: ThinkingPhase } | null;
  deliberation: string;
  /** Active momentum alert (auto-clears after 2s) */
  momentumAlert: { type: MoveQuality; player: Side; playerName?: string } | null;
  /** True when it's the human's turn and we're waiting for board click */
  awaitingHumanMove: boolean;
  /** Legal moves for the current position (exposed for board interaction) */
  currentLegalMoves: string[];
  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  setSpeed: (s: SpeedSetting) => void;
  resetGame: () => void;
  /** Call this when a WSServerMessage arrives from the WebSocket */
  handleServerMessage: (msg: WSServerMessage) => void;
  /** Call this to request a move — parent wires to useWebSocket.requestMove */
  requestNextMove: () => void;
  /** Submit a human move (UCCI format). Only valid when awaitingHumanMove is true. */
  submitHumanMove: (ucciMove: string) => boolean;
  /** Force game over from external source (e.g., clock timeout) */
  forceGameOver: (result: GameResult) => void;
  /** Detected opening (null if none recognized yet) — Phase 16 */
  recognizedOpening: RecognizedOpening | null;
  /** Move number where game left the opening book (null if still in book) */
  bookDepartureMove: number | null;
}

export function useXiangqiGame(
  options: UseXiangqiGameOptions = {},
): UseXiangqiGameReturn {
  const {
    speed: initialSpeed = "medium",
    gameMode = "watch",
    humanSide,
    onRequestMove,
  } = options;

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
    phase: ThinkingPhase;
  } | null>(null);
  const [deliberation, setDeliberation] = useState("");
  const [momentumAlert, setMomentumAlert] = useState<{
    type: MoveQuality;
    player: Side;
    playerName?: string;
  } | null>(null);
  const [awaitingHumanMove, setAwaitingHumanMove] = useState(false);
  /** Currently recognized opening (null if none detected) */
  const [recognizedOpening, setRecognizedOpening] = useState<RecognizedOpening | null>(null);
  /** Move number where game left the opening book */
  const [bookDepartureMove, setBookDepartureMove] = useState<number | null>(null);

  // Refs for latest state in callbacks
  const fenRef = useRef(fen);
  const statusRef = useRef(status);
  const isPausedRef = useRef(isPaused);
  const speedRef = useRef(speed);
  const moveCountRef = useRef(moveCount);
  const currentTurnRef = useRef(currentTurn);
  const gameLoopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRequestMoveRef = useRef(onRequestMove);
  const moveHistoryRef = useRef(moveHistory);
  const evalHistoryRef = useRef(evalHistory);
  const gameModeRef = useRef(gameMode);
  const humanSideRef = useRef(humanSide);
  /** Legal moves for the current position — used for client-side fallback */
  const currentLegalMovesRef = useRef<string[]>([]);
  /** Timer for detecting missing MOVE_RESULT from server */
  const moveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Ref to break circular dependency: applyMoveToStateSafe → triggerMoveRequest */
  const triggerMoveRequestRef = useRef<() => void>(() => {});
  /** Timer for auto-clearing momentum alert after 2s */
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Guard: true while a human move is being processed (prevents double-submit) */
  const isSubmittingRef = useRef(false);
  /** Timestamp when human turn began — for measuring human thinking time */
  const humanTurnStartRef = useRef<number>(0);
  /** Tracks the first move where game leaves opening book */
  const bookDepartureMoveRef = useRef<number | null>(null);

  fenRef.current = fen;
  statusRef.current = status;
  isPausedRef.current = isPaused;
  speedRef.current = speed;
  moveCountRef.current = moveCount;
  currentTurnRef.current = currentTurn;
  onRequestMoveRef.current = onRequestMove;
  moveHistoryRef.current = moveHistory;
  evalHistoryRef.current = evalHistory;
  gameModeRef.current = gameMode;
  humanSideRef.current = humanSide;

  // === Request Move Helper ===

  /** Pick a random legal move as client-side fallback */
  const fallbackRandomMove = useCallback(() => {
    const moves = currentLegalMovesRef.current;
    if (moves.length === 0) return;

    const randomMove = moves[Math.floor(Math.random() * moves.length)];
    const player = currentTurnRef.current;
    console.warn(`Client-side fallback: random move ${randomMove}`);

    // Clear the server timeout
    if (moveTimeoutRef.current) {
      clearTimeout(moveTimeoutRef.current);
      moveTimeoutRef.current = null;
    }

    applyMoveToStateSafe(
      randomMove,
      player,
      "A move made in haste...",
      null,
      0.3,
      0,
    );
  }, []);

  /**
   * Apply a move to state with error recovery.
   * On illegal move: logs error and falls back to random legal move.
   */
  const applyMoveToStateSafe = useCallback(
    (
      ucciMove: string,
      side: Side,
      commentary: string | null,
      _reasoning: string | null,
      confidence: number | null,
      thinkingTime: number,
    ) => {
      const prevFen = fenRef.current;

      // Use xiangqi-rules for validated move application + game state
      let moveResult;
      try {
        moveResult = makeMove(prevFen, ucciMove);
      } catch {
        // P1 FIX: Illegal move from server — fall back to random legal move
        console.error(`Illegal move from server: ${ucciMove} — using random fallback`);
        const moves = currentLegalMovesRef.current;
        if (moves.length > 0) {
          const fallback = moves[Math.floor(Math.random() * moves.length)];
          try {
            moveResult = makeMove(prevFen, fallback);
            ucciMove = fallback;
            commentary = "An unexpected move...";
            confidence = 0.3;
          } catch {
            // Double failure — give up this turn, retry
            console.error("Double failure: random fallback also illegal");
            setThinking(null);
            setDeliberation("");
            const delay = SPEED_DELAY[speedRef.current];
            gameLoopTimerRef.current = setTimeout(() => {
              triggerMoveRequestRef.current();
            }, delay);
            return;
          }
        } else {
          // No legal moves — game should be over
          setThinking(null);
          setDeliberation("");
          return;
        }
      }

      const newFen = moveResult.fen;
      const eval_ = evaluatePosition(newFen);
      const capture = detectCapture(prevFen, newFen);
      const newTurn = getTurn(newFen);

      // === Move quality classification ===
      const prevEval = evalHistoryRef.current[evalHistoryRef.current.length - 1] ?? 0;
      // Delta from the mover's perspective: positive = good for mover
      const rawDelta = eval_ - prevEval;
      const moverDelta = side === "red" ? rawDelta : -rawDelta;
      // FEN from 2 moves ago (before opponent's last move) for sacrifice detection
      const history = moveHistoryRef.current;
      const fenTwoMovesAgo = history.length >= 2 ? history[history.length - 2].fen : undefined;
      const sacrifice = isMaterialSacrifice(prevFen, newFen, side, fenTwoMovesAgo);
      const quality = classifyMoveQuality(moverDelta, moveResult.isCapture, sacrifice);

      const record: MoveRecord = {
        moveNumber: moveCountRef.current + 1,
        ucci: ucciMove,
        fen: newFen,
        evaluation: eval_,
        player: side,
        isCapture: moveResult.isCapture,
        isCheck: moveResult.isCheck,
        capturedPiece: (moveResult.capturedPiece ?? capture.capturedPiece) ?? undefined,
        commentary,
        reasoning: _reasoning,
        thinkingTime,
        confidence,
        quality,
        evalDelta: moverDelta,
      };

      setFen(newFen);
      setCurrentTurn(newTurn);
      setMoveHistory((prev) => [...prev, record]);
      setEvaluation(eval_);
      setEvalHistory((prev) => [...prev, eval_]);
      setLastMove(ucciMove);
      setMoveCount((prev) => prev + 1);
      setIsCheck(moveResult.isCheck);
      setThinking(null);
      setDeliberation("");

      // === Opening detection — run after each move ===
      const allMoves = [...moveHistoryRef.current.map(r => r.ucci), ucciMove];
      const detected = detectOpening(allMoves);
      if (detected) {
        setRecognizedOpening(prev => {
          // Only update if deeper match or first detection
          if (!prev || detected.matchDepth > (prev.detectedAtMove ?? 0)) {
            return toRecognizedOpening(detected, moveCountRef.current + 1);
          }
          return prev;
        });
      }
      // Track book departure: first move where moves exceed matched depth
      if (bookDepartureMoveRef.current === null && moveCountRef.current > 0) {
        const isOutOfBook = !detected || detected.matchDepth < allMoves.length;
        if (isOutOfBook) {
          setBookDepartureMove(moveCountRef.current + 1);
          bookDepartureMoveRef.current = moveCountRef.current + 1;
        }
      }

      // === Momentum alert — fires for dramatic moves only ===
      const alertTypes: MoveQuality[] = ["brilliant", "great", "mistake", "blunder"];
      if (alertTypes.includes(quality)) {
        // Clear any existing alert timer
        if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
        setMomentumAlert({ type: quality, player: side });
        alertTimerRef.current = setTimeout(() => {
          setMomentumAlert(null);
          alertTimerRef.current = null;
        }, 2000);
      }

      // Check game-over conditions
      if (moveResult.isGameOver || moveCountRef.current + 1 >= MAX_MOVES) {
        const result = moveResult.isGameOver
          ? getGameResult(newFen)
          : { winner: "draw" as const, reason: "timeout" as const };
        if (result) {
          setGameResult(result);
          setStatus("game_over");
        }
        return;
      }

      // Schedule next turn
      if (!isPausedRef.current) {
        const isNextTurnHuman = gameModeRef.current === "play" && newTurn === humanSideRef.current;
        if (isNextTurnHuman) {
          // Refresh legal moves for the NEW position before awaiting human input
          currentLegalMovesRef.current = getLegalMoves(newFen);
          isSubmittingRef.current = false;
          humanTurnStartRef.current = performance.now();
          setAwaitingHumanMove(true);
        } else {
          // AI's turn — schedule move request with adaptive delay
          const baseDelay = SPEED_DELAY[speedRef.current];
          const delay = computeAdaptiveDelay(baseDelay, moverDelta);
          gameLoopTimerRef.current = setTimeout(() => {
            triggerMoveRequestRef.current();
          }, delay);
        }
      }
    },
    [],
  );

  const triggerMoveRequest = useCallback(() => {
    if (statusRef.current !== "playing" || isPausedRef.current) return;

    const currentFen = fenRef.current;
    const player = currentTurnRef.current;

    // Check game over before requesting
    if (isGameOver(currentFen)) {
      const result = getGameResult(currentFen);
      if (result) {
        setGameResult(result);
        setStatus("game_over");
      }
      return;
    }

    const legal = getLegalMoves(currentFen);
    if (legal.length === 0) {
      setGameResult({
        winner: player === "red" ? "black" : "red",
        reason: "stalemate",
      });
      setStatus("game_over");
      return;
    }

    // Cache legal moves for fallback recovery
    currentLegalMovesRef.current = legal;

    setThinking({ player, phase: "deliberation" });
    setDeliberation("");

    const gameHistoryMoves = moveHistoryRef.current.map((r) => r.ucci);

    // Opponent's last move quality context (for dialogue between archetypes)
    const lastMove = moveHistoryRef.current[moveHistoryRef.current.length - 1];
    const opponentMoveQuality = lastMove?.quality;
    const opponentEvalDelta = lastMove?.evalDelta;

    onRequestMoveRef.current?.({
      player,
      fen: currentFen,
      legalMoves: legal,
      moveNumber: moveCountRef.current + 1,
      gameHistory: gameHistoryMoves,
      opponentMoveQuality,
      opponentEvalDelta,
    });

    // P2 FIX: Start client-side timeout for missing MOVE_RESULT
    if (moveTimeoutRef.current) clearTimeout(moveTimeoutRef.current);
    moveTimeoutRef.current = setTimeout(() => {
      if (statusRef.current === "playing" && !isPausedRef.current) {
        console.warn("Server move response timed out — using client-side fallback");
        fallbackRandomMove();
      }
    }, MOVE_RESPONSE_TIMEOUT);
  }, [fallbackRandomMove]);

  // Keep ref in sync for use inside applyMoveToStateSafe (breaks circular dep)
  triggerMoveRequestRef.current = triggerMoveRequest;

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
          // Clear the response timeout — server responded
          if (moveTimeoutRef.current) {
            clearTimeout(moveTimeoutRef.current);
            moveTimeoutRef.current = null;
          }

          // Phase 2a: Decision glow (300ms) — mood-colored glow on PlayerCard
          setThinking({ player: msg.player, phase: "decision_glow" });

          setTimeout(() => {
            // Phase 2b: Sacred beat (200ms) — NOTHING happens. No animation,
            // no spinner. ThinkingBubble freezes. The audience holds its breath.
            setThinking({ player: msg.player, phase: "sacred_beat" });

            setTimeout(() => {
              // Phase 3: Piece moves
              setThinking({ player: msg.player, phase: "revealing" });
              applyMoveToStateSafe(
                msg.move,
                msg.player,
                msg.commentary,
                null, // reasoning was streamed via PRE_MOVE_COMMENTARY
                msg.confidence,
                msg.thinkingTime,
              );
            }, 200); // sacred beat duration
          }, 300); // decision glow duration
          break;
        }

        case "ERROR":
          console.error("Server error:", msg.message);
          // If we're waiting for a move and get an error, fall back
          if (moveTimeoutRef.current) {
            clearTimeout(moveTimeoutRef.current);
            moveTimeoutRef.current = null;
            fallbackRandomMove();
          }
          break;
      }
    },
    [applyMoveToStateSafe, fallbackRandomMove],
  );

  const requestNextMove = useCallback(() => {
    triggerMoveRequest();
  }, [triggerMoveRequest]);

  /**
   * Submit a human move. Only valid when awaitingHumanMove is true.
   * Returns true if the move was accepted, false if rejected.
   */
  const submitHumanMove = useCallback(
    (ucciMove: string): boolean => {
      if (statusRef.current !== "playing") return false;
      if (!awaitingHumanMove) return false;
      if (isSubmittingRef.current) return false;

      // Validate the move is legal
      const legal = currentLegalMovesRef.current;
      if (!legal.includes(ucciMove)) return false;

      isSubmittingRef.current = true;
      setAwaitingHumanMove(false);
      const humanThinkMs = humanTurnStartRef.current > 0
        ? Math.round(performance.now() - humanTurnStartRef.current)
        : 0;
      applyMoveToStateSafe(
        ucciMove,
        currentTurnRef.current,
        null, // no commentary for human moves
        null, // no reasoning
        null, // no confidence
        humanThinkMs,
      );
      return true;
    },
    [awaitingHumanMove, applyMoveToStateSafe],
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
    setThinking(null);
    setDeliberation("");
    setMomentumAlert(null);
    setAwaitingHumanMove(false);
    setRecognizedOpening(null);
    setBookDepartureMove(null);
    bookDepartureMoveRef.current = null;
    isSubmittingRef.current = false;
    if (alertTimerRef.current) { clearTimeout(alertTimerRef.current); alertTimerRef.current = null; }
    setStatus("playing");
    // First move request is triggered by the useEffect watching status
  }, []);

  const pauseGame = useCallback(() => {
    setIsPaused(true);
    if (gameLoopTimerRef.current) {
      clearTimeout(gameLoopTimerRef.current);
      gameLoopTimerRef.current = null;
    }
    if (moveTimeoutRef.current) {
      clearTimeout(moveTimeoutRef.current);
      moveTimeoutRef.current = null;
    }
  }, []);

  const resumeGame = useCallback(() => {
    setIsPaused(false);
    // Re-trigger move request if we're not currently thinking
    if (!thinking) {
      const delay = SPEED_DELAY[speedRef.current];
      gameLoopTimerRef.current = setTimeout(() => {
        triggerMoveRequest();
      }, delay);
    }
  }, [thinking, triggerMoveRequest]);

  const resetGame = useCallback(() => {
    setStatus("landing");
    setFen(STARTING_FEN);
    setGameResult(null);
    setMoveHistory([]);
    setEvalHistory([0]);
    setMoveCount(0);
    setThinking(null);
    setDeliberation("");
    setMomentumAlert(null);
    setAwaitingHumanMove(false);
    setRecognizedOpening(null);
    setBookDepartureMove(null);
    bookDepartureMoveRef.current = null;
    isSubmittingRef.current = false;
    currentLegalMovesRef.current = [];
    if (alertTimerRef.current) { clearTimeout(alertTimerRef.current); alertTimerRef.current = null; }
    if (gameLoopTimerRef.current) {
      clearTimeout(gameLoopTimerRef.current);
      gameLoopTimerRef.current = null;
    }
    if (moveTimeoutRef.current) {
      clearTimeout(moveTimeoutRef.current);
      moveTimeoutRef.current = null;
    }
  }, []);

  // === Auto-start effect: trigger first move when game starts ===
  useEffect(() => {
    if (status === "playing" && moveCount === 0 && !thinking) {
      // Compute legal moves for the starting position
      const legal = getLegalMoves(STARTING_FEN);
      currentLegalMovesRef.current = legal;

      const isHumanFirst = gameMode === "play" && humanSide === "red";
      if (isHumanFirst) {
        // Human plays first — wait for board click
        humanTurnStartRef.current = performance.now();
        setAwaitingHumanMove(true);
      } else {
        // AI plays first — small delay so state is settled
        const timer = setTimeout(() => {
          triggerMoveRequest();
        }, 200);
        return () => clearTimeout(timer);
      }
    }
  }, [status, moveCount, thinking, triggerMoveRequest, gameMode, humanSide]);

  // Cleanup all timer refs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (alertTimerRef.current) { clearTimeout(alertTimerRef.current); alertTimerRef.current = null; }
      if (gameLoopTimerRef.current) { clearTimeout(gameLoopTimerRef.current); gameLoopTimerRef.current = null; }
      if (moveTimeoutRef.current) { clearTimeout(moveTimeoutRef.current); moveTimeoutRef.current = null; }
    };
  }, []);

  /** Force game over from external source (e.g., clock timeout) */
  const forceGameOver = useCallback((result: GameResult) => {
    if (statusRef.current === "game_over") return;
    setGameResult(result);
    setStatus("game_over");
    setThinking(null);
    setAwaitingHumanMove(false);
    if (gameLoopTimerRef.current) { clearTimeout(gameLoopTimerRef.current); gameLoopTimerRef.current = null; }
    if (moveTimeoutRef.current) { clearTimeout(moveTimeoutRef.current); moveTimeoutRef.current = null; }
    if (alertTimerRef.current) { clearTimeout(alertTimerRef.current); alertTimerRef.current = null; }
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
    momentumAlert,
    awaitingHumanMove,
    currentLegalMoves: currentLegalMovesRef.current,
    startGame,
    pauseGame,
    resumeGame,
    setSpeed,
    resetGame,
    handleServerMessage,
    requestNextMove,
    submitHumanMove,
    forceGameOver,
    recognizedOpening,
    bookDepartureMove,
  };
}

// === Helpers ===

/**
 * Construct a new FEN after applying a UCCI move.
 *
 * @deprecated Use makeMove() from xiangqi-rules.ts instead.
 * Kept for backward compatibility — does not validate legality.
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
