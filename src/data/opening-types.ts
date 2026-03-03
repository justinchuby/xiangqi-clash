/**
 * Opening book types for Xiangqi Clash.
 *
 * Defines the opening data structure, classification system,
 * archetype affinity scores, and badge state machine.
 *
 * Phase 16.
 */

import type { ArchetypeId } from "../archetypes";

// === Opening Classification ===

/** Opening classification — drives badge chip color */
export type OpeningClassification =
  | "aggressive"
  | "positional"
  | "defensive"
  | "flexible"
  | "sharp"
  | "unorthodox";

/** Chip color per classification */
export const CLASSIFICATION_COLORS: Record<OpeningClassification, string> = {
  aggressive: "#F87171",
  positional: "#60A5FA",
  defensive: "#2DD4BF",
  flexible: "#FBBF24",
  sharp: "#A78BFA",
  unorthodox: "#34D399",
};

/** Chip label per classification */
export const CLASSIFICATION_LABELS: Record<OpeningClassification, string> = {
  aggressive: "Aggressive",
  positional: "Positional",
  defensive: "Defensive",
  flexible: "Flexible",
  sharp: "Sharp",
  unorthodox: "Unorthodox",
};

// === Opening Entry ===

export interface OpeningEntry {
  /** Unique identifier (e.g., "central-cannon") */
  id: string;
  /** English name */
  name: string;
  /** Chinese name (e.g., "中炮") */
  chineseName: string;
  /** Classification for badge chip color */
  classification: OpeningClassification;
  /** Brief tactical description shown on badge */
  flavorText: string;
  /** Affinity scores per archetype (0.0-1.0). Higher = more preferred. */
  archetypeAffinity: Record<ArchetypeId, number>;
  /** UCCI move sequence that defines this opening (e.g., ["h2e2"]) */
  moves: string[];
}

// === Badge State Machine ===

/** Badge display phases */
export type BadgePhase =
  | "detecting"   // Moves 1-3: looking for opening match
  | "recognized"  // Opening detected: 300ms fade-in, display badge
  | "locked"      // Opening locked: badge visible until move 12
  | "hidden";     // Move 12+: 500ms fade-out, badge gone

/** Recognized opening with metadata for display */
export interface RecognizedOpening {
  entry: OpeningEntry;
  /** Move number when the opening was first recognized */
  detectedAtMove: number;
  /** Which side played this opening (first mover) */
  side: "red" | "black";
}

// === Constants ===

/** Badge auto-hides after this move number */
export const BADGE_HIDE_MOVE = 12;

/** Fade-in duration when opening recognized (ms) */
export const BADGE_FADE_IN_MS = 300;

/** Fade-out duration at move 12 (ms) */
export const BADGE_FADE_OUT_MS = 500;

/** Affinity threshold for "Favored" indicator */
export const AFFINITY_FAVORED_THRESHOLD = 0.7;

/** Affinity threshold below which "Unfamiliar" shows */
export const AFFINITY_UNFAMILIAR_THRESHOLD = 0.4;

// === Discovery Counter ===

/** localStorage key for tracking unique openings seen */
export const OPENING_DISCOVERY_KEY = "xiangqi-clash-opening-discoveries";

/** Load discovered opening IDs from localStorage */
export function loadDiscoveredOpenings(): Set<string> {
  try {
    const raw = localStorage.getItem(OPENING_DISCOVERY_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(arr);
  } catch {
    return new Set();
  }
}

/** Save a newly discovered opening ID to localStorage */
export function recordDiscovery(openingId: string): number {
  const discoveries = loadDiscoveredOpenings();
  discoveries.add(openingId);
  const arr = [...discoveries];
  try {
    localStorage.setItem(OPENING_DISCOVERY_KEY, JSON.stringify(arr));
  } catch { /* ignore */ }
  return arr.length;
}
