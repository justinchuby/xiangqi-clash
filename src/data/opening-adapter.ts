/**
 * Adapter: converts opening-book.ts DetectedOpening → opening-types.ts RecognizedOpening.
 *
 * Dev A's opening-book.ts uses: nameCN, affinities, description, culturalNote
 * Dev C's opening-types.ts uses: chineseName, archetypeAffinity, flavorText
 *
 * This module bridges the two type systems.
 * Phase 16.
 */

import type { DetectedOpening } from "../engine/opening-detection";
import type { OpeningEntry as BookEntry } from "../data/opening-book";
import type { RecognizedOpening, OpeningEntry as BadgeEntry } from "../data/opening-types";
import type { Side } from "../types";

/** Convert opening-book OpeningEntry to opening-types OpeningEntry */
export function toOpeningTypesEntry(book: BookEntry): BadgeEntry {
  return {
    id: book.id,
    name: book.name,
    chineseName: book.nameCN,
    classification: book.classification as BadgeEntry["classification"],
    flavorText: book.description,
    archetypeAffinity: book.affinities,
    moves: book.moves,
  };
}

/**
 * Convert DetectedOpening (from detection engine) to RecognizedOpening (for OpeningBadge).
 *
 * @param detected - Result from detectOpening()
 * @param moveCount - Current game move count when detected
 * @param side - Which side played the opening (first mover of the detected sequence)
 */
export function toRecognizedOpening(
  detected: DetectedOpening,
  moveCount: number,
  side: Side = "red",
): RecognizedOpening {
  return {
    entry: toOpeningTypesEntry(detected.opening),
    detectedAtMove: moveCount,
    side,
  };
}
