/**
 * 5×5 Archetype Matchup Grid.
 *
 * Rows = your archetype, columns = opponent archetype.
 * Cells show win rate color-coded: cold blue → neutral → hot gold.
 * Diagonal is grayed (mirror matches tracked but visually distinct).
 * Collapsed by default, expandable via "Show matchup details" toggle.
 */

import { useState } from "react";
import { ARCHETYPE_IDS, getArchetype } from "../archetypes";
import type { ArchetypeId } from "../archetypes";
import type { MatchupRecord } from "../hooks/useArchetypeStats";

export interface MatchupGridProps {
  stats: Record<string, MatchupRecord>;
}

/** Generate a sorted matchup key (same as useArchetypeStats) */
function makeKey(a: ArchetypeId, b: ArchetypeId): string {
  return [a, b].sort().join("-vs-");
}

/** Get win rate for archetype `a` vs archetype `b`. Returns 0-1 or null if no games. */
export function getWinRate(
  a: ArchetypeId,
  b: ArchetypeId,
  stats: Record<string, MatchupRecord>,
): number | null {
  const key = makeKey(a, b);
  const record = stats[key];
  if (!record) return null;

  const total = record.winsA + record.winsB + record.draws;
  if (total === 0) return null;

  const [sortedA] = [a, b].sort();
  const wins = a === sortedA ? record.winsA : record.winsB;
  return wins / total;
}

/** Get total games for a matchup pair */
export function getMatchupTotal(
  a: ArchetypeId,
  b: ArchetypeId,
  stats: Record<string, MatchupRecord>,
): number {
  const key = makeKey(a, b);
  const record = stats[key];
  if (!record) return 0;
  return record.winsA + record.winsB + record.draws;
}

/** Interpolate between cold blue → neutral gray → hot gold based on win rate (0-1) */
export function winRateColor(rate: number | null): string {
  if (rate === null) return "var(--bg-tertiary)";
  if (rate < 0.35) return "#60A5FA"; // cold blue — losing
  if (rate < 0.45) return "#93C5FD"; // cool blue
  if (rate < 0.55) return "#6B7280"; // neutral gray
  if (rate < 0.65) return "#FCD34D"; // warm gold
  return "#FBBF24"; // hot gold — winning
}

export function MatchupGrid({ stats }: MatchupGridProps) {
  const [expanded, setExpanded] = useState(false);

  const hasAnyData = ARCHETYPE_IDS.some((a) =>
    ARCHETYPE_IDS.some((b) => getMatchupTotal(a, b, stats) > 0),
  );

  if (!hasAnyData) return null;

  return (
    <div className="mt-4">
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] cursor-pointer"
      >
        {expanded ? "▼ Hide matchup details" : "▶ Show matchup details"}
      </button>

      {expanded && (
        <div className="mt-2 overflow-x-auto">
          <table className="text-xs border-collapse" style={{ minWidth: 320 }}>
            <thead>
              <tr>
                <th className="p-1 text-left text-[var(--text-tertiary)]">You ↓ vs →</th>
                {ARCHETYPE_IDS.map((id) => (
                  <th
                    key={id}
                    className="p-1 text-center"
                    style={{ color: getArchetype(id).auraColor }}
                    title={getArchetype(id).name}
                  >
                    {getArchetype(id).seal}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ARCHETYPE_IDS.map((rowId) => (
                <tr key={rowId}>
                  <td
                    className="p-1 font-medium"
                    style={{ color: getArchetype(rowId).auraColor }}
                    title={getArchetype(rowId).name}
                  >
                    {getArchetype(rowId).seal}
                  </td>
                  {ARCHETYPE_IDS.map((colId) => {
                    const isDiagonal = rowId === colId;
                    const rate = getWinRate(rowId, colId, stats);
                    const total = getMatchupTotal(rowId, colId, stats);
                    const displayRate =
                      rate !== null ? `${Math.round(rate * 100)}%` : "—";

                    return (
                      <td
                        key={colId}
                        className="p-1 text-center rounded"
                        style={{
                          background: isDiagonal
                            ? "var(--bg-tertiary)"
                            : winRateColor(rate),
                          color: isDiagonal
                            ? "var(--text-tertiary)"
                            : rate !== null
                              ? "#1F2937"
                              : "var(--text-tertiary)",
                          opacity: isDiagonal ? 0.5 : 1,
                          minWidth: 44,
                        }}
                        title={
                          isDiagonal
                            ? "Mirror match"
                            : `${getArchetype(rowId).name} vs ${getArchetype(colId).name}: ${displayRate} (${total} games)`
                        }
                      >
                        {total > 0 ? displayRate : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
