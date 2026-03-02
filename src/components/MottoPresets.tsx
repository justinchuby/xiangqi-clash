/**
 * Preset motto options for quick champion configuration.
 *
 * 12 presets spanning aggressive, positional, philosophical, and fun styles.
 * Each preset has an emoji, text, and a "lean" label for categorization.
 */

export interface MottoPreset {
  emoji: string;
  text: string;
  lean: "aggressive" | "positional" | "balanced" | "fun";
}

export const MOTTO_PRESETS: MottoPreset[] = [
  { emoji: "🔥", text: "Strike first, ask questions never", lean: "aggressive" },
  { emoji: "⚡", text: "Speed is the essence of war", lean: "aggressive" },
  { emoji: "🪜", text: "Chaos is a ladder", lean: "aggressive" },
  { emoji: "⚔️", text: "No piece is safe. No mercy.", lean: "aggressive" },
  { emoji: "🏰", text: "Patience is the highest strategy", lean: "positional" },
  { emoji: "🎯", text: "Control the center, control the game", lean: "positional" },
  { emoji: "🔍", text: "Every position has a truth", lean: "positional" },
  { emoji: "🌊", text: "The river protects those who wait", lean: "positional" },
  { emoji: "🧠", text: "Adapt. Overcome. Checkmate.", lean: "balanced" },
  { emoji: "♟️", text: "I play the board, not the pieces", lean: "balanced" },
  { emoji: "💣", text: "Fortune favors the bold cannon", lean: "fun" },
  { emoji: "👑", text: "My General fears nothing", lean: "fun" },
];

export const MOTTO_MAX_LENGTH = 80;
