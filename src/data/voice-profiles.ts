/**
 * Voice profiles for Xiangqi Clash — personality through speech.
 *
 * Each archetype has distinct pitch/rate/volume values that create
 * an audible personality. Mood modifiers adjust these in real-time.
 * Cadence injection adds SSML-like pauses and emphasis per archetype.
 *
 * Phase 17.
 */

import type { ArchetypeId } from "../../shared/archetype-constants";
import type { Mood } from "../types";
import type { OpeningClassification } from "./opening-types";

// === Voice Profile Types ===

export interface VoiceProfile {
  /** SpeechSynthesisUtterance.pitch (0.0–2.0, default 1.0) */
  pitch: number;
  /** SpeechSynthesisUtterance.rate (0.1–10.0, default 1.0) */
  rate: number;
  /** SpeechSynthesisUtterance.volume (0.0–1.0, default 1.0) */
  volume: number;
}

export interface MoodModifier {
  /** Delta applied to pitch (tight range: ±0.05) */
  pitchDelta: number;
  /** Delta applied to rate (tight range: ±0.1) */
  rateDelta: number;
  /** Delta applied to volume (tight range: ±0.05) */
  volumeDelta: number;
}

/** How mood transitions feel — per-archetype personality in voice shifts */
export type TransitionStyle =
  | "gradual"    // Philosopher: smooth pitch/rate shift over 2-3 utterances
  | "abrupt"     // Tactician: immediate snap to new voice params
  | "stepwise"   // Scholar: precise incremental steps
  | "chaotic"    // Trickster: overshoots then corrects
  | "reluctant"; // General: resists change, slow shift

export interface CadencePattern {
  /** Pause tokens inserted before key phrases (ms) */
  prePauseMs: number;
  /** Pause tokens inserted after key phrases (ms) */
  postPauseMs: number;
  /** Whether to add emphasis markers (caps, slower rate) on key words */
  emphasisOnCaptures: boolean;
  /** Rate multiplier for dramatic moments (checks, checkmate) */
  dramaticRateMultiplier: number;
  /** Extra pause before critical announcements (checkmate, blunder) */
  dramaticSilenceMs: number;
}

export interface ArchetypeVoiceConfig {
  profile: VoiceProfile;
  transitionStyle: TransitionStyle;
  cadence: CadencePattern;
}

// === Per-Archetype Voice Profiles ===

export const VOICE_PROFILES: Record<ArchetypeId, ArchetypeVoiceConfig> = {
  philosopher: {
    profile: { pitch: 0.9, rate: 0.85, volume: 0.9 },
    transitionStyle: "gradual",
    cadence: {
      prePauseMs: 300,
      postPauseMs: 200,
      emphasisOnCaptures: false,
      dramaticRateMultiplier: 0.75,
      dramaticSilenceMs: 1200,
    },
  },
  tactician: {
    profile: { pitch: 1.1, rate: 1.15, volume: 1.0 },
    transitionStyle: "abrupt",
    cadence: {
      prePauseMs: 100,
      postPauseMs: 100,
      emphasisOnCaptures: true,
      dramaticRateMultiplier: 0.85,
      dramaticSilenceMs: 600,
    },
  },
  scholar: {
    profile: { pitch: 1.0, rate: 0.9, volume: 0.85 },
    transitionStyle: "stepwise",
    cadence: {
      prePauseMs: 200,
      postPauseMs: 250,
      emphasisOnCaptures: false,
      dramaticRateMultiplier: 0.8,
      dramaticSilenceMs: 900,
    },
  },
  trickster: {
    profile: { pitch: 1.2, rate: 1.1, volume: 0.95 },
    transitionStyle: "chaotic",
    cadence: {
      prePauseMs: 50,
      postPauseMs: 150,
      emphasisOnCaptures: true,
      dramaticRateMultiplier: 0.9,
      dramaticSilenceMs: 400,
    },
  },
  general: {
    profile: { pitch: 0.85, rate: 1.0, volume: 1.0 },
    transitionStyle: "reluctant",
    cadence: {
      prePauseMs: 250,
      postPauseMs: 200,
      emphasisOnCaptures: true,
      dramaticRateMultiplier: 0.7,
      dramaticSilenceMs: 1000,
    },
  },
};

// === Mood Modifiers ===

/** Mood → voice parameter deltas (tight range per Designer spec) */
export const MOOD_MODIFIERS: Record<Mood, MoodModifier> = {
  confident:     { pitchDelta:  0.03, rateDelta:  0.05, volumeDelta:  0.03 },
  focused:       { pitchDelta:  0.0,  rateDelta:  0.0,  volumeDelta:  0.0  },
  neutral:       { pitchDelta:  0.0,  rateDelta:  0.0,  volumeDelta:  0.0  },
  nervous:       { pitchDelta: -0.03, rateDelta: -0.05, volumeDelta: -0.03 },
  desperate:     { pitchDelta: -0.05, rateDelta: -0.08, volumeDelta: -0.05 },
  overconfident: { pitchDelta:  0.05, rateDelta:  0.08, volumeDelta:  0.02 },
};

// === Transition Timing (ms per step for stepwise, total for gradual) ===

export const TRANSITION_DURATION_MS: Record<TransitionStyle, number> = {
  gradual: 800,
  abrupt: 0,
  stepwise: 400,
  chaotic: 200,
  reluctant: 1200,
};

// === Cadence Text Processing ===

/** Dramatic event types that trigger silence before announcement */
export type DramaticEvent =
  | "checkmate"
  | "blunder"
  | "brilliant"
  | "check"
  | "capture"
  | "opening";

/** Default dramatic silence durations per event (before the announcement) */
export const DRAMATIC_SILENCE_MS: Record<DramaticEvent, number> = {
  checkmate: 1500,
  blunder: 800,
  brilliant: 600,
  check: 300,
  capture: 200,
  opening: 400,
};

/**
 * Apply mood modifiers to a base voice profile.
 * Clamps values to valid SpeechSynthesis ranges.
 */
export function applyMoodToProfile(
  base: VoiceProfile,
  mood: Mood,
): VoiceProfile {
  const mod = MOOD_MODIFIERS[mood];
  return {
    pitch: clamp(base.pitch + mod.pitchDelta, 0.1, 2.0),
    rate: clamp(base.rate + mod.rateDelta, 0.1, 10.0),
    volume: clamp(base.volume + mod.volumeDelta, 0.0, 1.0),
  };
}

/**
 * Get the effective voice profile for an archetype + mood combination.
 */
export function getEffectiveProfile(
  archetypeId: ArchetypeId,
  mood: Mood,
): VoiceProfile {
  const config = VOICE_PROFILES[archetypeId];
  return applyMoodToProfile(config.profile, mood);
}

/**
 * Get dramatic silence duration for an event, scaled by archetype cadence.
 */
export function getDramaticSilence(
  archetypeId: ArchetypeId,
  event: DramaticEvent,
): number {
  const config = VOICE_PROFILES[archetypeId];
  const baseMs = DRAMATIC_SILENCE_MS[event];
  // Scale by archetype's dramatic silence ratio (relative to default 1000ms)
  const scale = config.cadence.dramaticSilenceMs / 1000;
  return Math.round(baseMs * scale);
}

/**
 * Inject cadence into text — adds natural pauses via sentence splitting.
 *
 * Returns an array of text segments with pause durations between them.
 * The voice engine speaks each segment with the specified inter-segment pause.
 */
export function injectCadence(
  text: string,
  archetypeId: ArchetypeId,
): CadenceSegment[] {
  const config = VOICE_PROFILES[archetypeId];
  const { prePauseMs, postPauseMs, emphasisOnCaptures } = config.cadence;

  // Split on sentence boundaries (. ! ? — ;)
  const sentences = text
    .split(/(?<=[.!?;—])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length === 0) return [];
  if (sentences.length === 1) {
    return [{ text: sentences[0], preDelayMs: 0 }];
  }

  return sentences.map((sentence, i) => {
    let preDelayMs = i === 0 ? 0 : prePauseMs + postPauseMs;

    // Add extra pause before dramatic keywords
    if (emphasisOnCaptures && hasDramaticKeyword(sentence)) {
      preDelayMs += 200;
    }

    return { text: sentence, preDelayMs };
  });
}

export interface CadenceSegment {
  /** Text to speak */
  text: string;
  /** Pause before this segment (ms). 0 for first segment. */
  preDelayMs: number;
}

/**
 * Format opening announcement for voice.
 * English only — no Chinese TTS (engines butcher tonal languages).
 */
export function formatOpeningAnnouncement(
  name: string,
  classification: OpeningClassification,
): string {
  return `${name}. ${capitalize(classification)}.`;
}

// === Helpers ===

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const DRAMATIC_KEYWORDS = [
  "checkmate", "check!", "blunder", "brilliant",
  "captures", "captured", "sacrifice", "devastating",
  "fatal", "decisive", "winning", "losing",
];

function hasDramaticKeyword(text: string): boolean {
  const lower = text.toLowerCase();
  return DRAMATIC_KEYWORDS.some((kw) => lower.includes(kw));
}
