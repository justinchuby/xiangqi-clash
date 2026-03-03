/**
 * Web Speech API voice engine for Xiangqi Clash.
 *
 * Provides text-to-speech narration with per-archetype voice profiles,
 * mood-responsive parameter adjustments, cadence injection, and
 * dramatic silence before critical announcements.
 *
 * Key behaviors:
 * - Cancel-on-new: new speech cancels current utterance (no queue backlog)
 * - Per-archetype pitch/rate/volume from voice-profiles.ts
 * - Mood modifiers adjust voice in real-time (tight ±0.1 rate, ±0.05 pitch)
 * - Cadence injection splits text into segments with natural pauses
 * - Dramatic silence delays before checkmate/blunder announcements
 * - Default: OFF. Independent of Sound toggle. Persisted to localStorage.
 *
 * Phase 17.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ArchetypeId } from "../../shared/archetype-constants";
import type { Mood } from "../types";
import type { OpeningClassification } from "../data/opening-types";
import {
  getEffectiveProfile,
  getDramaticSilence,
  injectCadence,
  formatOpeningAnnouncement,
  type DramaticEvent,
  type VoiceProfile,
  type CadenceSegment,
} from "../data/voice-profiles";

// === Public Types ===

/** Three-state availability: loading → available | unavailable (Designer §3) */
export type VoiceAvailability = "loading" | "available" | "unavailable";

export interface SpeakOptions {
  /** Mood affects pitch/rate/volume via mood modifiers */
  mood?: Mood;
  /** Dramatic event — adds archetype-scaled silence before speech */
  dramaticEvent?: DramaticEvent;
  /** Same-archetype differentiation: offset pitch for red vs black (SC#40) */
  sideOffset?: "red" | "black" | null;
}

export interface UseVoiceEngineReturn {
  /** Speak text with archetype voice + mood modifiers + cadence. Cancels current speech. */
  speak: (text: string, archetypeId: ArchetypeId, options?: SpeakOptions) => void;
  /** Speak with dramatic silence before the text (checkmate, blunder, etc.) */
  speakDramatic: (text: string, archetypeId: ArchetypeId, event: DramaticEvent, mood?: Mood) => void;
  /** Announce detected opening (English name + classification only) */
  speakOpening: (name: string, classification: OpeningClassification, archetypeId: ArchetypeId) => void;
  /** Play brief archetype voice preview for picker hover */
  speakPreview: (archetypeId: ArchetypeId) => void;
  /** Whether speech is currently playing */
  isSpeaking: boolean;
  /** Whether voice is enabled (user preference) */
  isVoiceEnabled: boolean;
  /** API availability: loading → available | unavailable */
  availability: VoiceAvailability;
  /** Toggle voice on/off. Persists to localStorage. */
  toggleVoice: () => void;
  /** Cancel any in-progress speech */
  cancel: () => void;
}

// === Constants ===

const STORAGE_KEY = "xiangqi-clash-voice";
const VOICES_TIMEOUT_MS = 3000;

/** Same-archetype differentiation: pitch offset per side (SC#40) */
export const SIDE_PITCH_OFFSET: Record<"red" | "black", number> = {
  red: 0.04,
  black: -0.04,
};

/** Preview phrases per archetype — short, in-character samples */
export const PREVIEW_PHRASES: Record<ArchetypeId, string> = {
  philosopher: "All things in balance.",
  tactician: "I see every path to victory.",
  scholar: "The classics never fail.",
  trickster: "Expect the unexpected.",
  general: "Hold the line. Advance.",
};

// === Hook ===

export function useVoiceEngine(): UseVoiceEngineReturn {
  const [availability, setAvailability] = useState<VoiceAvailability>("loading");

  const [isVoiceEnabled, setIsVoiceEnabled] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "on";
    } catch {
      return false;
    }
  });

  const [isSpeaking, setIsSpeaking] = useState(false);
  const isVoiceEnabledRef = useRef(isVoiceEnabled);
  const availabilityRef = useRef(availability);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segmentQueueRef = useRef<CadenceSegment[]>([]);
  const currentProfileRef = useRef<VoiceProfile | null>(null);

  isVoiceEnabledRef.current = isVoiceEnabled;
  availabilityRef.current = availability;

  // === Detect availability: loading → available | unavailable (Designer §3) ===
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      setAvailability("unavailable");
      return;
    }

    const synth = window.speechSynthesis;

    // Firefox/Safari have voices immediately; Chrome fires voiceschanged
    const voices = synth.getVoices();
    if (voices.length > 0) {
      setAvailability("available");
      return;
    }

    const onVoicesChanged = () => {
      const v = synth.getVoices();
      setAvailability(v.length > 0 ? "available" : "unavailable");
    };
    synth.addEventListener("voiceschanged", onVoicesChanged);

    // Timeout fallback: if voices never load, mark unavailable
    const timeout = setTimeout(() => {
      if (synth.getVoices().length === 0) {
        setAvailability("unavailable");
      }
    }, VOICES_TIMEOUT_MS);

    return () => {
      synth.removeEventListener("voiceschanged", onVoicesChanged);
      clearTimeout(timeout);
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Cancel all speech + pending timers */
  const cancelAll = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (segmentTimerRef.current) {
      clearTimeout(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
    segmentQueueRef.current = [];
    if (availabilityRef.current === "available") {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  /** Speak a single text segment with the given voice profile + optional side offset (SC#40) */
  const speakSegment = useCallback(
    (text: string, profile: VoiceProfile, sideOffset: "red" | "black" | null = null, onEnd?: () => void) => {
      if (availabilityRef.current !== "available") return;

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = profile.pitch + (sideOffset ? SIDE_PITCH_OFFSET[sideOffset] : 0);
      utterance.rate = profile.rate;
      utterance.volume = profile.volume;
      utterance.lang = "en-US";

      // Pick first available en voice
      const voices = window.speechSynthesis.getVoices();
      const enVoice = voices.find((v) => v.lang.startsWith("en"));
      if (enVoice) utterance.voice = enVoice;

      utterance.onend = () => {
        onEnd?.();
      };
      utterance.onerror = () => {
        onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    },
    [],
  );

  /** Process the segment queue: speak segments with inter-segment pauses */
  const processQueue = useCallback((sideOffset: "red" | "black" | null = null) => {
    const queue = segmentQueueRef.current;
    const profile = currentProfileRef.current;
    if (queue.length === 0 || !profile) {
      setIsSpeaking(false);
      return;
    }

    const segment = queue.shift()!;

    const doSpeak = () => {
      speakSegment(segment.text, profile, sideOffset, () => {
        processQueue(sideOffset);
      });
    };

    if (segment.preDelayMs > 0) {
      segmentTimerRef.current = setTimeout(doSpeak, segment.preDelayMs);
    } else {
      doSpeak();
    }
  }, [speakSegment]);

  /** Main speak function — cancel-on-new, cadence injection, side offset (SC#40) */
  const speak = useCallback(
    (text: string, archetypeId: ArchetypeId, options?: SpeakOptions) => {
      if (!isVoiceEnabledRef.current || availabilityRef.current !== "available") return;

      const mood = options?.mood ?? "neutral";
      const sideOffset = options?.sideOffset ?? null;
      const dramaticEvent = options?.dramaticEvent;

      // Cancel any current speech
      cancelAll();

      const profile = getEffectiveProfile(archetypeId, mood);
      currentProfileRef.current = profile;

      // Inject cadence (split into segments with pauses)
      const segments = injectCadence(text, archetypeId);
      if (segments.length === 0) return;

      segmentQueueRef.current = segments;
      setIsSpeaking(true);

      if (dramaticEvent) {
        const silenceMs = getDramaticSilence(archetypeId, dramaticEvent);
        silenceTimerRef.current = setTimeout(() => {
          silenceTimerRef.current = null;
          processQueue(sideOffset);
        }, silenceMs);
      } else {
        // Chrome drops speak() calls in the same tick as cancel() ~50% of the time.
        // 10ms delay ensures the cancel completes before new speech starts.
        silenceTimerRef.current = setTimeout(() => {
          silenceTimerRef.current = null;
          processQueue(sideOffset);
        }, 10);
      }
    },
    [cancelAll, processQueue],
  );

  /** Speak with dramatic silence before the announcement (convenience wrapper) */
  const speakDramatic = useCallback(
    (text: string, archetypeId: ArchetypeId, event: DramaticEvent, mood: Mood = "neutral") => {
      speak(text, archetypeId, { mood, dramaticEvent: event });
    },
    [speak],
  );

  /** Announce a detected opening (English name + classification) */
  const speakOpening = useCallback(
    (name: string, classification: OpeningClassification, archetypeId: ArchetypeId) => {
      if (!isVoiceEnabledRef.current || availabilityRef.current !== "available") return;

      cancelAll();

      const text = formatOpeningAnnouncement(name, classification);
      const profile = getEffectiveProfile(archetypeId, "focused");
      currentProfileRef.current = profile;

      // Single segment, no cadence splitting for short announcements
      segmentQueueRef.current = [{ text, preDelayMs: 0 }];
      setIsSpeaking(true);
      // Chrome cancel-then-speak same-tick workaround
      silenceTimerRef.current = setTimeout(() => {
        silenceTimerRef.current = null;
        processQueue();
      }, 10);
    },
    [cancelAll, processQueue],
  );

  /** Play brief archetype voice preview (for picker hover). Works even if voice is OFF. */
  const speakPreview = useCallback(
    (archetypeId: ArchetypeId) => {
      if (availabilityRef.current !== "available") return;

      cancelAll();

      const text = PREVIEW_PHRASES[archetypeId];
      const profile = getEffectiveProfile(archetypeId, "neutral");
      currentProfileRef.current = profile;

      segmentQueueRef.current = [{ text, preDelayMs: 0 }];
      setIsSpeaking(true);
      // Chrome cancel-then-speak same-tick workaround
      silenceTimerRef.current = setTimeout(() => {
        silenceTimerRef.current = null;
        processQueue();
      }, 10);
    },
    [cancelAll, processQueue],
  );

  /** Toggle voice on/off */
  const toggleVoice = useCallback(() => {
    const newEnabled = !isVoiceEnabledRef.current;
    setIsVoiceEnabled(newEnabled);
    isVoiceEnabledRef.current = newEnabled;

    try {
      localStorage.setItem(STORAGE_KEY, newEnabled ? "on" : "off");
    } catch {
      /* localStorage not available */
    }

    // Cancel speech if disabling
    if (!newEnabled) {
      cancelAll();
    }
  }, [cancelAll]);

  return {
    speak,
    speakDramatic,
    speakOpening,
    speakPreview,
    isSpeaking,
    isVoiceEnabled,
    availability,
    toggleVoice,
    cancel: cancelAll,
  };
}
