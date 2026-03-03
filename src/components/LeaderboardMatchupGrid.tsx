/**
 * LeaderboardMatchupGrid — 5×5 grid showing head-to-head win rates.
 *
 * Row = archetype playing as Red. Column = opponent.
 * 5-tier color gradient (>65% green → <35% red).
 * Hover tooltip with W/L/D counts. <5 games = reduced opacity.
 *
 * Phase 12 — Archetype Leaderboard.
 */

import { useState } from "react";
import { getArchetype, ARCHETYPE_IDS, type ArchetypeId } from "../archetypes";
import type { MatchupGridResponse, MatchupCell } from "../data/leaderboard-types";
import { ChineseSeal } from "./ChineseSeal";

export interface LeaderboardMatchupGridProps {
  matchups: MatchupGridResponse | null;
  /** Called when a cell is clicked (for inline detail) */
  onCellClick?: (red: ArchetypeId, black: ArchetypeId) => void;
}

/** 5-tier background color based on win rate */
function cellBgColor(rate: number): string {
  if (rate > 65) return "rgba(52, 211, 153, 0.25)";  // strong green
  if (rate > 55) return "rgba(52, 211, 153, 0.12)";  // mild green
  if (rate > 45) return "transparent";                 // neutral
  if (rate > 35) return "rgba(248, 113, 113, 0.12)"; // mild red
  return "rgba(248, 113, 113, 0.25)";                 // strong red
}

/** Text color for win rate */
function cellTextColor(rate: number): string {
  if (rate > 55) return "#34D399"; // green
  if (rate < 45) return "#F87171"; // red
  return "var(--text-primary)";    // neutral
}

/** Get cell data from grid response */
function getCell(
  matchups: MatchupGridResponse,
  red: ArchetypeId,
  black: ArchetypeId,
): MatchupCell | null {
  return matchups.grid[red]?.[black] ?? null;
}

/** Format tooltip with full stats */
function cellTooltip(
  red: ArchetypeId,
  black: ArchetypeId,
  cell: MatchupCell | null,
): string {
  const redName = getArchetype(red).name;
  const blackName = getArchetype(black).name;
  if (!cell || cell.wins + cell.losses + cell.draws === 0) {
    return `${redName} vs ${blackName}: No games`;
  }
  const total = cell.wins + cell.losses + cell.draws;
  return `${redName} vs ${blackName}: ${cell.wins}W ${cell.losses}L ${cell.draws}D (${Math.round(cell.winRate)}%, ${total} games)`;
}

export function LeaderboardMatchupGrid({
  matchups,
  onCellClick,
}: LeaderboardMatchupGridProps) {
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);

  if (!matchups) return null;

  return (
    <div data-testid="leaderboard-matchup-grid">
      <div
        className="grid gap-0.5"
        style={{
          gridTemplateColumns: `auto repeat(${ARCHETYPE_IDS.length}, 1fr)`,
        }}
        role="grid"
        aria-label="Head-to-head matchup grid"
      >
        {/* Top-left empty corner */}
        <div className="flex items-center justify-center bg-[var(--bg-secondary)] rounded-sm p-1" />

        {/* Column headers */}
        {ARCHETYPE_IDS.map((id) => {
          const arch = getArchetype(id);
          return (
            <div
              key={`col-${id}`}
              className="flex flex-col items-center justify-center bg-[var(--bg-secondary)] rounded-sm p-1"
              title={arch.name}
              data-testid={`grid-col-${id}`}
            >
              <ChineseSeal character={arch.seal} color={arch.auraColor} size={20} />
            </div>
          );
        })}

        {/* Data rows */}
        {ARCHETYPE_IDS.map((rowId) => {
          const rowArch = getArchetype(rowId);
          return [
            /* Row header */
            <div
              key={`row-${rowId}`}
              className="flex items-center justify-center bg-[var(--bg-secondary)] rounded-sm p-1"
              title={rowArch.name}
              data-testid={`grid-row-${rowId}`}
            >
              <ChineseSeal character={rowArch.seal} color={rowArch.auraColor} size={20} />
            </div>,

            /* Data cells */
            ...ARCHETYPE_IDS.map((colId) => {
              const isDiagonal = rowId === colId;
              const cell = getCell(matchups, rowId, colId);
              const total = cell ? cell.wins + cell.losses + cell.draws : 0;
              const rate = cell?.winRate ?? 50;
              const cellKey = `${rowId}-${colId}`;
              const isHovered = hoveredCell === cellKey;
              const lowSample = total > 0 && total < 5;

              if (isDiagonal) {
                return (
                  <div
                    key={cellKey}
                    className="flex items-center justify-center rounded-sm text-sm text-[var(--text-tertiary)]"
                    style={{ background: "var(--bg-tertiary)", minWidth: 48, height: 48 }}
                    data-testid={`grid-cell-${rowId}-${colId}`}
                  >
                    —
                  </div>
                );
              }

              return (
                <div
                  key={cellKey}
                  role="gridcell"
                  className="flex items-center justify-center rounded-sm text-sm font-bold tabular-nums cursor-pointer transition-all"
                  style={{
                    background: total > 0 ? cellBgColor(rate) : "transparent",
                    color: total > 0 ? cellTextColor(rate) : "var(--text-tertiary)",
                    minWidth: 48,
                    height: 48,
                    opacity: lowSample ? 0.5 : 1,
                    outline: isHovered ? "2px solid var(--player-red-primary)" : "none",
                    outlineOffset: -1,
                  }}
                  title={cellTooltip(rowId, colId, cell)}
                  aria-label={cellTooltip(rowId, colId, cell)}
                  data-testid={`grid-cell-${rowId}-${colId}`}
                  onClick={() => !isDiagonal && onCellClick?.(rowId, colId)}
                  onMouseEnter={() => setHoveredCell(cellKey)}
                  onMouseLeave={() => setHoveredCell(null)}
                >
                  {total > 0 ? `${Math.round(rate)}%` : "—"}
                </div>
              );
            }),
          ];
        })}
      </div>

      {/* Reading direction label (P0) */}
      <p
        className="text-[10px] text-[var(--text-tertiary)] italic mt-2"
        data-testid="grid-direction-label"
      >
        Win rate shown for Row archetype playing as Red.
      </p>
    </div>
  );
}
