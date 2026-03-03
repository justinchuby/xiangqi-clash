/**
 * ReplayViewer — main replay interface.
 *
 * Responsive layout: side-by-side ≥768px, stacked <768px.
 * Board (read-only, w-[45%] desktop) + sidebar (move list + advantage chart).
 * Playback controls below board. Material display below controls.
 * Keyboard shortcuts: ← → Home End Space. Focus trap.
 *
 * Phase 11 — Replay & Analysis.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameReplay } from "../data/replay-types";
import { DEFAULT_PLAYBACK_SPEED } from "../data/replay-types";
import { STARTING_FEN } from "../types";
import { parseFen } from "../engine/uci-protocol";
import { XiangqiBoard } from "./XiangqiBoard";
import { PlaybackControls } from "./PlaybackControls";
import { MoveListPanel } from "./MoveListPanel";
import { AdvantageChart } from "./AdvantageChart";
import { MaterialDisplay } from "./MaterialDisplay";
import { ReplayError } from "./ReplayError";
import { OpeningBadge } from "./OpeningBadge";
import { ARCHETYPES, type ArchetypeId } from "../archetypes";
import type { SoundEvent } from "../hooks/useSoundEngine";
import { detectOpening } from "../engine/opening-detection";
import { toRecognizedOpening } from "../data/opening-adapter";
import { isInBook } from "../engine/opening-detection";
import type { RecognizedOpening } from "../data/opening-types";

interface ReplayViewerProps {
  replay: GameReplay | null;
  error?: boolean;
  onBack: () => void;
  /** Optional sound callback for replay move/capture/check sounds */
  playSound?: (event: SoundEvent) => void;
  /** Speak commentary text (voice narration, Phase 17) */
  speakCommentary?: (text: string) => void;
}

/** Reconstruct FEN at a given move index (0 = starting position) */
function reconstructFen(moves: { ucci: string }[], moveIndex: number): string {
  if (moveIndex <= 0) return STARTING_FEN;

  // Build FEN by applying moves sequentially
  // We use a simple approach: parse starting FEN, apply each UCCI move
  let fen = STARTING_FEN;
  for (let i = 0; i < moveIndex && i < moves.length; i++) {
    fen = applyUcciMove(fen, moves[i].ucci);
  }
  return fen;
}

/** Apply a UCCI move to a FEN and return new FEN */
function applyUcciMove(fen: string, ucci: string): string {
  const { board, turn } = parseFen(fen);

  const fromFile = ucci.charCodeAt(0) - "a".charCodeAt(0);
  const fromRank = parseInt(ucci[1], 10);
  const toFile = ucci.charCodeAt(2) - "a".charCodeAt(0);
  const toRank = parseInt(ucci[3], 10);

  // Board is indexed: row 0 = rank 9, row 9 = rank 0
  const fromRow = 9 - fromRank;
  const toRow = 9 - toRank;

  const piece = board[fromRow]?.[fromFile];
  if (!piece) return fen; // Invalid move, return unchanged

  // Clone board
  const newBoard = board.map((row) => [...row]);
  newBoard[toRow][toFile] = piece;
  newBoard[fromRow][fromFile] = null;

  // Rebuild FEN string
  const rows = newBoard.map((row) => {
    let s = "";
    let empty = 0;
    for (const cell of row) {
      if (cell === null) {
        empty++;
      } else {
        if (empty > 0) {
          s += empty;
          empty = 0;
        }
        s += cell;
      }
    }
    if (empty > 0) s += empty;
    return s;
  });

  const nextTurn = turn === "w" ? "b" : "w";
  return `${rows.join("/")} ${nextTurn} - - 0 1`;
}

function getArchetypeName(id: ArchetypeId): string {
  return ARCHETYPES[id]?.name ?? id;
}

export function ReplayViewer({ replay, error, onBack, playSound, speakCommentary }: ReplayViewerProps) {
  const [currentMove, setCurrentMove] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(DEFAULT_PLAYBACK_SPEED);
  const containerRef = useRef<HTMLDivElement>(null);
  const autoPlayRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevMoveRef = useRef(0);

  // Error state
  if (error || !replay) {
    return <ReplayError onBack={onBack} />;
  }

  const totalMoves = replay.moves.length;

  // Current FEN from move history
  const currentFen = reconstructFen(replay.moves, currentMove);

  // Last move for highlighting
  const lastMove = currentMove > 0 ? replay.moves[currentMove - 1]?.ucci ?? null : null;

  // Play sounds on forward move steps
  useEffect(() => {
    if (!playSound || currentMove <= prevMoveRef.current || currentMove === 0) {
      prevMoveRef.current = currentMove;
      return;
    }
    const move = replay.moves[currentMove - 1];
    if (move) {
      if (move.isCheck) playSound("check");
      else if (move.isCapture) playSound("capture");
      else playSound("move");
    }
    prevMoveRef.current = currentMove;
  }, [currentMove, playSound, replay.moves]);

  // Voice narration on move change (Phase 17)
  useEffect(() => {
    if (!speakCommentary || currentMove === 0) return;
    const move = replay.moves[currentMove - 1];
    if (move?.commentary) {
      speakCommentary(move.commentary);
    }
  }, [currentMove, speakCommentary, replay.moves]);

  // Navigation handlers
  const stepForward = useCallback(() => {
    setCurrentMove((m) => Math.min(m + 1, totalMoves));
  }, [totalMoves]);

  const stepBack = useCallback(() => {
    setCurrentMove((m) => Math.max(m - 1, 0));
  }, []);

  const jumpToStart = useCallback(() => {
    setCurrentMove(0);
    setIsPlaying(false);
  }, []);

  const jumpToEnd = useCallback(() => {
    setCurrentMove(totalMoves);
    setIsPlaying(false);
  }, [totalMoves]);

  const jumpTo = useCallback(
    (idx: number) => {
      setCurrentMove(Math.max(0, Math.min(idx, totalMoves)));
    },
    [totalMoves],
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((p) => !p);
  }, []);

  // Auto-play interval
  useEffect(() => {
    if (isPlaying) {
      autoPlayRef.current = setInterval(() => {
        setCurrentMove((m) => {
          if (m >= totalMoves) {
            setIsPlaying(false);
            return m;
          }
          return m + 1;
        });
      }, playbackSpeed);
    }
    return () => {
      if (autoPlayRef.current) {
        clearInterval(autoPlayRef.current);
        autoPlayRef.current = null;
      }
    };
  }, [isPlaying, playbackSpeed, totalMoves]);

  // Stop auto-play at end
  useEffect(() => {
    if (currentMove >= totalMoves && isPlaying) {
      setIsPlaying(false);
    }
  }, [currentMove, totalMoves, isPlaying]);

  // Keyboard shortcuts + focus trap
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          stepBack();
          break;
        case "ArrowRight":
          e.preventDefault();
          stepForward();
          break;
        case "Home":
          e.preventDefault();
          jumpToStart();
          break;
        case "End":
          e.preventDefault();
          jumpToEnd();
          break;
        case " ":
          e.preventDefault();
          togglePlay();
          break;
        case "Tab": {
          // Focus trap: keep Tab within the replay viewer
          const focusable = el.querySelectorAll<HTMLElement>(
            'button, [tabindex="0"], input, select',
          );
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
          break;
        }
      }
    };

    el.addEventListener("keydown", handleKeyDown);
    // Focus the container on mount for keyboard shortcuts
    el.focus();

    return () => el.removeEventListener("keydown", handleKeyDown);
  }, [stepBack, stepForward, jumpToStart, jumpToEnd, togglePlay]);

  // Player names
  const redName = getArchetypeName(replay.players.red.archetype);
  const blackName = getArchetypeName(replay.players.black.archetype);

  // Result text
  const resultText =
    replay.result.winner === "draw"
      ? `Draw by ${replay.result.reason}`
      : `${replay.result.winner === "red" ? redName : blackName} wins by ${replay.result.reason}`;

  // === Opening detection for replay (SC#41) ===
  // Detect opening from the full move history, then compute badge visibility based on currentMove
  const replayOpening = (() => {
    const allUcci = replay.moves.map(m => m.ucci);
    const detected = detectOpening(allUcci);
    if (!detected) return null;
    return toRecognizedOpening(detected, detected.matchDepth);
  })();

  // Show badge only when replay reaches the detection point
  const replayOpeningForBadge: RecognizedOpening | null =
    replayOpening && currentMove >= replayOpening.detectedAtMove
      ? replayOpening
      : null;
  void replayOpeningForBadge; // TODO: wire into JSX (Dev B WIP)

  // Book departure move for MoveListPanel boundary marker
  const replayBookDeparture = (() => {
    const allUcci = replay.moves.map(m => m.ucci);
    for (let i = 1; i <= allUcci.length; i++) {
      if (!isInBook(allUcci.slice(0, i))) return i;
    }
    return null;
  })();
  void replayBookDeparture; // TODO: wire into MoveListPanel (Dev B WIP)

  return (
    <div
      ref={containerRef}
      className="flex flex-col w-full max-w-6xl mx-auto p-4"
      tabIndex={0}
      data-testid="replay-viewer"
      role="region"
      aria-label="Game replay viewer"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4" data-testid="replay-header">
        <button
          className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          onClick={onBack}
          data-testid="replay-back"
        >
          ← Back to Game
        </button>
        <div className="text-xs text-[var(--text-tertiary)] text-center flex-1">
          {redName} vs {blackName}
          {replay.mode === "play" && replay.humanSide && (
            <span> · You played as {replay.humanSide === "red" ? "Red" : "Black"}</span>
          )}
        </div>
        <div className="text-xs text-[var(--text-tertiary)]" data-testid="replay-result">
          {resultText}
        </div>
      </div>

      {/* Main content: responsive side-by-side / stacked */}
      <div className="flex flex-col md:flex-row gap-4">
        {/* Left column: Board + controls + material */}
        <div className="md:w-[45%] flex flex-col gap-2">
          <XiangqiBoard
            fen={currentFen}
            lastMove={lastMove}
            width={400}
            isInteractive={false}
          />

          {/* Opening badge — appears at detection move, hides at move 12 (SC#41) */}
          <OpeningBadge
            opening={replayOpeningForBadge}
            moveCount={currentMove}
            archetypeId={replay.players.red.archetype}
          />

          <PlaybackControls
            currentMove={currentMove}
            totalMoves={totalMoves}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            onStepBack={stepBack}
            onStepForward={stepForward}
            onJumpToStart={jumpToStart}
            onJumpToEnd={jumpToEnd}
            onTogglePlay={togglePlay}
            onJumpTo={jumpTo}
            onSpeedChange={setPlaybackSpeed}
          />

          <MaterialDisplay fen={currentFen} />
        </div>

        {/* Right column: Move list + advantage chart */}
        <div className="flex-1 flex flex-col gap-4 md:min-h-[400px]">
          <MoveListPanel
            moves={replay.moves}
            currentMove={currentMove}
            onJumpTo={jumpTo}
            bookDepartureMove={replayBookDeparture}
            openingName={replayOpening ? `${replayOpening.entry.name} (${replayOpening.entry.chineseName})` : null}
          />

          <AdvantageChart
            moves={replay.moves}
            currentMove={currentMove}
            onJumpTo={jumpTo}
          />
        </div>
      </div>
    </div>
  );
}
