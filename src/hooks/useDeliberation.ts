/**
 * useDeliberation — Word-by-word typing animation for AI deliberation.
 *
 * Receives raw text from the server and displays it word-by-word
 * at a speed that varies by mood:
 *   dominant  = 20 chars/sec (slow, savoring)
 *   confident = 25 chars/sec
 *   focused   = 30 chars/sec (default)
 *   nervous   = 38 chars/sec
 *   desperate = 45 chars/sec (fast, panicking)
 *   overconfident = 22 chars/sec (cocky and deliberate)
 *
 * The game hook (useXiangqiGame) manages the three-phase turn sequence.
 * This hook only handles the typing animation for ThinkingBubble.
 */

import { useState, useRef, useCallback } from "react";
import type { Mood } from "../types";

// === Constants ===

/** Chars/sec for simulated typing by mood */
const MOOD_TYPING_SPEED: Record<Mood, number> = {
  confident: 25,
  focused: 30,
  neutral: 35,
  nervous: 38,
  desperate: 45,
  overconfident: 22,
};

export interface UseDeliberationReturn {
  /** Current displayed text (typed out word-by-word) */
  displayText: string;
  /** Whether text is still being typed */
  isStreaming: boolean;
  /** Feed raw deliberation text from server (replaces buffer) */
  feedText: (text: string) => void;
  /** Immediately show all text (skip remaining typing) */
  flush: () => void;
  /** Reset to empty for the next turn */
  reset: () => void;
}

export function useDeliberation(mood: Mood): UseDeliberationReturn {
  const fullTextRef = useRef("");
  const [displayText, setDisplayText] = useState("");
  const charIndexRef = useRef(0);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  /** Advance the typing animation one word at a time */
  const tickTyping = useCallback(() => {
    const full = fullTextRef.current;
    const idx = charIndexRef.current;

    if (idx >= full.length) {
      typingTimerRef.current = null;
      return;
    }

    // Find next word boundary
    let nextIdx = idx;
    while (nextIdx < full.length && full[nextIdx] !== " ") nextIdx++;
    while (nextIdx < full.length && full[nextIdx] === " ") nextIdx++;

    charIndexRef.current = nextIdx;
    setDisplayText(full.slice(0, nextIdx));

    if (nextIdx < full.length) {
      const charsPerSec = MOOD_TYPING_SPEED[moodRef.current];
      const wordLen = nextIdx - idx;
      const baseMs = (wordLen / charsPerSec) * 1000;
      // ±10ms jitter for natural feel (30-50ms range per word)
      const jitter = (Math.random() - 0.5) * 20;
      const delay = Math.max(30, baseMs + jitter);
      typingTimerRef.current = setTimeout(tickTyping, delay);
    } else {
      typingTimerRef.current = null;
    }
  }, []);

  const feedText = useCallback(
    (text: string) => {
      fullTextRef.current = text;
      // Start typing if not already running
      if (!typingTimerRef.current && charIndexRef.current < text.length) {
        tickTyping();
      }
    },
    [tickTyping],
  );

  const flush = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    setDisplayText(fullTextRef.current);
    charIndexRef.current = fullTextRef.current.length;
  }, []);

  const reset = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    fullTextRef.current = "";
    charIndexRef.current = 0;
    setDisplayText("");
  }, []);

  const isStreaming = charIndexRef.current < fullTextRef.current.length;

  return { displayText, isStreaming, feedText, flush, reset };
}
