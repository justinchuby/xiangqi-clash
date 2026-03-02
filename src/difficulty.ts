/**
 * Difficulty system — 4 levels with global persistence.
 *
 * Standard = default = identical to pre-Phase 10 behavior (empty prompt modifier).
 * Difficulty is stored globally (not per-archetype) in localStorage.
 *
 * Phase 10 — Difficulty Tuning.
 */

export type DifficultyLevel = "casual" | "standard" | "challenging" | "master";

export interface DifficultyInfo {
  key: DifficultyLevel;
  emoji: string;
  label: string;
  description: string;
}

export const DIFFICULTY_LEVELS: DifficultyInfo[] = [
  { key: "casual",      emoji: "🌱", label: "Casual",      description: "Relaxed play with a forgiving AI" },
  { key: "standard",    emoji: "⚔️",  label: "Standard",    description: "Balanced challenge — default experience" },
  { key: "challenging", emoji: "🔥", label: "Challenging", description: "Sharp, aggressive AI that punishes mistakes" },
  { key: "master",      emoji: "👑", label: "Master",      description: "The AI plays at its absolute best — no mercy" },
];

const STORAGE_KEY = "xiangqi-clash-difficulty";
const DEFAULT_DIFFICULTY: DifficultyLevel = "standard";

/** Load last-used difficulty from localStorage */
export function loadDifficulty(): DifficultyLevel {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && DIFFICULTY_LEVELS.some((d) => d.key === raw)) {
      return raw as DifficultyLevel;
    }
  } catch {
    // localStorage unavailable
  }
  return DEFAULT_DIFFICULTY;
}

/** Save difficulty to localStorage */
export function saveDifficulty(level: DifficultyLevel): void {
  try {
    localStorage.setItem(STORAGE_KEY, level);
  } catch {
    // localStorage unavailable
  }
}

/** Get the DifficultyInfo for a given level */
export function getDifficultyInfo(level: DifficultyLevel): DifficultyInfo {
  return DIFFICULTY_LEVELS.find((d) => d.key === level) ?? DIFFICULTY_LEVELS[1]; // fallback to standard
}

// === Derived constants (canonical source for engine/UI consumers) ===

/** Ordered difficulty keys for progression logic */
export const DIFFICULTY_KEYS: DifficultyLevel[] = DIFFICULTY_LEVELS.map((d) => d.key);

/** Display metadata by level key */
export const DIFFICULTY_META: Record<DifficultyLevel, { emoji: string; label: string }> =
  Object.fromEntries(DIFFICULTY_LEVELS.map((d) => [d.key, { emoji: d.emoji, label: d.label }])) as
  Record<DifficultyLevel, { emoji: string; label: string }>;
