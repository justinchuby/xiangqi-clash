/**
 * Difficulty selector — segmented control for 4 difficulty levels.
 *
 * 🌱 Casual, ⚔️ Standard (default), 🔥 Challenging, 👑 Master.
 * Per-level color tinting when selected (Designer spec).
 * Works in both Play and Watch modes.
 *
 * Phase 10 — Difficulty Tuning.
 */

import { useCallback } from "react";
import { DIFFICULTY_LEVELS, type DifficultyLevel } from "../difficulty";

/** Per-level border color when selected (Designer spec: green/player/orange/gold) */
const LEVEL_COLORS: Record<DifficultyLevel, string> = {
  casual: "#34D399",                      // emerald green
  standard: "var(--player-red-primary)",  // default player color
  challenging: "#F97316",                 // orange
  master: "#FFD700",                      // gold
};

export interface DifficultySelectorProps {
  /** Currently selected difficulty */
  value: DifficultyLevel;
  /** Called when difficulty changes */
  onChange: (level: DifficultyLevel) => void;
}

export function DifficultySelector({ value, onChange }: DifficultySelectorProps) {
  const handleClick = useCallback(
    (level: DifficultyLevel) => {
      onChange(level);
    },
    [onChange],
  );

  const selected = DIFFICULTY_LEVELS.find((d) => d.key === value);

  return (
    <div className="space-y-2">
      <label className="text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
        🎯 Difficulty
      </label>

      {/* Segmented control */}
      <div
        className="flex gap-1"
        role="radiogroup"
        aria-label="Difficulty level"
        data-testid="difficulty-selector"
      >
        {DIFFICULTY_LEVELS.map(({ key, emoji, label }) => (
          <button
            key={key}
            role="radio"
            aria-checked={value === key}
            onClick={() => handleClick(key)}
            data-testid={`difficulty-${key}`}
            className={`flex-1 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
              value === key
                ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
            }`}
            style={value === key ? { border: `1px solid ${LEVEL_COLORS[key]}` } : undefined}
          >
            <span className="block">{emoji}</span>
            <span className="block">{label}</span>
          </button>
        ))}
      </div>

      {/* Description line */}
      {selected && (
        <p className="text-xs text-[var(--text-tertiary)] text-center" data-testid="difficulty-description">
          {selected.description}
        </p>
      )}
    </div>
  );
}
