/**
 * Archetype picker — mini card grid for selecting AI behavioral profiles.
 *
 * Shows 5 archetype cards (seal + name). Selected card gets aura border glow.
 * Below the grid: archetype description + W/L/D stats.
 * Designer spec: 48×56px cards, seal character in Noto Serif SC.
 */

import { useCallback } from "react";
import { ARCHETYPES, ARCHETYPE_IDS, type ArchetypeId } from "../archetypes";
import type { ArchetypeWLD } from "../hooks/useArchetypeStats";

export interface ArchetypePickerProps {
  selected: ArchetypeId;
  onSelect: (id: ArchetypeId) => void;
  getRecord: (id: ArchetypeId) => ArchetypeWLD;
  /** Called when hovering an archetype card (for voice preview). null on leave. */
  onArchetypeHover?: (id: ArchetypeId | null) => void;
}

export function ArchetypePicker({ selected, onSelect, getRecord, onArchetypeHover }: ArchetypePickerProps) {
  const archetype = ARCHETYPES[selected];
  const record = getRecord(selected);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const idx = ARCHETYPE_IDS.indexOf(selected);
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = ARCHETYPE_IDS[(idx + 1) % ARCHETYPE_IDS.length];
        onSelect(next);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev = ARCHETYPE_IDS[(idx - 1 + ARCHETYPE_IDS.length) % ARCHETYPE_IDS.length];
        onSelect(prev);
      }
    },
    [selected, onSelect],
  );

  return (
    <div>
      <p className="text-sm text-[var(--text-secondary)] mb-2">
        Choose your style:
      </p>
      <div
        className="flex gap-2 mb-3"
        role="radiogroup"
        aria-label="Archetype selection"
        onKeyDown={handleKeyDown}
      >
        {ARCHETYPE_IDS.map((id) => {
          const arch = ARCHETYPES[id];
          const isSelected = id === selected;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={isSelected}
              aria-label={arch.name}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(id)}
              onMouseEnter={() => onArchetypeHover?.(id)}
              onMouseLeave={() => onArchetypeHover?.(null)}
              className="flex flex-col items-center justify-center rounded-lg cursor-pointer transition-all duration-200"
              style={{
                width: 48,
                height: 56,
                background: isSelected
                  ? `color-mix(in srgb, ${arch.auraColor} 15%, var(--bg-tertiary))`
                  : "var(--bg-tertiary)",
                border: `2px solid ${isSelected ? arch.auraColor : "var(--border-subtle)"}`,
                boxShadow: isSelected
                  ? `0 0 12px color-mix(in srgb, ${arch.auraColor} 40%, transparent)`
                  : undefined,
              }}
            >
              <span
                className="text-lg leading-none"
                style={{
                  fontFamily: "'Noto Serif SC', serif",
                  color: isSelected ? arch.auraColor : "var(--text-secondary)",
                }}
              >
                {arch.seal}
              </span>
              <span
                className="text-[9px] mt-0.5 leading-tight"
                style={{
                  color: isSelected ? "var(--text-primary)" : "var(--text-tertiary)",
                }}
              >
                {arch.name.replace("The ", "")}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected archetype details */}
      <div
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm mb-4"
        style={{
          background: `color-mix(in srgb, ${archetype.auraColor} 8%, var(--bg-tertiary))`,
          border: `1px solid color-mix(in srgb, ${archetype.auraColor} 25%, transparent)`,
        }}
      >
        <span
          className="text-base"
          style={{ fontFamily: "'Noto Serif SC', serif", color: archetype.auraColor }}
        >
          {archetype.seal}
        </span>
        <div className="flex-1 min-w-0">
          <span className="text-[var(--text-primary)] font-medium">
            {archetype.name}
          </span>
          <span className="text-[var(--text-tertiary)] ml-2 text-xs">
            {archetype.description}
          </span>
        </div>
        {(record.wins > 0 || record.losses > 0 || record.draws > 0) && (
          <span className="text-xs text-[var(--text-tertiary)] whitespace-nowrap tabular-nums">
            {record.wins}W {record.losses}L {record.draws}D
          </span>
        )}
      </div>
    </div>
  );
}
