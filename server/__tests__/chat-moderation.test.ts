/**
 * Tests for chat content moderation — thin wrapper on motto keyword filter.
 */

import { describe, it, expect } from "vitest";
import { isChatAllowed } from "../chat-moderation";

describe("isChatAllowed", () => {
  // === Allowed ===

  it("allows normal chat message", () => {
    expect(isChatAllowed("Great move!").allowed).toBe(true);
  });

  it("allows single character", () => {
    expect(isChatAllowed("!").allowed).toBe(true);
  });

  it("allows max-length message (200 chars)", () => {
    expect(isChatAllowed("A".repeat(200)).allowed).toBe(true);
  });

  it("allows chess-themed language", () => {
    expect(isChatAllowed("What a brilliant sacrifice!").allowed).toBe(true);
    expect(isChatAllowed("Red is dominating this game").allowed).toBe(true);
    expect(isChatAllowed("The cannon fork was deadly").allowed).toBe(true);
  });

  // === Blocked ===

  it("blocks profanity", () => {
    expect(isChatAllowed("what the fuck").allowed).toBe(false);
    expect(isChatAllowed("this is shit").allowed).toBe(false);
  });

  it("blocks slurs", () => {
    expect(isChatAllowed("you retard").allowed).toBe(false);
  });

  it("returns 'Message not sent' as rejection reason", () => {
    const result = isChatAllowed("what the fuck");
    expect(result.reason).toBe("Message not sent");
  });

  // === Length ===

  it("rejects empty string", () => {
    expect(isChatAllowed("").allowed).toBe(false);
    expect(isChatAllowed("").reason).toContain("1-200");
  });

  it("rejects >200 chars", () => {
    expect(isChatAllowed("A".repeat(201)).allowed).toBe(false);
  });

  // === 200 char support (not 80 like motto) ===

  it("allows messages between 81-200 chars", () => {
    expect(isChatAllowed("A".repeat(150)).allowed).toBe(true);
  });
});
