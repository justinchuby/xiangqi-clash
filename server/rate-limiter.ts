/**
 * Simple in-memory rate limiter.
 * Limits game submissions to 1 per interval per IP.
 * Phase 12 — Archetype Leaderboard.
 */

const submissions = new Map<string, number>();

/** Default: 10 seconds between submissions per IP */
const DEFAULT_INTERVAL_MS = 10_000;

/**
 * Check if an IP is rate-limited. Returns true if the request is ALLOWED.
 * Records the timestamp if allowed.
 */
export function checkRateLimit(ip: string, intervalMs: number = DEFAULT_INTERVAL_MS): boolean {
  const now = Date.now();
  const lastSubmission = submissions.get(ip);

  if (lastSubmission && now - lastSubmission < intervalMs) {
    return false; // Rate limited
  }

  submissions.set(ip, now);
  return true;
}

/** Clear expired entries (call periodically to prevent memory growth) */
export function cleanupRateLimits(intervalMs: number = DEFAULT_INTERVAL_MS): void {
  const now = Date.now();
  for (const [ip, timestamp] of submissions) {
    if (now - timestamp > intervalMs * 2) {
      submissions.delete(ip);
    }
  }
}

/** Reset all rate limits (for testing) */
export function resetRateLimits(): void {
  submissions.clear();
}
