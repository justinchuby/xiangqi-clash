/**
 * Tests for rate limiter — in-memory IP-based throttling.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { checkRateLimit, cleanupRateLimits, resetRateLimits } from "../rate-limiter";

beforeEach(() => {
  resetRateLimits();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("checkRateLimit", () => {
  it("allows first request", () => {
    expect(checkRateLimit("1.2.3.4")).toBe(true);
  });

  it("blocks second request within interval", () => {
    expect(checkRateLimit("1.2.3.4")).toBe(true);
    expect(checkRateLimit("1.2.3.4")).toBe(false);
  });

  it("allows request after interval expires", () => {
    expect(checkRateLimit("1.2.3.4", 1000)).toBe(true);
    vi.advanceTimersByTime(1001);
    expect(checkRateLimit("1.2.3.4", 1000)).toBe(true);
  });

  it("tracks different IPs independently", () => {
    expect(checkRateLimit("1.2.3.4")).toBe(true);
    expect(checkRateLimit("5.6.7.8")).toBe(true);
    expect(checkRateLimit("1.2.3.4")).toBe(false);
    expect(checkRateLimit("5.6.7.8")).toBe(false);
  });

  it("respects custom interval", () => {
    expect(checkRateLimit("1.2.3.4", 5000)).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(checkRateLimit("1.2.3.4", 5000)).toBe(false);
    vi.advanceTimersByTime(2001);
    expect(checkRateLimit("1.2.3.4", 5000)).toBe(true);
  });
});

describe("cleanupRateLimits", () => {
  it("removes expired entries", () => {
    checkRateLimit("1.2.3.4", 1000);
    vi.advanceTimersByTime(3000); // > 2x interval
    cleanupRateLimits(1000);
    // Should be allowed again (entry cleaned up)
    expect(checkRateLimit("1.2.3.4", 1000)).toBe(true);
  });

  it("keeps recent entries", () => {
    checkRateLimit("1.2.3.4", 10000);
    vi.advanceTimersByTime(5000); // < 2x interval
    cleanupRateLimits(10000);
    // Still blocked (entry not cleaned up yet)
    expect(checkRateLimit("1.2.3.4", 10000)).toBe(false);
  });
});

describe("resetRateLimits", () => {
  it("clears all entries", () => {
    checkRateLimit("1.2.3.4");
    checkRateLimit("5.6.7.8");
    resetRateLimits();
    expect(checkRateLimit("1.2.3.4")).toBe(true);
    expect(checkRateLimit("5.6.7.8")).toBe(true);
  });
});
