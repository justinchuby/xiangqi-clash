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

export interface UseVoiceEngineReturn {
  /** Speak text with archetype voice + mood modifiers + cadence. Cancels current speech. */
  speak: (text: string, archetypeId: ArchetypeId, mood?: Mood) => void;
  /** Speak with dramatic silence before the text (checkmate, blunder, etc.) */
  speakDramatic: (text: string, archetypeId: ArchetypeId, event: DramaticEvent, mood?: Mood) => void;
  /** Announce detected opening (English name + classification only) */
  speakOpening: (name: string, classification: OpeningClassification, archetypeId: ArchetypeId) => void;
  /** Whether speech is currently playing */
  isSpeaking: boolean;
  /** Whether voice is enabled (user preference) */
  isVoiceEnabled: boolean;
  /** Whether Web Speech API is available in this browser */
  isAvailable: boolean;
  /** Toggle voice on/off. Persists to localStorage. */
  toggleVoice: () => void;
  /** Cancel any in-progress speech */
  cancel: () => void;
}

// === Constants ===

const STORAGE_KEY = "xiangqi-clash-voice";

// === Availability Detection ===

/** Check if Web Speech API is available in this browser */
export function isSpeechSynthesisAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

// === Hook ===

export function useVoiceEngine(): UseVoiceEngineReturn {
  const isAvailable = isSpeechSynthesisAvailable();

  const [isVoiceEnabled, setIsVoiceEnabled] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "on";
    } catch {
      return false;
    }
  });

  const [isSpeaking, setIsSpeaking] = useState(false);
  const isVoiceEnabledRef = useRef(isVoiceEnabled);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segmentQueueRef = useRef<CadenceSegment[]>([]);
  const currentProfileRef = useRef<VoiceProfile | null>(null);

  isVoiceEnabledRef.current = isVoiceEnabled;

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
    if (isAvailable) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [isAvailable]);

  /** Speak a single text segment with the given voice profile */
  const speakSegment = useCallback(
    (text: string, profile: VoiceProfile, onEnd?: () => void) => {
      if (!isAvailable) return;

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = profile.pitch;
      utterance.rate = profile.rate;
      utterance.volume = profile.volume;
      utterance.lang = "en-US";

      utterance.onend = () => {
        onEnd?.();
      };
      utterance.onerror = () => {
        onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    },
    [isAvailable],
  );

  /** Process the segment queue: speak segments with inter-segment pauses */
  const processQueue = useCallback(() => {
    const queue = segmentQueueRef.current;
    const profile = currentProfileRef.current;
    if (queue.length === 0 || !profile) {
      setIsSpeaking(false);
      return;
    }

    const segment = queue.shift()!;

    const doSpeak = () => {
      speakSegment(segment.text, profile, () => {
        processQueue();
      });
    };

    if (segment.preDelayMs > 0) {
      segmentTimerRef.current = setTimeout(doSpeak, segment.preDelayMs);
    } else {
      doSpeak();
    }
  }, [speakSegment]);

  /** Main speak function — cancel-on-new, cadence injection */
  const speak = useCallback(
    (text: string, archetypeId: ArchetypeId, mood: Mood = "neutral") => {
      if (!isVoiceEnabledRef.current || !isAvailable) return;

      // Cancel any current speech
      cancelAll();

      const profile = getEffectiveProfile(archetypeId, mood);
      currentProfileRef.current = profile;

      // Inject cadence (split into segments with pauses)
      const segments = injectCadence(text, archetypeId);
      if (segments.length === 0) return;

      segmentQueueRef.current = segments;
      setIsSpeaking(true);
      processQueue();
    },
    [isAvailable, cancelAll, processQueue],
  );

  /** Speak with dramatic silence before the announcement */
  const speakDramatic = useCallback(
    (text: string, archetypeId: ArchetypeId, event: DramaticEvent, mood: Mood = "neutral") => {
      if (!isVoiceEnabledRef.current || !isAvailable) return;

      cancelAll();

      const silenceMs = getDramaticSilence(archetypeId, event);
      setIsSpeaking(true);

      silenceTimerRef.current = setTimeout(() => {
        silenceTimerRef.current = null;
        // Now speak the actual text
        const profile = getEffectiveProfile(archetypeId, mood);
        currentProfileRef.current = profile;
        const segments = injectCadence(text, archetypeId);
        if (segments.length === 0) {
          setIsSpeaking(false);
          return;
        }
        segmentQueueRef.current = segments;
        processQueue();
      }, silenceMs);
    },
    [isAvailable, cancelAll, processQueue],
  );

  /** Announce a detected opening (English name + classification) */
  const speakOpening = useCallback(
    (name: string, classification: OpeningClassification, archetypeId: ArchetypeId) => {
      if (!isVoiceEnabledRef.current || !isAvailable) return;

      cancelAll();

      const text = formatOpeningAnnouncement(name, classification);
      const profile = getEffectiveProfile(archetypeId, "focused");
      currentProfileRef.current = profile;

      // Single segment, no cadence splitting for short announcements
      segmentQueueRef.current = [{ text, preDelayMs: 0 }];
      setIsSpeaking(true);
      processQueue();
    },
    [isAvailable, cancelAll, processQueue],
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
    isSpeaking,
    isVoiceEnabled,
    isAvailable,
    toggleVoice,
    cancel: cancelAll,
  };
}
