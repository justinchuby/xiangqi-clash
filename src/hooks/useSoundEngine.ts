/**
 * Web Audio API sound engine for Xiangqi Clash.
 *
 * 9 synthesized sounds via oscillators + gain envelopes (no audio files).
 * AudioContext is lazy-initialized on first user interaction (Chrome autoplay policy).
 * Default: muted. User opts in via toggle. Persisted to localStorage.
 *
 * Volume hierarchy: Milestone > Checkmate > GameStart > Check > Brilliant/Blunder > Great > Capture > Move
 * Watch mode plays at 60% volume.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameMode } from "../types";

// === Public Types ===

export type SoundEvent =
  | "move"
  | "capture"
  | "check"
  | "checkmate"
  | "draw"
  | "brilliant"
  | "blunder"
  | "great"
  | "milestone"
  | "gameStart"
  | "tick"
  | "timeout"
  | "triumph";

export interface UseSoundEngineReturn {
  /** Play a sound event. No-op if muted or AudioContext unavailable. */
  playSound: (event: SoundEvent) => void;
  /** Current mute state */
  isMuted: boolean;
  /** Toggle mute on/off. Initializes AudioContext on first unmute (user gesture). */
  toggleMute: () => void;
}

// === Constants ===

const STORAGE_KEY = "xiangqi-clash-sound";

/** Volume per event — establishes the volume hierarchy */
export const VOLUME: Record<SoundEvent, number> = {
  milestone: 0.8,
  triumph: 0.85,
  checkmate: 0.7,
  gameStart: 0.6,
  check: 0.6,
  draw: 0.55,
  brilliant: 0.5,
  blunder: 0.5,
  great: 0.45,
  capture: 0.4,
  tick: 0.35,
  move: 0.3,
  timeout: 0.7,
};

/** Mode gain multiplier */
export const MODE_GAIN: Record<GameMode, number> = {
  play: 1.0,
  watch: 0.6,
};

// === Hook ===

export function useSoundEngine(gameMode: GameMode = "watch"): UseSoundEngineReturn {
  const [isMuted, setIsMuted] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== "on";
    } catch {
      return true;
    }
  });

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const isMutedRef = useRef(isMuted);
  const gameModeRef = useRef(gameMode);

  isMutedRef.current = isMuted;
  gameModeRef.current = gameMode;

  /** Lazily initialize AudioContext (safe to call multiple times) */
  const initAudio = useCallback(() => {
    if (ctxRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ?? (window as unknown as Record<string, unknown>).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new (AudioCtx as typeof AudioContext)();
      const master = ctx.createGain();
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      masterGainRef.current = master;
    } catch {
      // AudioContext not available — game continues silently
    }
  }, []);

  /** Update master gain when mode or mute state changes */
  useEffect(() => {
    if (masterGainRef.current && ctxRef.current) {
      const gain = isMuted ? 0 : MODE_GAIN[gameMode];
      masterGainRef.current.gain.setValueAtTime(gain, ctxRef.current.currentTime);
    }
  }, [gameMode, isMuted]);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  const toggleMute = useCallback(() => {
    const newMuted = !isMutedRef.current;
    setIsMuted(newMuted);
    isMutedRef.current = newMuted;

    try {
      localStorage.setItem(STORAGE_KEY, newMuted ? "off" : "on");
    } catch {
      /* localStorage not available */
    }

    // Initialize AudioContext on first unmute (user gesture required by Chrome)
    if (!newMuted && !ctxRef.current) {
      initAudio();
    }

    // Update master gain immediately
    if (masterGainRef.current && ctxRef.current) {
      const gain = newMuted ? 0 : MODE_GAIN[gameModeRef.current];
      masterGainRef.current.gain.setValueAtTime(gain, ctxRef.current.currentTime);
    }
  }, [initAudio]);

  const playSound = useCallback((event: SoundEvent) => {
    if (isMutedRef.current) return;

    const ctx = ctxRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master) return;

    // Resume if suspended (Chrome autoplay policy)
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const t = ctx.currentTime;
    const vol = VOLUME[event];

    SYNTH_MAP[event](ctx, master, t, vol);
  }, []);

  return { playSound, isMuted, toggleMute };
}

// === Sound Synthesis Functions ===

/** Dispatch table for sound events */
const SYNTH_MAP: Record<
  SoundEvent,
  (ctx: AudioContext, dest: AudioNode, t: number, vol: number) => void
> = {
  move: synthMove,
  capture: synthCapture,
  check: synthCheck,
  checkmate: synthCheckmate,
  draw: synthDraw,
  brilliant: synthBrilliant,
  blunder: synthBlunder,
  great: synthGreat,
  milestone: synthMilestone,
  gameStart: synthGameStart,
  tick: synthTick,
  timeout: synthTimeout,
  triumph: synthTriumph,
};

/** Helper: create oscillator → gain → destination, auto-stop after duration */
function makeOsc(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
): { osc: OscillatorNode; gain: GainNode } {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  gain.gain.setValueAtTime(volume, startTime);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration);
  return { osc, gain };
}

/** Move: 80ms sine 440Hz, fast decay */
function synthMove(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain } = makeOsc(ctx, dest, "sine", 440, t, 0.08, vol);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
}

/** Capture: 150ms low pulse 220Hz + metallic shimmer */
function synthCapture(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  // Low pulse
  const { gain: g1 } = makeOsc(ctx, dest, "sine", 220, t, 0.05, vol);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  // Metallic shimmer (triangle at high frequency)
  const { gain: g2 } = makeOsc(ctx, dest, "triangle", 1800, t + 0.03, 0.12, vol * 0.3);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
}

/** Check: 200ms dual-tone 440+554Hz (minor third, dissonant = danger) */
function synthCheck(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain: g1 } = makeOsc(ctx, dest, "sine", 440, t, 0.2, vol * 0.7);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  const { gain: g2 } = makeOsc(ctx, dest, "sine", 554, t, 0.2, vol * 0.7);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
}

/** Checkmate: 300ms rising arpeggio 330→440→554→660Hz with reverb tail */
function synthCheckmate(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const notes = [330, 440, 554, 660];
  const noteDur = 0.06;
  for (let i = 0; i < notes.length; i++) {
    const start = t + i * noteDur;
    const { gain } = makeOsc(ctx, dest, "sine", notes[i], start, noteDur + 0.06, vol);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + noteDur + 0.06);
  }
}

/** Draw: two descending tones for neutral resolution */
function synthDraw(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain: g1 } = makeOsc(ctx, dest, "sine", 440, t, 0.15, vol * 0.6);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  const { gain: g2 } = makeOsc(ctx, dest, "sine", 330, t + 0.12, 0.15, vol * 0.6);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
}

/** Brilliant: 200ms high sine 880Hz with chorus detune + shimmer overtone */
function synthBrilliant(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain: g1 } = makeOsc(ctx, dest, "sine", 880, t, 0.2, vol * 0.6);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  // Chorus detune (+5Hz)
  const { gain: g2 } = makeOsc(ctx, dest, "sine", 885, t, 0.2, vol * 0.4);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  // Shimmer overtone
  const { gain: g3 } = makeOsc(ctx, dest, "sine", 1760, t, 0.15, vol * 0.2);
  g3.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
}

/** Blunder: 250ms low pulse 110Hz with gritty sawtooth */
function synthBlunder(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain } = makeOsc(ctx, dest, "sawtooth", 110, t, 0.25, vol * 0.1);
  gain.gain.linearRampToValueAtTime(vol * 0.5, t + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
}

/** Great: soft confirmation tone 660Hz */
function synthGreat(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain } = makeOsc(ctx, dest, "sine", 660, t, 0.15, vol);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
}

/** Milestone: 400ms ascending 4-note bell chime C5→E5→G5→C6 */
function synthMilestone(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
  const noteDur = 0.08;
  for (let i = 0; i < notes.length; i++) {
    const start = t + i * noteDur;
    const { gain } = makeOsc(ctx, dest, "sine", notes[i], start, 0.2, vol);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
  }
}

/** Game start: 300ms low→high frequency sweep 200→800Hz */
function synthGameStart(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(200, t);
  osc.frequency.exponentialRampToValueAtTime(800, t + 0.3);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(t);
  osc.stop(t + 0.35);
}

/** Tick: 30ms rhythmic click at 660Hz — fires each second when clock ≤10s */
function synthTick(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const { gain } = makeOsc(ctx, dest, "sine", 660, t, 0.03, vol);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
}

/** Timeout: 300ms descending sawtooth 440→220Hz — finality without triumph */
function synthTimeout(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(440, t);
  osc.frequency.exponentialRampToValueAtTime(220, t + 0.3);
  gain.gain.setValueAtTime(vol * 0.3, t);
  gain.gain.linearRampToValueAtTime(vol * 0.5, t + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(t);
  osc.stop(t + 0.35);
}

/** Triumph: 600ms ascending 6-note fanfare C5→E5→G5→C6→E6→G6 — champion crowned */
function synthTriumph(ctx: AudioContext, dest: AudioNode, t: number, vol: number) {
  const notes = [523, 659, 784, 1047, 1319, 1568]; // C5→G6 ascending
  const noteDur = 0.09;
  for (let i = 0; i < notes.length; i++) {
    const start = t + i * noteDur;
    const { gain } = makeOsc(ctx, dest, "sine", notes[i], start, 0.25, vol);
    gain.gain.setValueAtTime(vol * (0.6 + i * 0.08), start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
  }
}
