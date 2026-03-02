/**
 * MilestoneToast — non-blocking achievement notification.
 *
 * Slides up from bottom-center, holds for 4s, fades out.
 * Queues multiple milestones with 1s gap between each.
 * pointer-events: none — never blocks interaction.
 * aria-live: polite — screen readers announce achievements.
 *
 * Reusable pattern: accepts any { emoji, name, description, tier? } item.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type { MilestoneTier } from "../engine/milestones";

export interface ToastItem {
  emoji: string;
  name: string;
  description: string;
  tier?: MilestoneTier;
}

export interface MilestoneToastProps {
  /** Queue of milestones to display (newest additions trigger display) */
  queue: ToastItem[];
  /** Called when a toast finishes displaying (for queue management) */
  onDismiss: () => void;
}

type ToastPhase = "entering" | "visible" | "exiting" | "gap" | "idle";

const ENTER_MS = 300;
const HOLD_MS = 4000;
const EXIT_MS = 500;
const GAP_MS = 1000;

export function MilestoneToast({ queue, onDismiss }: MilestoneToastProps) {
  const [, forceUpdate] = useState(0);
  const phaseRef = useRef<ToastPhase>("idle");
  const currentItemRef = useRef<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setPhaseAndRender = useCallback((p: ToastPhase) => {
    phaseRef.current = p;
    forceUpdate((n) => n + 1);
  }, []);

  // State machine: pick up next item and run through phases
  useEffect(() => {
    if (phaseRef.current !== "idle" || queue.length === 0) return;

    const next = queue[0];
    currentItemRef.current = next;
    phaseRef.current = "entering";
    forceUpdate((n) => n + 1);

    timerRef.current = setTimeout(() => {
      setPhaseAndRender("visible");
      timerRef.current = setTimeout(() => {
        setPhaseAndRender("exiting");
        timerRef.current = setTimeout(() => {
          currentItemRef.current = null;
          onDismiss();
          // 1s gap before next toast (PM criterion #25)
          setPhaseAndRender("gap");
          timerRef.current = setTimeout(() => {
            setPhaseAndRender("idle");
          }, GAP_MS);
        }, EXIT_MS);
      }, HOLD_MS);
    }, ENTER_MS);
  }); // runs every render — guards prevent duplicate starts

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!currentItemRef.current || phaseRef.current === "idle" || phaseRef.current === "gap") return null;

  const isLegendary = currentItemRef.current.tier === "legendary";
  const phase = phaseRef.current;

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
      style={{ pointerEvents: "none" }}
      aria-live="polite"
      role="status"
      data-testid="milestone-toast"
    >
      <div
        className="flex items-center gap-3 rounded-xl px-5 py-3"
        style={{
          background: "var(--bg-secondary)",
          backdropFilter: "blur(8px)",
          border: `1px solid ${isLegendary ? "#FFD700" : "var(--border-subtle)"}`,
          borderLeft: `4px solid #FFD700`,
          maxWidth: 360,
          animation:
            phase === "entering"
              ? "toast-slide-up 300ms ease-out forwards"
              : phase === "exiting"
                ? "toast-fade-out 500ms ease-in forwards"
                : undefined,
          boxShadow: isLegendary
            ? "0 4px 24px rgba(255,215,0,0.2)"
            : "0 4px 16px rgba(0,0,0,0.3)",
        }}
      >
        <span className="text-3xl flex-shrink-0">{currentItemRef.current.emoji}</span>
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: "#FFD700" }}>
            {isLegendary ? "⭐ Legendary Milestone" : "Milestone Unlocked"}
          </p>
          <p className="text-sm font-semibold text-[var(--text-primary)]">{currentItemRef.current.name}</p>
          <p className="text-xs text-[var(--text-secondary)]">{currentItemRef.current.description}</p>
        </div>
      </div>
    </div>
  );
}

/** Hook to manage the toast queue */
export function useMilestoneToastQueue() {
  const [queue, setQueue] = useState<ToastItem[]>([]);

  const enqueue = useCallback((item: ToastItem) => {
    setQueue((prev) => [...prev, item]);
  }, []);

  const enqueueMany = useCallback((items: ToastItem[]) => {
    if (items.length === 0) return;
    setQueue((prev) => [...prev, ...items]);
  }, []);

  const dismiss = useCallback(() => {
    setQueue((prev) => prev.slice(1));
  }, []);

  return { queue, enqueue, enqueueMany, dismiss };
}
