/**
 * ArchetypeDetail — Accordion expansion showing per-archetype stats.
 *
 * Shows WLDBar, per-difficulty breakdown, per-opponent mini bars,
 * average moves, brilliant/blunder rates.
 *
 * Phase 12 — Archetype Leaderboard.
 */

import { getArchetype, ARCHETYPE_IDS, type ArchetypeId } from "../archetypes";
import type { LeaderboardEntry, MatchupGridResponse } from "../data/leaderboard-types";
import { ChineseSeal } from "./ChineseSeal";

export interface ArchetypeDetailProps {
  entry: LeaderboardEntry;
  matchups: MatchupGridResponse | null;
}

/** WLDBar (reused pattern from StatsOverlay) */
function WLDBar({ wins, losses, draws }: { wins: number; losses: number; draws: number }) {
  const total = wins + losses + draws;
  if (total === 0) return <div className="h-2 rounded-full bg-[var(--bg-tertiary)]" />;

  const winPct = (wins / total) * 100;
  const lossPct = (losses / total) * 100;
  const drawPct = (draws / total) * 100;

  return (
    <div
      className="flex h-2 rounded-full overflow-hidden"
      role="meter"
      aria-label={`${wins}W ${losses}L ${draws}D`}
      data-testid="wld-bar"
    >
      {winPct > 0 && <div style={{ width: `${winPct}%`, background: "#34D399" }} />}
      {drawPct > 0 && <div style={{ width: `${drawPct}%`, background: "#6B7280" }} />}
      {lossPct > 0 && <div style={{ width: `${lossPct}%`, background: "#F87171" }} />}
    </div>
  );
}

/** Win rate text color */
function rateColor(rate: number): string {
  if (rate > 55) return "#34D399";
  if (rate < 45) return "#F87171";
  return "var(--text-primary)";
}

export function ArchetypeDetail({ entry, matchups }: ArchetypeDetailProps) {
  const arch = getArchetype(entry.id);
  const total = entry.wins + entry.losses + entry.draws;
  const winRate = total > 0 ? (entry.wins / total) * 100 : 0;

  // Per-opponent stats from matchup grid
  const opponents = ARCHETYPE_IDS.filter((id) => id !== entry.id);
  const opponentStats = opponents.map((oppId) => {
    const cell = matchups?.grid[entry.id]?.[oppId];
    const oppTotal = cell ? cell.wins + cell.losses + cell.draws : 0;
    return {
      id: oppId,
      winRate: cell?.winRate ?? 0,
      total: oppTotal,
    };
  });

  return (
    <div
      className="bg-[var(--bg-secondary)] rounded-lg p-4 mt-2 mb-2"
      style={{ animation: "slideDown 150ms ease-out" }}
      data-testid={`archetype-detail-${entry.id}`}
    >
      {/* Header */}
      <div className="flex items-center gap-3 mb-3">
        <ChineseSeal character={arch.seal} color={arch.auraColor} size={36} />
        <span className="text-lg font-bold" style={{ color: arch.auraColor }}>
          {arch.name}
        </span>
      </div>

      {/* Overall W/L/D */}
      <div className="mb-4">
        <p className="text-xs text-[var(--text-secondary)] mb-1" data-testid="detail-overall">
          Overall: {entry.wins}W {entry.losses}L {entry.draws}D ({winRate.toFixed(1)}%)
        </p>
        <WLDBar wins={entry.wins} losses={entry.losses} draws={entry.draws} />
      </div>

      {/* Head-to-Head */}
      {opponentStats.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-medium text-[var(--text-tertiary)] uppercase tracking-wider mb-2">
            Head-to-Head
          </p>
          {opponentStats.map(({ id: oppId, winRate: oppRate, total: oppTotal }) => {
            const oppArch = getArchetype(oppId);
            return (
              <div
                key={oppId}
                className="flex items-center gap-2 text-xs mb-1"
                data-testid={`opponent-${oppId}`}
              >
                <span className="text-[var(--text-tertiary)]">vs</span>
                <ChineseSeal character={oppArch.seal} color={oppArch.auraColor} size={14} />
                <span className="text-[var(--text-secondary)] w-24">{oppArch.name}</span>
                <span
                  className="font-bold tabular-nums"
                  style={{ color: oppTotal > 0 ? rateColor(oppRate) : "var(--text-tertiary)" }}
                >
                  {oppTotal > 0 ? `${Math.round(oppRate)}%` : "—"}
                </span>
                <span className="text-[var(--text-tertiary)] tabular-nums">
                  ({oppTotal} games)
                </span>
                {/* Mini bar */}
                {oppTotal > 0 && (
                  <div className="flex-1 h-1 rounded-full overflow-hidden bg-[var(--bg-tertiary)]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${oppRate}%`, background: oppArch.auraColor }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Stats footer */}
      <div className="text-xs text-[var(--text-tertiary)]" data-testid="detail-stats">
        Avg: {entry.avgMoves.toFixed(1)} moves · ⚡ {(entry.brilliantRate * 100).toFixed(1)}% brilliant
        · 💥 {(entry.blunderRate * 100).toFixed(1)}% blunder
      </div>
    </div>
  );
}
