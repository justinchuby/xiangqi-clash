/**
 * Chat content moderation — thin wrapper on motto keyword filter.
 *
 * Reuses the same blocklist and character normalization as motto moderation.
 * Differs only in max length (200 chars for chat vs 80 for mottos).
 *
 * Phase 14 — Watch Party.
 */

import { containsBlockedContent } from "./motto-moderation.js";

export interface ChatModerationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Check if a chat message passes content moderation.
 * Returns { allowed: true } or { allowed: false, reason: "..." }.
 */
export function isChatAllowed(text: string): ChatModerationResult {
  if (text.length < 1 || text.length > 200) {
    return { allowed: false, reason: "Message must be 1-200 characters" };
  }

  if (containsBlockedContent(text)) {
    return { allowed: false, reason: "Message not sent" };
  }

  return { allowed: true };
}
