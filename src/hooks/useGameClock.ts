/**
 * Adaptive game clock hook — ported from Chess Clash.
 *
 * Controls pacing between AI moves:
 * - Base delay set by speed control (Slow/Medium/Fast)
 * - Adaptive pacing adds drama on big eval swings
 * - Formula: actualDelay = baseDelay + |evalDelta| * DRAMA_SCALE
 */

import { useCallback, useRef, useState } from "react";
import type { SpeedSetting } from "../types";

const BASE_DELAYS: Record<SpeedSetting, number> = {
  slow: 2000,
  medium: 1000,
  fast: 400,
};

/** Milliseconds added per centipawn of eval delta */
const DRAMA_SCALE = 3;

/** Minimum delay to prevent instant moves */
const MIN_DELAY = 200;

/** Maximum delay to prevent extremely long waits */
const MAX_DELAY = 5000;

export interface GameClockState {
  speed: SpeedSetting;
  isPaused: boolean;
  lastDelay: number;
}

export interface GameClockActions {
  setSpeed: (speed: SpeedSetting) => void;
  pause: () => void;
  /** Returns true if a pending callback was found, false otherwise */
  resume: () => boolean;
  togglePause: () => void;
  /** Schedule the next move with adaptive delay. Returns a cleanup function. */
  scheduleMove: (evalDelta: number, callback: () => void) => () => void;
  /** Get the computed delay for a given eval delta (without scheduling) */
  getDelay: (evalDelta: number) => number;
}

export function useGameClock(): [GameClockState, GameClockActions] {
  const [speed, setSpeed] = useState<SpeedSetting>("medium");
  const [isPaused, setIsPaused] = useState(false);
  const [lastDelay, setLastDelay] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedCallbackRef = useRef<(() => void) | null>(null);
  const isPausedRef = useRef(false);

  const getDelay = useCallback(
    (evalDelta: number): number => {
      const baseDelay = BASE_DELAYS[speed];
      const adaptiveDelay = baseDelay + Math.abs(evalDelta) * DRAMA_SCALE;
      return Math.max(MIN_DELAY, Math.min(MAX_DELAY, adaptiveDelay));
    },
    [speed],
  );

  const scheduleMove = useCallback(
    (evalDelta: number, callback: () => void): (() => void) => {
      // Clear any existing timer
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      // Always track the pending callback so pause() can preserve it
      pausedCallbackRef.current = callback;

      if (isPausedRef.current) {
        return () => {
          pausedCallbackRef.current = null;
        };
      }

      const delay = getDelay(evalDelta);
      setLastDelay(delay);

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        pausedCallbackRef.current = null;
        callback();
      }, delay);

      return () => {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        pausedCallbackRef.current = null;
      };
    },
    [getDelay],
  );

  const pause = useCallback(() => {
    isPausedRef.current = true;
    setIsPaused(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** Returns true if a pending callback was resumed, false otherwise */
  const resume = useCallback((): boolean => {
    isPausedRef.current = false;
    setIsPaused(false);
    if (pausedCallbackRef.current) {
      const cb = pausedCallbackRef.current;
      pausedCallbackRef.current = null;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        cb();
      }, 300);
      return true;
    }
    return false;
  }, []);

  const togglePause = useCallback(() => {
    if (isPausedRef.current) {
      resume();
    } else {
      pause();
    }
  }, [pause, resume]);

  return [
    { speed, isPaused, lastDelay },
    { setSpeed, pause, resume, togglePause, scheduleMove, getDelay },
  ];
}
