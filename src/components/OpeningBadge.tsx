/**
 * OpeningBadge — displays recognized Xiangqi opening with classification chip.
 *
 * State machine: detecting → recognized → locked → hidden.
 * 32px height, sits below AdvantageBar. 300ms fade-in on recognition,
 * 500ms fade-out at move 12. Chinese + English name, classification chip,
 * archetype affinity indicator, flavor text.
 *
 * SC#40: Affinity indicator (💪 Favored / ⚡ Unfamiliar).
 * SC#43: Chinese names render correctly.
 * Phase 16.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ArchetypeId } from "../archetypes";
import type {
  RecognizedOpening,
  BadgePhase,
  OpeningClassification,
} from "../data/opening-types";
import {
  CLASSIFICATION_COLORS,
  CLASSIFICATION_LABELS,
  BADGE_HIDE_MOVE,
  BADGE_FADE_IN_MS,
  BADGE_FADE_OUT_MS,
  AFFINITY_FAVORED_THRESHOLD,
  AFFINITY_UNFAMILIAR_THRESHOLD,
  recordDiscovery,
  loadDiscoveredOpenings,
} from "../data/opening-types";

// === Props ===

export interface OpeningBadgeProps {
  /** Currently recognized opening (null if none detected yet) */
  opening: RecognizedOpening | null;
  /** Current move number in the game */
  moveCount: number;
  /** Archetype of the player who played the opening (for affinity display) */
  archetypeId?: ArchetypeId;
  /** Show compact mobile layout (Chinese name + emoji only) */
  compact?: boolean;
}

// === Helpers ===

function getAffinityIndicator(
  opening: RecognizedOpening,
  archetypeId: ArchetypeId | undefined,
  t: (key: string) => string,
): { text: string; emoji: string } | null {
  if (!archetypeId) return null;
  const affinity = opening.entry.archetypeAffinity[archetypeId];
  if (affinity >= AFFINITY_FAVORED_THRESHOLD) {
    return { text: t("opening.favored"), emoji: "💪" };
  }
  if (affinity < AFFINITY_UNFAMILIAR_THRESHOLD) {
    return { text: t("opening.unfamiliar"), emoji: "⚡" };
  }
  return null;
}

function isDeviation(
  opening: RecognizedOpening,
  archetypeId: ArchetypeId | undefined,
): boolean {
  if (!archetypeId) return false;
  const affinity = opening.entry.archetypeAffinity[archetypeId];
  return affinity < AFFINITY_UNFAMILIAR_THRESHOLD;
}

function classificationChip(classification: OpeningClassification): {
  color: string;
  label: string;
} {
  return {
    color: CLASSIFICATION_COLORS[classification],
    label: CLASSIFICATION_LABELS[classification],
  };
}

// === Component ===

export function OpeningBadge({
  opening,
  moveCount,
  archetypeId,
  compact = false,
}: OpeningBadgeProps) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<BadgePhase>("detecting");
  const [opacity, setOpacity] = useState(0);
  const [discoveryCount, setDiscoveryCount] = useState(0);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discoveredRef = useRef(false);

  // Load initial discovery count
  useEffect(() => {
    setDiscoveryCount(loadDiscoveredOpenings().size);
  }, []);

  // State machine transitions
  useEffect(() => {
    if (!opening) {
      setPhase("detecting");
      setOpacity(0);
      return;
    }

    // Opening detected → recognized (fade in)
    if (phase === "detecting") {
      setPhase("recognized");
      // Record discovery
      if (!discoveredRef.current) {
        discoveredRef.current = true;
        const count = recordDiscovery(opening.entry.id);
        setDiscoveryCount(count);
      }
      // Animate fade-in
      requestAnimationFrame(() => setOpacity(1));
    }

    // Lock after fade-in completes
    if (phase === "recognized") {
      fadeTimerRef.current = setTimeout(() => {
        setPhase("locked");
      }, BADGE_FADE_IN_MS);
    }

    // Hide at move 12
    if (phase === "locked" && moveCount >= BADGE_HIDE_MOVE) {
      setPhase("hidden");
      setOpacity(0);
      fadeTimerRef.current = setTimeout(() => {
        // Fully hidden after fade-out
      }, BADGE_FADE_OUT_MS);
    }

    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, [opening, phase, moveCount]);

  // Reset on new game (opening becomes null)
  useEffect(() => {
    if (!opening) {
      discoveredRef.current = false;
    }
  }, [opening]);

  // Don't render if no opening detected or fully hidden after fade
  const isVisible = phase !== "detecting" && opening !== null;

  const chip = isVisible ? classificationChip(opening.entry.classification) : null;
  const affinity = isVisible ? getAffinityIndicator(opening, archetypeId, t) : null;
  const deviation = isVisible ? isDeviation(opening, archetypeId) : false;
  const fadeDuration = phase === "recognized"
    ? BADGE_FADE_IN_MS
    : phase === "hidden"
      ? BADGE_FADE_OUT_MS
      : 0;

  // Memoize to avoid recalc every render
  const badgeStyle = useMemo(() => ({
    opacity,
    transition: `opacity ${fadeDuration}ms ease-in-out`,
    height: "32px",
  }), [opacity, fadeDuration]);

  if (!isVisible || !chip) return null;

  // === Compact mobile layout ===
  if (compact) {
    return (
      <div
        className="flex items-center gap-1.5 px-2"
        style={badgeStyle}
        data-testid="opening-badge"
        data-phase={phase}
        lang="zh"
      >
        <span className="text-[10px]">📖</span>
        <span
          className="text-[10px] font-medium text-[var(--text-primary)]"
          data-testid="opening-chinese-name"
        >
          {opening.entry.chineseName}
        </span>
        <span
          className="text-[8px] rounded-full px-1.5 py-0.5 font-medium text-white"
          style={{ backgroundColor: chip.color }}
          data-testid="classification-chip"
        >
          {chip.label}
        </span>
      </div>
    );
  }

  // === Full desktop layout ===
  return (
    <div
      className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]"
      style={badgeStyle}
      data-testid="opening-badge"
      data-phase={phase}
    >
      {/* Book icon */}
      <span className="text-xs">📖</span>

      {/* Opening names (bilingual — SC#43) */}
      <div className="flex items-center gap-1.5">
        <span
          className="text-xs font-medium text-[var(--text-primary)]"
          data-testid="opening-name"
        >
          {opening.entry.name}
        </span>
        <span
          className="text-[10px] text-[var(--text-secondary)]"
          data-testid="opening-chinese-name"
          lang="zh"
        >
          ({opening.entry.chineseName})
        </span>
      </div>

      {/* Classification chip */}
      <span
        className="text-[9px] rounded-full px-1.5 py-0.5 font-medium text-white whitespace-nowrap"
        style={{ backgroundColor: chip.color }}
        data-testid="classification-chip"
      >
        {chip.label}
      </span>

      {/* Archetype affinity indicator (SC#40) */}
      {affinity && (
        <span
          className="text-[9px] text-[var(--text-tertiary)] whitespace-nowrap"
          data-testid="affinity-indicator"
        >
          {affinity.emoji} {affinity.text}
        </span>
      )}

      {/* Deviation indicator */}
      {deviation && !affinity && (
        <span
          className="text-[9px] text-[var(--text-tertiary)] whitespace-nowrap"
          data-testid="deviation-indicator"
        >
          {t("opening.unexpected")}
        </span>
      )}

      {/* Flavor text */}
      <span
        className="text-[9px] text-[var(--text-tertiary)] hidden md:inline truncate max-w-[160px]"
        data-testid="flavor-text"
      >
        {opening.entry.flavorText}
      </span>

      {/* Discovery counter */}
      {discoveryCount > 0 && (
        <span
          className="text-[8px] text-[var(--text-tertiary)] ml-auto whitespace-nowrap"
          data-testid="discovery-counter"
          title={t("opening.discovered", { count: discoveryCount })}
        >
          🔍 {discoveryCount}
        </span>
      )}
    </div>
  );
}
