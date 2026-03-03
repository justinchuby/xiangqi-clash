/**
 * Thinking bubble — displays the AI's deliberation stream.
 *
 * During Phase 1 of the three-phase turn, this bubble shows
 * the LLM's reasoning as it arrives (real streaming or instant).
 * Dashed pulsing border while streaming, solid border when done.
 * Shows staggered bouncing dots before text arrives.
 */

import type { Side } from "../types";

export interface ThinkingBubbleProps {
  text: string;
  isStreaming: boolean;
  player: Side;
  /** Archetype aura color for the thinking dots */
  auraColor?: string;
}

/** Staggered bouncing dots shown while waiting for deliberation text */
function ThinkingDots({ color }: { color: string }) {
  return (
    <span className="inline-flex gap-1 items-center h-4" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block w-1.5 h-1.5 rounded-full"
          style={{
            background: color,
            animation: `dot-bounce 900ms ease-in-out ${i * 150}ms infinite`,
          }}
        />
      ))}
    </span>
  );
}

export function ThinkingBubble({ text, isStreaming, player, auraColor }: ThinkingBubbleProps) {
  const playerColor = `var(--player-${player}-primary)`;
  const dotColor = auraColor ?? playerColor;

  // Show dots when streaming hasn't produced text yet
  const showDots = isStreaming && !text;

  if (!text && !showDots) return null;

  return (
    <div
      className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full max-w-[320px] px-3 py-2 rounded-lg text-sm z-10"
      style={{
        background: "var(--bg-tertiary)",
        border: isStreaming
          ? `1.5px dashed color-mix(in srgb, ${playerColor} 60%, transparent)`
          : `1.5px solid ${playerColor}`,
        animation: isStreaming ? "pulse-glow 1.5s ease-in-out infinite" : undefined,
        boxShadow: !isStreaming
          ? `0 0 16px color-mix(in srgb, ${playerColor} 40%, transparent)`
          : undefined,
        transition: "border 150ms ease, box-shadow 300ms ease",
      }}
    >
      {showDots ? (
        <ThinkingDots color={dotColor} />
      ) : (
        <p
          className="italic max-h-[100px] overflow-y-auto"
          style={{
            color: playerColor,
            animation: showDots ? undefined : "fade-in 200ms ease-out",
          }}
        >
          {text}
        </p>
      )}
      {/* Triangle pointer */}
      <div
        className="absolute top-full left-1/2 -translate-x-1/2"
        style={{
          width: 0,
          height: 0,
          borderLeft: "6px solid transparent",
          borderRight: "6px solid transparent",
          borderTop: `6px solid var(--bg-tertiary)`,
        }}
      />
    </div>
  );
}
