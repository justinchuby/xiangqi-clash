/**
 * EmojiReactions — floating emoji overlay for watch party.
 *
 * Renders emoji reactions that float up and fade out over 2 seconds.
 * Positioned absolutely over the board area.
 */

import type { FloatingEmoji } from "../data/watch-party-types";
import { EMOJI_FADE_DURATION } from "../data/watch-party-types";

export interface EmojiReactionsProps {
  emojis: FloatingEmoji[];
}

export function EmojiReactions({ emojis }: EmojiReactionsProps) {
  if (emojis.length === 0) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden"
      data-testid="emoji-overlay"
    >
      {emojis.map(e => {
        const age = Date.now() - e.createdAt;
        const progress = Math.min(age / EMOJI_FADE_DURATION, 1);

        return (
          <div
            key={e.id}
            className="absolute text-2xl"
            style={{
              left: `${e.x}%`,
              bottom: `${progress * 80}%`,
              opacity: 1 - progress,
              transition: `all ${EMOJI_FADE_DURATION}ms ease-out`,
              transform: `translateX(-50%)`,
            }}
            data-testid={`floating-emoji-${e.id}`}
          >
            {e.emoji}
          </div>
        );
      })}
    </div>
  );
}
