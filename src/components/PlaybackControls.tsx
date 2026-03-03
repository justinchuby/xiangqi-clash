/**
 * Playback transport controls for ReplayViewer.
 *
 * ◀◀ ◀ ▶ ▶▶ ▶| buttons + range slider + move counter.
 * Designer spec: 32px round buttons, red accent slider, disabled at bounds.
 */

import { useCallback } from "react";
import { PLAYBACK_SPEEDS } from "../data/replay-types";

interface PlaybackControlsProps {
  currentMove: number;
  totalMoves: number;
  isPlaying: boolean;
  playbackSpeed: number;
  onStepBack: () => void;
  onStepForward: () => void;
  onJumpToStart: () => void;
  onJumpToEnd: () => void;
  onTogglePlay: () => void;
  onJumpTo: (moveIndex: number) => void;
  onSpeedChange: (speed: number) => void;
}

const BTN =
  "w-8 h-8 rounded-full flex items-center justify-center text-sm transition-colors";
const BTN_ACTIVE =
  "bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] cursor-pointer";
const BTN_DISABLED = "opacity-30 pointer-events-none bg-[var(--bg-secondary)] text-[var(--text-secondary)]";

export function PlaybackControls({
  currentMove,
  totalMoves,
  isPlaying,
  playbackSpeed,
  onStepBack,
  onStepForward,
  onJumpToStart,
  onJumpToEnd,
  onTogglePlay,
  onJumpTo,
  onSpeedChange,
}: PlaybackControlsProps) {
  const atStart = currentMove <= 0;
  const atEnd = currentMove >= totalMoves;

  const handleSliderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onJumpTo(Number(e.target.value));
    },
    [onJumpTo],
  );

  return (
    <div className="flex flex-col items-center gap-1 w-full" data-testid="playback-controls">
      {/* Transport buttons */}
      <div className="flex items-center gap-2">
        <button
          className={`${BTN} ${atStart ? BTN_DISABLED : BTN_ACTIVE}`}
          onClick={onJumpToStart}
          disabled={atStart}
          aria-label="Jump to start"
          data-testid="btn-jump-start"
        >
          ◀◀
        </button>
        <button
          className={`${BTN} ${atStart ? BTN_DISABLED : BTN_ACTIVE}`}
          onClick={onStepBack}
          disabled={atStart}
          aria-label="Step back"
          data-testid="btn-step-back"
        >
          ◀
        </button>
        <button
          className={`${BTN} ${atEnd ? BTN_DISABLED : BTN_ACTIVE}`}
          onClick={onStepForward}
          disabled={atEnd}
          aria-label="Step forward"
          data-testid="btn-step-forward"
        >
          ▶
        </button>
        <button
          className={`${BTN} ${atEnd ? BTN_DISABLED : BTN_ACTIVE}`}
          onClick={onJumpToEnd}
          disabled={atEnd}
          aria-label="Jump to end"
          data-testid="btn-jump-end"
        >
          ▶▶
        </button>
        <button
          className={`${BTN} ${
            isPlaying
              ? "bg-[var(--player-red-primary)] text-white cursor-pointer"
              : BTN_ACTIVE
          }`}
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pause auto-play" : "Start auto-play"}
          data-testid="btn-auto-play"
        >
          {isPlaying ? "⏸" : "▶|"}
        </button>

        {/* Speed selector */}
        <select
          className="text-[10px] bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded px-1 py-0.5 cursor-pointer"
          value={playbackSpeed}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
          aria-label="Playback speed"
          data-testid="speed-selector"
        >
          {PLAYBACK_SPEEDS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Slider */}
      <input
        type="range"
        min={0}
        max={totalMoves}
        value={currentMove}
        onChange={handleSliderChange}
        className="w-full h-1 accent-[var(--player-red-primary)]"
        aria-label="Move position"
        data-testid="move-slider"
      />

      {/* Move counter */}
      <span
        className="text-xs text-[var(--text-tertiary)] text-center tabular-nums"
        data-testid="move-counter"
      >
        Move {currentMove} / {totalMoves}
      </span>
    </div>
  );
}
