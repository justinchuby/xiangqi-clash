/**
 * Content moderation for motto gallery submissions.
 *
 * Three-layer defense:
 * 1. Length limits (1-80 chars text, 0-30 chars display name)
 * 2. Keyword blocklist with character normalization (l33t speak → normalized)
 * 3. Community flagging (handled in database/routes, not here)
 *
 * Uses word-boundary matching to minimize false positives.
 * Tested against ALL MottoPresets.tsx mottos — none should trigger.
 *
 * Phase 13 — Motto Gallery.
 */

/** Character substitution map for l33t speak normalization */
const CHAR_MAP: Record<string, string> = {
  "0": "o",
  "@": "a",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "!": "i",
  "$": "s",
  "+": "t",
};

/** Normalize l33t speak and common character substitutions */
export function normalizeChars(text: string): string {
  return text
    .split("")
    .map((c) => CHAR_MAP[c] || c)
    .join("");
}

/**
 * Blocked terms — word-boundary matching for single words,
 * flexible matching for multi-word phrases.
 *
 * Excludes common chess/game terms (war, kill, strike, cannon, etc.)
 * to avoid false positives on legitimate motto content.
 */
const BLOCKED_TERMS: string[] = [
  // Profanity
  "fuck",
  "shit",
  "bitch",
  "bastard",
  "cunt",
  "dick",
  "cock",
  "pussy",
  "whore",
  "slut",
  "piss",
  "tits",
  "boob",
  "arse",
  // Slurs
  "nigger",
  "nigga",
  "faggot",
  "fag",
  "retard",
  "tranny",
  "chink",
  "spic",
  "kike",
  "dyke",
  // Self-harm / threats
  "kill yourself",
  "kys",
  "suicide",
  // Explicit content
  "porn",
  "hentai",
  "nude",
  "naked",
  // Hate symbols
  "nazi",
  "hitler",
  "sieg heil",
  "white power",
  "white supremacy",
];

/** Compiled regex patterns — word boundary for single words, flexible for phrases */
const BLOCKED_PATTERNS: RegExp[] = BLOCKED_TERMS.map((term) => {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (term.includes(" ")) {
    // Multi-word: match with flexible whitespace
    const parts = escaped.split(/\s+/).join("\\s+");
    return new RegExp(parts, "i");
  }
  // Single word: word-boundary matching
  return new RegExp(`\\b${escaped}\\b`, "i");
});

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

/** Friendly rejection message — does not reveal blocklist */
const REJECTION_MESSAGE =
  "This motto contains language that can't be shared. Try rephrasing.";

/**
 * Check if a motto text passes content moderation.
 * Returns { allowed: true } or { allowed: false, reason: "..." }.
 */
export function isMottoAllowed(text: string): ModerationResult {
  if (text.length < 1 || text.length > 80) {
    return { allowed: false, reason: "Motto must be 1-80 characters" };
  }

  const normalized = normalizeChars(text.toLowerCase());

  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(normalized)) {
      return { allowed: false, reason: REJECTION_MESSAGE };
    }
  }

  return { allowed: true };
}

/**
 * Check text against keyword blocklist only (no length check).
 * Used by chat moderation for messages up to 200 chars.
 */
export function containsBlockedContent(text: string): boolean {
  const normalized = normalizeChars(text.toLowerCase());
  return BLOCKED_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Check if a display name passes moderation.
 * Display names are optional (0-30 chars) but still checked for blocked terms.
 */
export function isDisplayNameAllowed(name: string): ModerationResult {
  if (name.length > 30) {
    return { allowed: false, reason: "Display name must be 0-30 characters" };
  }

  if (name.length === 0) {
    return { allowed: true };
  }

  const normalized = normalizeChars(name.toLowerCase());

  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(normalized)) {
      return { allowed: false, reason: REJECTION_MESSAGE };
    }
  }

  return { allowed: true };
}
