/**
 * Chess clock hook — RAF-based countdown with Fischer increment.
 *
 * States: idle → running → paused / frozen → stopped
 * - running: human clock counts down on human's turn
 * - frozen: human clock frozen during AI thinking (D1: Option A)
 * - paused: both clocks paused (stats overlay, game pause)
 * - stopped: game over (timeout or other result)
 *
 * AI side shows elapsed thinking time only (informational, not enforced).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { Side } from "../types";

// === Types ===

export interface TimeControlConfig {
  /** Initial time in seconds (0 = no time control) */
  initialTime: number;
  /** Fischer increment in seconds added after each move */
  increment: number;
}

export type ClockState = "idle" | "running" | "paused" | "frozen" | "stopped";

export interface ClockSnapshot {
  /** Human's remaining time in milliseconds */
  humanTimeMs: number;
  /** AI's elapsed thinking time in milliseconds (current turn only) */
  aiElapsedMs: number;
  /** Current clock state */
  state: ClockState;
  /** Whether time control is enabled */
  isEnabled: boolean;
  /** Last increment applied (for flash animation), cleared after 1600ms */
  lastIncrement: number | null;
}

export interface ChessClockActions {
  /** Start the clock (call when game begins) */
  start: () => void;
  /** Signal a move was made — switches active side, applies increment */
  onMove: (movedSide: Side) => void;
  /** Pause both clocks (stats overlay, game pause) */
  pause: () => void;
  /** Resume from pause */
  resume: () => void;
  /** Stop the clock (game over) */
  stop: () => void;
  /** Reset to initial state */
  reset: (config?: TimeControlConfig) => void;
}

// Presets for convenience
export const TIME_PRESETS = {
  blitz: { initialTime: 180, increment: 2 } as TimeControlConfig,
  rapid: { initialTime: 600, increment: 5 } as TimeControlConfig,
  classical: { initialTime: 1800, increment: 0 } as TimeControlConfig,
  none: { initialTime: 0, increment: 0 } as TimeControlConfig,
} as const;

export type TimePreset = keyof typeof TIME_PRESETS;

/** Threshold for low-time warning (yellow text) */
export const LOW_TIME_WARN_MS = 30_000;
/** Threshold for critical-time warning (red text + pulse) */
export const CRITICAL_TIME_MS = 10_000;

export function useChessClock(
  config: TimeControlConfig,
  humanSide: Side,
  currentTurn: Side,
  onTimeout?: () => void,
): [ClockSnapshot, ChessClockActions] {
  const isEnabled = config.initialTime > 0;

  // State
  const [humanTimeMs, setHumanTimeMs] = useState(config.initialTime * 1000);
  const [aiElapsedMs, setAiElapsedMs] = useState(0);
  const [clockState, setClockState] = useState<ClockState>("idle");
  const [lastIncrement, setLastIncrement] = useState<number | null>(null);

  // Refs for RAF loop (avoid stale closures)
  const humanTimeMsRef = useRef(config.initialTime * 1000);
  const aiElapsedMsRef = useRef(0);
  const clockStateRef = useRef<ClockState>("idle");
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);
  const currentTurnRef = useRef(currentTurn);
  const humanSideRef = useRef(humanSide);
  const onTimeoutRef = useRef(onTimeout);
  const configRef = useRef(config);
  const incrementTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep refs in sync
  currentTurnRef.current = currentTurn;
  humanSideRef.current = humanSide;
  onTimeoutRef.current = onTimeout;
  configRef.current = config;

  // === RAF tick ===
  const tick = useCallback((now: number) => {
    if (clockStateRef.current !== "running") return;

    const elapsed = now - lastTickRef.current;
    lastTickRef.current = now;

    // Clamp to avoid huge jumps (e.g., tab was backgrounded)
    const dt = Math.min(elapsed, 200);

    const isHumanTurn = currentTurnRef.current === humanSideRef.current;

    if (isHumanTurn) {
      // Count down human clock
      const newTime = Math.max(0, humanTimeMsRef.current - dt);
      humanTimeMsRef.current = newTime;
      setHumanTimeMs(newTime);

      // Check timeout
      if (newTime <= 0) {
        clockStateRef.current = "stopped";
        setClockState("stopped");
        onTimeoutRef.current?.();
        return;
      }
    } else {
      // AI turn — count UP elapsed time
      aiElapsedMsRef.current += dt;
      setAiElapsedMs(aiElapsedMsRef.current);
    }

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  // Start/stop RAF loop based on state
  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTickRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // === Actions ===

  const start = useCallback(() => {
    if (!isEnabled) return;
    clockStateRef.current = "running";
    setClockState("running");
    aiElapsedMsRef.current = 0;
    setAiElapsedMs(0);
    startLoop();
  }, [isEnabled, startLoop]);

  const onMove = useCallback((movedSide: Side) => {
    if (!isEnabled || clockStateRef.current === "stopped") return;

    // Apply Fischer increment to human if they just moved
    if (movedSide === humanSideRef.current && configRef.current.increment > 0) {
      const incMs = configRef.current.increment * 1000;
      humanTimeMsRef.current += incMs;
      setHumanTimeMs(humanTimeMsRef.current);
      setLastIncrement(configRef.current.increment);

      // Clear increment flash after 1600ms
      if (incrementTimerRef.current) clearTimeout(incrementTimerRef.current);
      incrementTimerRef.current = setTimeout(() => {
        setLastIncrement(null);
        incrementTimerRef.current = null;
      }, 1600);
    }

    // Reset AI elapsed for new AI turn
    aiElapsedMsRef.current = 0;
    setAiElapsedMs(0);
  }, [isEnabled]);

  const pause = useCallback(() => {
    if (clockStateRef.current !== "running") return;
    clockStateRef.current = "paused";
    setClockState("paused");
    stopLoop();
  }, [stopLoop]);

  const resume = useCallback(() => {
    if (clockStateRef.current !== "paused") return;
    clockStateRef.current = "running";
    setClockState("running");
    startLoop();
  }, [startLoop]);

  const stop = useCallback(() => {
    clockStateRef.current = "stopped";
    setClockState("stopped");
    stopLoop();
  }, [stopLoop]);

  const reset = useCallback((newConfig?: TimeControlConfig) => {
    stopLoop();
    const cfg = newConfig ?? configRef.current;
    const initMs = cfg.initialTime * 1000;
    humanTimeMsRef.current = initMs;
    aiElapsedMsRef.current = 0;
    clockStateRef.current = "idle";
    setHumanTimeMs(initMs);
    setAiElapsedMs(0);
    setClockState("idle");
    setLastIncrement(null);
    if (incrementTimerRef.current) {
      clearTimeout(incrementTimerRef.current);
      incrementTimerRef.current = null;
    }
  }, [stopLoop]);

  // Freeze/unfreeze based on whose turn it is (D1: Option A)
  // Human clock frozen during AI turn → state becomes "frozen"
  // When it's human's turn → state becomes "running"
  useEffect(() => {
    if (!isEnabled || clockStateRef.current === "idle" || clockStateRef.current === "stopped") return;
    if (clockStateRef.current === "paused") return; // don't override manual pause

    const isHumanTurn = currentTurn === humanSide;
    if (!isHumanTurn) {
      // AI's turn — keep running RAF for AI elapsed tracking
      // but humanTimeMsRef won't decrease (checked in tick)
    }
    // The tick function already checks isHumanTurn to decide what to count
  }, [currentTurn, humanSide, isEnabled]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopLoop();
      if (incrementTimerRef.current) {
        clearTimeout(incrementTimerRef.current);
      }
    };
  }, [stopLoop]);

  const snapshot: ClockSnapshot = {
    humanTimeMs,
    aiElapsedMs,
    state: clockState,
    isEnabled,
    lastIncrement,
  };

  return [snapshot, { start, onMove, pause, resume, stop, reset }];
}
