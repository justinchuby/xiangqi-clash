/**
 * MottoCard — gallery card displaying a community-submitted motto.
 *
 * Features:
 * - Left aura border (archetype color)
 * - ChineseSeal + archetype name
 * - Motto text
 * - Like heart (toggle), import button, flag icon
 * - Own-motto indicator
 * - Liked/flagged visual state
 */

import { getArchetype, type ArchetypeId } from "../archetypes";
import { ChineseSeal } from "./ChineseSeal";
import { formatTimeAgo } from "../hooks/useLeaderboard";
import type { GalleryMotto } from "../data/gallery-types";

export interface MottoCardProps {
  motto: GalleryMotto;
  onLike: (id: string) => void;
  onImport: (id: string) => void;
  onFlag: (id: string) => void;
}

export function MottoCard({ motto, onLike, onImport, onFlag }: MottoCardProps) {
  const arch = getArchetype(motto.archetype as ArchetypeId);

  return (
    <div
      className="rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-hidden"
      style={{ borderLeftWidth: 3, borderLeftColor: arch.auraColor }}
      data-testid={`motto-card-${motto.id}`}
    >
      <div className="p-4">
        {/* Header: seal + archetype name + time */}
        <div className="flex items-center gap-2 mb-2">
          <ChineseSeal character={arch.seal} color={arch.auraColor} size={20} />
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {arch.name}
          </span>
          {motto.isOwn && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-tertiary)] text-[var(--text-tertiary)]"
              data-testid="own-badge"
            >
              yours
            </span>
          )}
          <span className="ml-auto text-[10px] text-[var(--text-tertiary)]">
            {motto.displayName}
            {motto.createdAt > 0 && (
              <span className="ml-1" data-testid="motto-time-ago">· {formatTimeAgo(motto.createdAt)}</span>
            )}
          </span>
        </div>

        {/* Motto text */}
        <p
          className="text-sm text-[var(--text-primary)] mb-3 leading-relaxed"
          data-testid="motto-text"
        >
          "{motto.text}"
        </p>

        {/* Action bar */}
        <div className="flex items-center gap-3">
          {/* Like button */}
          <button
            onClick={() => onLike(motto.id)}
            className="flex items-center gap-1 text-xs cursor-pointer hover:opacity-80"
            style={{ color: motto.isLiked ? "#F87171" : "var(--text-tertiary)" }}
            aria-label={motto.isLiked ? "Unlike" : "Like"}
            data-testid={`like-btn-${motto.id}`}
          >
            <span>{motto.isLiked ? "❤️" : "🤍"}</span>
            <span className="tabular-nums">{motto.likes}</span>
          </button>

          {/* Import button */}
          <button
            onClick={() => onImport(motto.id)}
            className="flex items-center gap-1 text-xs text-[var(--text-tertiary)] cursor-pointer hover:text-[var(--text-primary)]"
            aria-label="Use this motto"
            data-testid={`import-btn-${motto.id}`}
          >
            <span>📥</span>
            <span className="tabular-nums">{motto.imports}</span>
          </button>

          {/* Flag button (not on own mottos) */}
          {!motto.isOwn && (
            <button
              onClick={() => onFlag(motto.id)}
              className="ml-auto text-xs cursor-pointer hover:opacity-80"
              style={{ color: motto.isFlagged ? "#FBBF24" : "var(--text-tertiary)" }}
              aria-label={motto.isFlagged ? "Flagged" : "Flag this motto"}
              disabled={motto.isFlagged}
              data-testid={`flag-btn-${motto.id}`}
            >
              {motto.isFlagged ? "⚠️" : "🚩"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
