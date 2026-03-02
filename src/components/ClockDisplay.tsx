/**
 * Clock display component — renders time remaining (human) or elapsed (AI).
 *
 * 4-tier visual escalation for human clock:
 *   Normal  (>30s):  default text
 *   Low     (≤30s):  red text + 6% red tint bg
 *   Critical(≤10s):  red text + 12% tint + pulse animation (scale 1.03, 600ms)
 *   Danger  (≤3s):   double-pulse 300ms + glow
 *
 * Fischer increment flash: green "+Ns" with 1600ms fade-up animation.
 * AI display: elapsed time (e.g., "12.3s"), informational only.
 * prefers-reduced-motion: skip pulse, keep color changes.
 */

import type { Side } from "../types";

export interface ClockDisplayProps {
  /** Remaining time in ms (human) or elapsed time in ms (AI) */
  timeMs: number;
  /** Which side this clock belongs to */
  side: Side;
  /** Whether this is the human player's clock (countdown) or AI (elapsed) */
  isHuman: boolean;
  /** Whether clock is actively running */
  isActive: boolean;
  /** Last Fischer increment applied (seconds), null if none */
  lastIncrement: number | null;
  /** Whether time control is enabled at all */
  isEnabled: boolean;
}

/** Format ms as MM:SS, or M:SS.d when < 10s */
export function formatTime(ms: number): string {
  if (ms <= 0) return "0:00.0";
  const totalTenths = Math.floor(ms / 100);
  const totalSeconds = Math.floor(totalTenths / 10);
  if (totalSeconds < 10) {
    const tenths = totalTenths % 10;
    return `${totalSeconds}.${tenths}`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/** Format AI elapsed time as "12.3s" */
export function formatElapsed(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 0.1) return "0.0s";
  return `${seconds.toFixed(1)}s`;
}

type Tier = "normal" | "low" | "critical" | "danger";

function getTier(ms: number): Tier {
  if (ms <= 3000) return "danger";
  if (ms <= 10000) return "critical";
  if (ms <= 30000) return "low";
  return "normal";
}

const TIER_STYLES: Record<Tier, { color: string; bg: string; animation?: string }> = {
  normal: { color: "var(--text-primary)", bg: "transparent" },
  low: { color: "#EF4444", bg: "rgba(239, 68, 68, 0.06)" },
  critical: { color: "#EF4444", bg: "rgba(239, 68, 68, 0.12)" },
  danger: { color: "#EF4444", bg: "rgba(239, 68, 68, 0.12)" },
};

export function ClockDisplay({
  timeMs,
  side,
  isHuman,
  isActive,
  lastIncrement,
  isEnabled,
}: ClockDisplayProps) {
  if (!isEnabled) return null;

  // Human clock: countdown with tier-based styling
  if (isHuman) {
    const tier = getTier(timeMs);
    const style = TIER_STYLES[tier];
    const timedOut = timeMs <= 0;

    // Animation class based on tier
    let animationStyle: string | undefined;
    if (tier === "critical" && isActive) {
      animationStyle = "clock-pulse 600ms ease-in-out infinite";
    } else if (tier === "danger" && isActive) {
      animationStyle = "clock-pulse-fast 300ms ease-in-out infinite";
    }

    // Glow for danger tier
    const glowShadow = tier === "danger" && isActive
      ? "0 0 8px rgba(239, 68, 68, 0.4)"
      : undefined;

    return (
      <div
        className="flex items-center gap-2 rounded-md px-3 py-1.5"
        style={{ background: style.bg }}
        data-testid={`clock-${side}`}
      >
        <span
          className="font-mono text-sm font-semibold tabular-nums"
          style={{
            color: timedOut ? "#EF4444" : style.color,
            animation: animationStyle,
            boxShadow: glowShadow,
          }}
          data-testid={`clock-time-${side}`}
        >
          {formatTime(timeMs)}
        </span>

        {/* Fischer increment flash */}
        {lastIncrement !== null && (
          <span
            className="text-xs font-mono font-semibold"
            style={{
              color: "#34D399",
              animation: "increment-flash 1600ms ease-out forwards",
            }}
            data-testid="increment-flash"
          >
            +{lastIncrement}s
          </span>
        )}
      </div>
    );
  }

  // AI clock: elapsed time (informational only)
  return (
    <div
      className="flex items-center gap-1 rounded-md px-3 py-1.5"
      data-testid={`clock-${side}`}
      title="AI thinking time (informational — no time limit)"
    >
      <span
        className="font-mono text-xs tabular-nums"
        style={{ color: "var(--text-tertiary)" }}
        data-testid={`clock-time-${side}`}
      >
        {isActive ? formatElapsed(timeMs) : "—"}
      </span>
    </div>
  );
}
