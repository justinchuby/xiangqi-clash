/**
 * Thinking bubble — displays the AI's deliberation stream.
 *
 * During Phase 1 of the three-phase turn, this bubble shows
 * the LLM's reasoning as it streams in word-by-word.
 * Dashed pulsing border while streaming, solid border when done.
 */

import type { Side } from "../types";

export interface ThinkingBubbleProps {
  text: string;
  isStreaming: boolean;
  player: Side;
}

export function ThinkingBubble({ text, isStreaming, player }: ThinkingBubbleProps) {
  if (!text) return null;

  const playerColor = `var(--player-${player}-primary)`;

  return (
    <div
      className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full max-w-[240px] px-3 py-2 rounded-lg text-sm z-10"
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
      <p
        className="italic line-clamp-3"
        style={{ color: playerColor }}
      >
        {text}
      </p>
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
