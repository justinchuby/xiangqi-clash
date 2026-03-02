/**
 * useDeliberation — Real-time deliberation text display.
 *
 * Shows deliberation text as it arrives from the server via WebSocket.
 * No simulated typing — text appears instantly as tokens stream from
 * the ACP session/update agent_message_chunk notifications.
 *
 * Previously used word-by-word animation, removed per user directive:
 * "NO simulated streaming — pipe real tokens or show instantly."
 */

import { useState, useRef, useCallback } from "react";
import type { Mood } from "../types";

export interface UseDeliberationReturn {
  /** Current displayed text (shown as-is from server) */
  displayText: string;
  /** Whether new text is arriving (thinking still active) */
  isStreaming: boolean;
  /** Feed text from server — displayed immediately */
  feedText: (text: string) => void;
  /** Immediately show all text (no-op since we already show instantly) */
  flush: () => void;
  /** Reset to empty for the next turn */
  reset: () => void;
}

export function useDeliberation(_mood: Mood): UseDeliberationReturn {
  const [displayText, setDisplayText] = useState("");
  const isActiveRef = useRef(false);

  const feedText = useCallback((text: string) => {
    isActiveRef.current = true;
    // Show text immediately — no simulation
    setDisplayText(text);
  }, []);

  const flush = useCallback(() => {
    // No-op: text is already shown instantly
  }, []);

  const reset = useCallback(() => {
    isActiveRef.current = false;
    setDisplayText("");
  }, []);

  return {
    displayText,
    isStreaming: isActiveRef.current && displayText.length > 0,
    feedText,
    flush,
    reset,
  };
}
