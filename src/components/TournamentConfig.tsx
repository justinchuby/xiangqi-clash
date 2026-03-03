/**
 * TournamentConfig — archetype selection + bracket preview + start.
 *
 * Select exactly 4 of 5 archetypes. Bracket preview updates live.
 * Difficulty/speed selectors. Start enabled when 4 selected.
 * Remembers last settings via localStorage (SC #47).
 */

import { useState, useEffect, useCallback } from "react";
import { ARCHETYPE_IDS, ARCHETYPES, type ArchetypeId } from "../archetypes";
import { DIFFICULTY_LEVELS, type DifficultyLevel } from "../difficulty";
import { ChineseSeal } from "./ChineseSeal";
import {
  TOURNAMENT_PREFS_KEY,
  EXCLUDED_REACTIONS,
  type TournamentConfig as TConfig,
} from "../data/tournament-types";
import type { SpeedSetting } from "../types";

const SPEED_OPTIONS: { value: SpeedSetting; label: string; emoji: string }[] = [
  { value: "slow", label: "Slow", emoji: "🐢" },
  { value: "medium", label: "Medium", emoji: "⚡" },
  { value: "fast", label: "Fast", emoji: "🚀" },
];

interface TournamentConfigProps {
  onStart: (config: TConfig) => void;
  onBack: () => void;
  /** Called when hovering an archetype card (for voice preview, Phase 17) */
  onArchetypeHover?: (id: ArchetypeId | null) => void;
}

function loadSavedPrefs(): { difficulty: DifficultyLevel; speed: SpeedSetting } {
  try {
    const raw = localStorage.getItem(TOURNAMENT_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        difficulty: parsed.difficulty ?? "standard",
        speed: parsed.speed ?? "medium",
      };
    }
  } catch { /* ignore */ }
  return { difficulty: "standard", speed: "medium" };
}

export function TournamentConfig({ onStart, onBack, onArchetypeHover }: TournamentConfigProps) {
  const savedPrefs = loadSavedPrefs();
  const [selected, setSelected] = useState<Set<ArchetypeId>>(new Set());
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(savedPrefs.difficulty);
  const [speed, setSpeed] = useState<SpeedSetting>(savedPrefs.speed);
  const [include3rdPlace, setInclude3rdPlace] = useState(false);

  // Save prefs when they change (SC #47)
  useEffect(() => {
    localStorage.setItem(TOURNAMENT_PREFS_KEY, JSON.stringify({ difficulty, speed }));
  }, [difficulty, speed]);

  const toggleArchetype = useCallback((id: ArchetypeId) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < 4) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleShuffle = useCallback(() => {
    const shuffled = [...ARCHETYPE_IDS].sort(() => Math.random() - 0.5);
    setSelected(new Set(shuffled.slice(0, 4)));
  }, []);

  const canStart = selected.size === 4;
  const selectedArr = Array.from(selected) as ArchetypeId[];

  const handleStart = useCallback(() => {
    if (!canStart) return;
    onStart({
      archetypes: selectedArr as [ArchetypeId, ArchetypeId, ArchetypeId, ArchetypeId],
      difficulty,
      speed,
      include3rdPlace,
    });
  }, [canStart, selectedArr, difficulty, speed, onStart]);

  return (
    <div
      className="min-h-screen bg-[var(--bg-primary)] flex flex-col items-center px-4 py-8"
      data-testid="tournament-config"
    >
      {/* Header */}
      <div className="text-center mb-6">
        <h1 className="text-xl font-bold text-[var(--text-primary)]">🏆 Tournament Mode</h1>
        <p className="text-xs text-[var(--text-tertiary)] mt-1">
          Select 4 archetypes for single-elimination bracket
        </p>
      </div>

      {/* Archetype selection cards */}
      <div className="flex flex-wrap justify-center gap-3 mb-6" data-testid="archetype-selection">
        {ARCHETYPE_IDS.map(id => {
          const arch = ARCHETYPES[id];
          const isSelected = selected.has(id);
          const isFull = selected.size >= 4 && !isSelected;
          return (
            <button
              key={id}
              onClick={() => toggleArchetype(id)}
              onMouseEnter={() => onArchetypeHover?.(id)}
              onMouseLeave={() => onArchetypeHover?.(null)}
              disabled={isFull}
              className={`
                flex flex-col items-center gap-1 p-3 rounded-lg border-2 cursor-pointer
                transition-all w-[100px]
                ${isSelected
                  ? "border-opacity-100 bg-opacity-10"
                  : "border-transparent bg-[var(--bg-secondary)]"}
                ${isFull ? "opacity-40 cursor-not-allowed" : "hover:bg-[var(--bg-tertiary)]"}
              `}
              style={{
                borderColor: isSelected ? arch.auraColor : "transparent",
                backgroundColor: isSelected ? `${arch.auraColor}15` : undefined,
              }}
              data-testid={`archetype-card-${id}`}
              aria-pressed={isSelected}
            >
              <ChineseSeal character={arch.seal} color={arch.auraColor} size={32} />
              <span className="text-xs font-medium text-[var(--text-primary)]">{arch.title}</span>
              {isSelected && (
                <span
                  className="text-[10px] font-bold"
                  style={{ color: arch.auraColor }}
                  data-testid={`seed-badge-${id}`}
                >
                  Seed #{selectedArr.indexOf(id) + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Shuffle button */}
      <button
        onClick={handleShuffle}
        className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer mb-2"
        data-testid="shuffle-btn"
      >
        🎲 Shuffle Selection
      </button>

      {/* Excluded archetype reaction */}
      {canStart && (() => {
        const excluded = ARCHETYPE_IDS.find(id => !selected.has(id));
        if (!excluded) return null;
        return (
          <p className="text-[10px] text-[var(--text-tertiary)] italic mb-4 text-center" data-testid="excluded-reaction">
            {EXCLUDED_REACTIONS[excluded]}
          </p>
        );
      })()}

      {/* Bracket preview */}
      <div
        className="w-full max-w-md mb-6 p-4 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
        data-testid="bracket-preview"
      >
        <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider mb-2">
          Bracket Preview
        </p>
        {canStart ? (
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-tertiary)] w-16">Semi 1:</span>
              <BracketSlot archetype={selectedArr[0]} />
              <span className="text-[var(--text-tertiary)]">vs</span>
              <BracketSlot archetype={selectedArr[3]} />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-tertiary)] w-16">Semi 2:</span>
              <BracketSlot archetype={selectedArr[1]} />
              <span className="text-[var(--text-tertiary)]">vs</span>
              <BracketSlot archetype={selectedArr[2]} />
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
              <span className="text-[var(--text-tertiary)] w-16">Final:</span>
              <span className="text-[var(--text-tertiary)] italic">Winner vs Winner</span>
            </div>
            <p className="text-[10px] text-[var(--text-tertiary)] italic mt-1">
              Seeded by win rate — #1 vs #4, #2 vs #3
            </p>
          </div>
        ) : (
          <div className="text-xs text-[var(--text-tertiary)] text-center py-4">
            Select {4 - selected.size} more archetype{4 - selected.size !== 1 ? "s" : ""} to preview bracket
          </div>
        )}
      </div>

      {/* Difficulty selector */}
      <div className="w-full max-w-md mb-4" data-testid="difficulty-selector">
        <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider mb-1.5">
          Difficulty
        </p>
        <div className="flex gap-2">
          {DIFFICULTY_LEVELS.map(d => (
            <button
              key={d.key}
              onClick={() => setDifficulty(d.key as DifficultyLevel)}
              className={`flex-1 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                difficulty === d.key
                  ? "bg-[var(--accent-primary)] text-white"
                  : "bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
              }`}
              data-testid={`difficulty-${d.key}`}
            >
              {d.emoji} {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Speed selector */}
      <div className="w-full max-w-md mb-6" data-testid="speed-selector">
        <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider mb-1.5">
          Speed
        </p>
        <div className="flex gap-2">
          {SPEED_OPTIONS.map(s => (
            <button
              key={s.value}
              onClick={() => setSpeed(s.value)}
              className={`flex-1 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                speed === s.value
                  ? "bg-[var(--accent-primary)] text-white"
                  : "bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
              }`}
              data-testid={`speed-${s.value}`}
            >
              {s.emoji} {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3rd place match toggle (SC #2) */}
      <div className="w-full max-w-md mb-6" data-testid="third-place-toggle">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={include3rdPlace}
            onChange={(e) => setInclude3rdPlace(e.target.checked)}
            className="w-4 h-4 accent-[var(--accent-primary)]"
            data-testid="include-3rd-place"
          />
          <span className="text-xs text-[var(--text-secondary)]">Play 3rd place match 🥉</span>
        </label>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button
          onClick={onBack}
          className="px-5 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-tertiary)]"
          data-testid="tournament-back"
        >
          ← Back
        </button>
        <button
          onClick={handleStart}
          disabled={!canStart}
          className={`px-5 py-2 rounded-lg text-sm font-medium cursor-pointer transition-all ${
            canStart
              ? "bg-[var(--accent-primary)] text-white hover:opacity-90"
              : "bg-[var(--bg-tertiary)] text-[var(--text-tertiary)] cursor-not-allowed"
          }`}
          data-testid="tournament-start"
        >
          🏆 Start Tournament
        </button>
      </div>
    </div>
  );
}

/** Mini bracket slot showing archetype seal + name */
function BracketSlot({ archetype }: { archetype: ArchetypeId }) {
  const arch = ARCHETYPES[archetype];
  return (
    <span className="inline-flex items-center gap-1">
      <ChineseSeal character={arch.seal} color={arch.auraColor} size={14} />
      <span className="font-medium text-[var(--text-primary)]">{arch.title}</span>
    </span>
  );
}
