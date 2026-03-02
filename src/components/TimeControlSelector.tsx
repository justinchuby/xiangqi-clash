/**
 * Time control selector — segmented control for presets + custom sliders.
 *
 * 4 presets: ⚡ Blitz (3+2), 🕐 Rapid (10+5), 🏛️ Classical (30+0), ♾️ None
 * Custom option: 1-60 min slider + 0-30s increment slider.
 * Play mode only (not shown in Watch mode).
 *
 * Phase 9 — Time Controls.
 */

import { useState, useCallback } from "react";
import { TIME_PRESETS } from "../hooks/useChessClock";
import type { TimeControlConfig, TimePreset } from "../hooks/useChessClock";

export interface TimeControlSelectorProps {
  /** Currently selected preset */
  value: TimePreset;
  /** Called when preset or custom config changes */
  onChange: (preset: TimePreset, config: TimeControlConfig) => void;
}

const PRESET_LABELS: { key: TimePreset; emoji: string; label: string; desc: string }[] = [
  { key: "none",      emoji: "♾️",  label: "None",      desc: "No time limit" },
  { key: "blitz",     emoji: "⚡",  label: "Blitz",     desc: "3 min + 2s" },
  { key: "rapid",     emoji: "🕐",  label: "Rapid",     desc: "10 min + 5s" },
  { key: "classical", emoji: "🏛️", label: "Classical", desc: "30 min" },
];

function formatTime(seconds: number): string {
  if (seconds >= 60) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m}m ${s}s` : `${m} min`;
  }
  return `${seconds}s`;
}

export function TimeControlSelector({ value, onChange }: TimeControlSelectorProps) {
  const [showCustom, setShowCustom] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(10);
  const [customIncrement, setCustomIncrement] = useState(5);

  const handlePresetClick = useCallback(
    (preset: TimePreset) => {
      setShowCustom(false);
      onChange(preset, TIME_PRESETS[preset]);
    },
    [onChange],
  );

  const handleCustomChange = useCallback(
    (minutes: number, increment: number) => {
      setCustomMinutes(minutes);
      setCustomIncrement(increment);
      // Custom uses "none" preset key but with actual time values
      onChange("none", { initialTime: minutes * 60, increment });
    },
    [onChange],
  );

  return (
    <div className="space-y-2">
      <label className="text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">
        ⏱ Time Control
      </label>

      {/* Segmented control */}
      <div className="flex gap-1" role="radiogroup" aria-label="Time control preset">
        {PRESET_LABELS.map(({ key, emoji, label }) => (
          <button
            key={key}
            role="radio"
            aria-checked={value === key && !showCustom}
            onClick={() => handlePresetClick(key)}
            className={`flex-1 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
              value === key && !showCustom
                ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
                : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <span className="block">{emoji}</span>
            <span className="block">{label}</span>
          </button>
        ))}

        {/* Custom button */}
        <button
          role="radio"
          aria-checked={showCustom}
          onClick={() => {
            setShowCustom(true);
            handleCustomChange(customMinutes, customIncrement);
          }}
          className={`flex-1 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
            showCustom
              ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--player-red-primary)]"
              : "bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[var(--text-secondary)]"
          }`}
        >
          <span className="block">⚙️</span>
          <span className="block">Custom</span>
        </button>
      </div>

      {/* Description line */}
      {!showCustom && value !== "none" && (
        <p className="text-xs text-[var(--text-tertiary)] text-center">
          {PRESET_LABELS.find((p) => p.key === value)?.desc}
          {TIME_PRESETS[value].increment > 0 && (
            <span
              className="ml-1"
              title="Fischer increment — you gain this time after each move"
            >
              (+{TIME_PRESETS[value].increment}s per move)
            </span>
          )}
        </p>
      )}

      {/* Custom sliders */}
      {showCustom && (
        <div className="space-y-2 p-2 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
          <div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1">
              <span>Base time</span>
              <span className="tabular-nums">{formatTime(customMinutes * 60)}</span>
            </div>
            <input
              type="range"
              min={1}
              max={60}
              value={customMinutes}
              onChange={(e) => handleCustomChange(Number(e.target.value), customIncrement)}
              className="w-full accent-[var(--player-red-primary)]"
              aria-label="Base time in minutes"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1">
              <span>Increment</span>
              <span className="tabular-nums">{customIncrement > 0 ? `+${customIncrement}s` : "None"}</span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              value={customIncrement}
              onChange={(e) => handleCustomChange(customMinutes, Number(e.target.value))}
              className="w-full accent-[var(--player-red-primary)]"
              aria-label="Fischer increment in seconds"
            />
          </div>
        </div>
      )}
    </div>
  );
}
