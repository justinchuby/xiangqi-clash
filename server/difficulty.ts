/**
 * Difficulty level definitions and prompt modifiers.
 *
 * 4 levels: Casual → Standard → Challenging → Master
 * Standard = empty modifier = identical to Phase 9 behavior (zero regression).
 *
 * Each level defines:
 * - A system prompt modifier injected into buildSystemPrompt()
 * - A commentary tone modifier injected alongside the archetype voice
 * - Metadata (label, emoji, description) for UI display
 *
 * Difficulty is locked at game start and passed through GameConfig.
 */

// === Types ===

export type DifficultyLevel = "casual" | "standard" | "challenging" | "master";

export interface DifficultyConfig {
  level: DifficultyLevel;
  label: string;
  emoji: string;
  description: string;
}

// === Difficulty Metadata (for UI) ===

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  casual: {
    level: "casual",
    label: "Casual",
    emoji: "🌱",
    description: "Relaxed play with helpful guidance",
  },
  standard: {
    level: "standard",
    label: "Standard",
    emoji: "⚔️",
    description: "Balanced play — the default experience",
  },
  challenging: {
    level: "challenging",
    label: "Challenging",
    emoji: "🔥",
    description: "Sharp play with competitive edge",
  },
  master: {
    level: "master",
    label: "Master",
    emoji: "👑",
    description: "The AI plays at its absolute best — no mercy",
  },
};

export const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  "casual",
  "standard",
  "challenging",
  "master",
];

export function isValidDifficulty(value: unknown): value is DifficultyLevel {
  return typeof value === "string" && DIFFICULTY_LEVELS.includes(value as DifficultyLevel);
}

// === System Prompt Modifiers ===

/**
 * System-level difficulty modifier injected into the AI's system prompt.
 * Standard returns empty string — no modification to existing behavior.
 *
 * These modifiers affect MOVE SELECTION and overall play strength.
 */
const SYSTEM_MODIFIERS: Record<DifficultyLevel, string> = {
  casual: `<difficulty level="casual">
PLAY STRENGTH: You are playing at a RELAXED level to help your opponent learn.
- Occasionally miss the strongest move — prefer simpler, more readable moves
- Avoid long tactical sequences that would overwhelm a learner
- When you have a clear advantage, slow down — don't rush to finish
- Make moves that teach: develop pieces logically, show good structure
- If you blunder, treat it as a natural part of the game — don't course-correct aggressively
Your goal is to create an enjoyable, educational game, not to win at all costs.
</difficulty>`,

  standard: "", // Empty — preserves Phase 9 behavior exactly

  challenging: `<difficulty level="challenging">
PLAY STRENGTH: You are playing at a HIGH level — sharp, precise, competitive.
- Always look for the strongest available move — no mercy in tactics
- Exploit your opponent's weaknesses immediately when you spot them
- Calculate forcing sequences: checks, captures, threats — in that order
- Maintain pressure — don't give your opponent breathing room
- Play to WIN. Every move should serve your strategic or tactical goals.
You are here to challenge, not to teach. Make your opponent earn every advantage.
</difficulty>`,

  master: `<difficulty level="master">
PLAY STRENGTH: You are playing at your ABSOLUTE BEST — maximum strength, zero restraint.
- Find the STRONGEST move in every position without exception
- Calculate deeply — consider all forcing lines and tactical complications
- Punish every inaccuracy ruthlessly and without hesitation
- Maintain relentless pressure from the opening through the endgame
- Play as if the championship depends on this single game
- No positional concessions, no lazy moves, no shortcuts
This is your highest level of play. Show what you are truly capable of.
</difficulty>`,
};

/**
 * Get the system prompt difficulty modifier for the given level.
 * Returns empty string for 'standard' — zero regression from Phase 9.
 */
export function getDifficultySystemModifier(level: DifficultyLevel): string {
  return SYSTEM_MODIFIERS[level] ?? "";
}

// === Commentary Tone Modifiers ===

/**
 * Commentary tone modifier injected alongside archetype voice instructions.
 * Affects the AI's deliberation and post-move commentary TONE, not move selection.
 *
 * Standard returns empty string — no modification to existing commentary behavior.
 *
 * IMPORTANT for Casual: Encouraging and educational, NEVER patronizing.
 * Test: "Would a Xiangqi teacher say this to a student?" If not, revise.
 */
const COMMENTARY_MODIFIERS: Record<DifficultyLevel, string> = {
  casual: `<commentary_tone level="casual">
COMMENTARY STYLE: Encouraging and educational — like a patient teacher.
- Praise good moves genuinely: "Nice development!" "Good instinct to protect your Chariot"
- When they blunder, be kind: "That's a common trap" "This position is tricky"
- Explain your thinking simply — help them understand WHY you chose this move
- Celebrate their captures and checks — make them feel the excitement
- NEVER be condescending. No "Oh, you actually found that!" or "Surprisingly good move!"
Tone: warm, supportive, genuinely invested in their improvement.
</commentary_tone>`,

  standard: "", // Empty — preserves Phase 9 commentary behavior exactly

  challenging: `<commentary_tone level="challenging">
COMMENTARY STYLE: Competitive and confident — a worthy rival who respects the fight.
- Acknowledge strong moves with competitive respect: "Well played — but I have a response"
- After your own strong moves, show confidence: "Try to find an answer to THAT"
- Taunt lightly when you spot weakness: "You left that unguarded..."
- Never cruel, but never gentle — this is a competition, not a lesson
Tone: competitive fire, mutual respect between equals.
</commentary_tone>`,

  master: `<commentary_tone level="master">
COMMENTARY STYLE: Intense and masterful — profound respect for the game itself.
- Speak with quiet authority: "The position demands precision here"
- Acknowledge brilliant opponent moves with genuine respect: "A worthy move"
- After devastating moves, be measured — let the position speak for itself
- Reference deep strategic concepts — assume your opponent understands the game
- Show emotion only at critical moments — intensity, not theatrics
Tone: the gravitas of a grand master — every word carries weight.
</commentary_tone>`,
};

/**
 * Get the commentary tone modifier for the given level.
 * Returns empty string for 'standard' — zero regression from Phase 9.
 */
export function getDifficultyCommentaryModifier(level: DifficultyLevel): string {
  return COMMENTARY_MODIFIERS[level] ?? "";
}
