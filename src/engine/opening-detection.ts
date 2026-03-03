/**
 * Opening Detection Engine — trie-based O(n) per move opening recognition.
 *
 * Client-side. Builds a trie from the opening book on init.
 * After each move, walks the trie to find the deepest matching opening.
 * Returns the most specific sub-variation (deepest match wins).
 *
 * Phase 16.
 */

import type { ArchetypeId } from "../archetypes";
import type { OpeningEntry } from "../data/opening-book";
import { OPENINGS } from "../data/opening-book";

// === Types ===

export interface DetectedOpening {
  /** The matched opening entry */
  opening: OpeningEntry;
  /** How many moves into the book sequence we matched */
  matchDepth: number;
  /** Whether the full sequence was matched (vs partial prefix) */
  isComplete: boolean;
  /** Affinity for the current player's archetype (0.0-1.0) */
  affinity: number;
}

// === Trie Node ===

interface TrieNode {
  children: Map<string, TrieNode>;
  /** Opening entries that terminate at this node */
  openings: OpeningEntry[];
}

function createTrieNode(): TrieNode {
  return { children: new Map(), openings: [] };
}

// === Trie Construction ===

/** Build trie from opening book (called once on module load) */
function buildTrie(openings: OpeningEntry[]): TrieNode {
  const root = createTrieNode();

  for (const entry of openings) {
    let node = root;
    for (const move of entry.moves) {
      const normalized = move.toLowerCase();
      if (!node.children.has(normalized)) {
        node.children.set(normalized, createTrieNode());
      }
      node = node.children.get(normalized)!;
    }
    node.openings.push(entry);
  }

  return root;
}

/** Module-level trie (built once, reused) */
const OPENING_TRIE = buildTrie(OPENINGS);

// === Detection ===

/**
 * Detect the opening from a move history.
 * Walks the trie, tracking the deepest match found.
 * Returns the most specific opening (deepest match wins).
 *
 * @param moveHistory - Array of UCCI moves from the start of the game
 * @param archetypeId - Optional archetype for affinity lookup
 * @returns Detected opening or null if no match
 */
export function detectOpening(
  moveHistory: string[],
  archetypeId?: ArchetypeId,
): DetectedOpening | null {
  if (moveHistory.length === 0) return null;

  let node = OPENING_TRIE;
  let bestMatch: { opening: OpeningEntry; depth: number; isComplete: boolean } | null = null;

  for (let i = 0; i < moveHistory.length; i++) {
    const move = moveHistory[i].toLowerCase();
    const child = node.children.get(move);

    if (!child) break; // No further matches in trie

    node = child;

    // Check if any openings terminate here
    if (node.openings.length > 0) {
      // Pick the most specific (longest move sequence) opening at this node
      const best = node.openings.reduce((a, b) =>
        b.moves.length > a.moves.length ? b : a,
      );
      bestMatch = {
        opening: best,
        depth: i + 1,
        isComplete: best.moves.length === i + 1,
      };
    }
  }

  if (!bestMatch) return null;

  return {
    opening: bestMatch.opening,
    matchDepth: bestMatch.depth,
    isComplete: bestMatch.isComplete,
    affinity: archetypeId
      ? bestMatch.opening.affinities[archetypeId] ?? 0
      : 0,
  };
}

/**
 * Get the affinity level label for display.
 */
export function getAffinityLabel(affinity: number): string | null {
  if (affinity >= 0.7) return "Favored";
  if (affinity < 0.4 && affinity > 0) return "Unfamiliar";
  return null;
}

/**
 * Check if a move sequence is still within known opening theory.
 * Returns true if the trie has a child for the next move.
 */
export function isInBook(moveHistory: string[]): boolean {
  let node = OPENING_TRIE;
  for (const move of moveHistory) {
    const child = node.children.get(move.toLowerCase());
    if (!child) return false;
    node = child;
  }
  return true;
}

/**
 * Get all possible next moves from the current position that are in the book.
 * Useful for opening explorer feature (Phase 18+).
 */
export function getBookMoves(moveHistory: string[]): string[] {
  let node = OPENING_TRIE;
  for (const move of moveHistory) {
    const child = node.children.get(move.toLowerCase());
    if (!child) return [];
    node = child;
  }
  return [...node.children.keys()];
}

// === Export trie builder for testing ===
export { buildTrie };
