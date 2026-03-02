// @vitest-environment jsdom
/**
 * Tests for replay codec — encode/decode ReplayData to/from URL-safe strings.
 *
 * Covers: roundtrip, compression, version check, validation, URL helpers,
 * edge cases, corrupted data, empty games.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  encodeReplay,
  decodeReplay,
  buildReplayUrl,
  parseReplayFromHash,
  REPLAY_HASH_PREFIX,
} from "../replay-codec";
import type { ReplayData } from "../replay-types";
import { REPLAY_VERSION } from "../replay-types";

// === Test Fixtures ===

function makeReplayData(overrides?: Partial<ReplayData>): ReplayData {
  return {
    version: REPLAY_VERSION,
    redArchetype: "philosopher",
    blackArchetype: "tactician",
    winner: "red",
    reason: "checkmate",
    moveCount: 3,
    moves: [
      { ucci: "h2e2", eval: 12 },
      { ucci: "b9c7", eval: -8, quality: "great" },
      { ucci: "h0g0", eval: 45, quality: "brilliant", isCapture: true, capturedPiece: "n" },
    ],
    startTime: 1700000000000,
    endTime: 1700000300000,
    ...overrides,
  };
}

// === Roundtrip Tests ===

describe("encodeReplay / decodeReplay", () => {
  it("roundtrips a basic replay", () => {
    const original = makeReplayData();
    const encoded = encodeReplay(original);
    const decoded = decodeReplay(encoded);
    expect(decoded).toEqual(original);
  });

  it("roundtrips a game with all optional fields", () => {
    const original = makeReplayData({
      difficulty: "master",
      timePreset: "blitz",
      timeInitial: 180,
      timeIncrement: 2,
      humanSide: "red",
      humanTimeRemainingMs: 45000,
    });
    const encoded = encodeReplay(original);
    const decoded = decodeReplay(encoded);
    expect(decoded).toEqual(original);
  });

  it("roundtrips a draw game", () => {
    const original = makeReplayData({ winner: "draw", reason: "stalemate" });
    const encoded = encodeReplay(original);
    const decoded = decodeReplay(encoded);
    expect(decoded.winner).toBe("draw");
    expect(decoded.reason).toBe("stalemate");
  });

  it("roundtrips an empty game (0 moves)", () => {
    const original = makeReplayData({ moves: [], moveCount: 0 });
    const encoded = encodeReplay(original);
    const decoded = decodeReplay(encoded);
    expect(decoded.moves).toEqual([]);
    expect(decoded.moveCount).toBe(0);
  });

  it("roundtrips a long game (60 moves)", () => {
    const moves = Array.from({ length: 60 }, (_, i) => ({
      ucci: `a${i % 10}b${(i + 1) % 10}`,
      eval: Math.floor(Math.random() * 200 - 100),
      quality: i % 10 === 0 ? ("brilliant" as const) : undefined,
    }));
    const original = makeReplayData({ moves, moveCount: 60 });
    const encoded = encodeReplay(original);
    const decoded = decodeReplay(encoded);
    expect(decoded.moves.length).toBe(60);
    expect(decoded.moveCount).toBe(60);
  });

  it("preserves all move quality types", () => {
    const moves = [
      { ucci: "a0a1", eval: 100, quality: "brilliant" as const },
      { ucci: "a1a2", eval: 50, quality: "great" as const },
      { ucci: "a2a3", eval: -50, quality: "mistake" as const },
      { ucci: "a3a4", eval: -200, quality: "blunder" as const },
      { ucci: "a4a5", eval: 0 },
    ];
    const original = makeReplayData({ moves, moveCount: 5 });
    const decoded = decodeReplay(encodeReplay(original));
    expect(decoded.moves[0].quality).toBe("brilliant");
    expect(decoded.moves[1].quality).toBe("great");
    expect(decoded.moves[2].quality).toBe("mistake");
    expect(decoded.moves[3].quality).toBe("blunder");
    expect(decoded.moves[4].quality).toBeUndefined();
  });
});

// === Compression ===

describe("compression", () => {
  it("encoded string is shorter than raw JSON", () => {
    const data = makeReplayData();
    const json = JSON.stringify(data);
    const encoded = encodeReplay(data);
    // Compressed + base64 should be shorter than raw JSON for any non-trivial data
    expect(encoded.length).toBeLessThan(json.length);
  });

  it("encoded string is URL-safe (no +, /, = characters)", () => {
    const encoded = encodeReplay(makeReplayData());
    expect(encoded).not.toMatch(/[+/=]/);
  });

  it("encoded string uses only base64url characters", () => {
    const encoded = encodeReplay(makeReplayData());
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("40-move game stays under 500 chars encoded", () => {
    const moves = Array.from({ length: 40 }, (_, i) => ({
      ucci: `a${i % 10}b${(i + 1) % 10}`,
      eval: (i % 20) * 10 - 100,
    }));
    const data = makeReplayData({
      moves,
      moveCount: 40,
      difficulty: "challenging",
      timePreset: "rapid",
    });
    const encoded = encodeReplay(data);
    expect(encoded.length).toBeLessThan(500);
  });
});

// === Version Check ===

describe("version validation", () => {
  it("rejects future version", () => {
    const data = makeReplayData({ version: REPLAY_VERSION + 1 });
    const encoded = encodeReplay(data);
    expect(() => decodeReplay(encoded)).toThrow("Unsupported replay version");
  });

  it("accepts current version", () => {
    const data = makeReplayData({ version: REPLAY_VERSION });
    const decoded = decodeReplay(encodeReplay(data));
    expect(decoded.version).toBe(REPLAY_VERSION);
  });

  it("accepts version 0 (hypothetical older format)", () => {
    const data = makeReplayData({ version: 0 });
    // Version 0 is ≤ REPLAY_VERSION, so it should be accepted
    const decoded = decodeReplay(encodeReplay(data));
    expect(decoded.version).toBe(0);
  });
});

// === Structure Validation ===

describe("structure validation", () => {
  it("rejects data without moves array", () => {
    const data = makeReplayData();
    // Corrupt the data by removing moves
    const corrupted = { ...data, moves: undefined } as unknown as ReplayData;
    const encoded = encodeReplay(corrupted);
    expect(() => decodeReplay(encoded)).toThrow("missing moves array");
  });

  it("rejects data without archetypes", () => {
    const data = makeReplayData();
    const corrupted = { ...data, redArchetype: undefined } as unknown as ReplayData;
    const encoded = encodeReplay(corrupted);
    expect(() => decodeReplay(encoded)).toThrow("missing archetype data");
  });

  it("rejects data without winner", () => {
    const data = makeReplayData();
    const corrupted = { ...data, winner: undefined } as unknown as ReplayData;
    const encoded = encodeReplay(corrupted);
    expect(() => decodeReplay(encoded)).toThrow("missing winner");
  });
});

// === Corrupted Data ===

describe("corrupted data handling", () => {
  it("throws on invalid base64", () => {
    expect(() => decodeReplay("!!!not-base64!!!")).toThrow();
  });

  it("throws on truncated data", () => {
    const encoded = encodeReplay(makeReplayData());
    const truncated = encoded.slice(0, 10);
    expect(() => decodeReplay(truncated)).toThrow();
  });

  it("throws on empty string", () => {
    expect(() => decodeReplay("")).toThrow();
  });

  it("throws on random bytes", () => {
    const random = btoa(String.fromCharCode(...Array.from({ length: 20 }, () => Math.floor(Math.random() * 256))))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(() => decodeReplay(random)).toThrow();
  });
});

// === URL Helpers ===

describe("buildReplayUrl", () => {
  beforeEach(() => {
    // Mock window.location
    Object.defineProperty(window, "location", {
      value: {
        origin: "https://example.com",
        pathname: "/game/",
        hash: "",
      },
      writable: true,
    });
  });

  it("builds a URL with hash prefix", () => {
    const data = makeReplayData();
    const url = buildReplayUrl(data);
    expect(url).toContain("https://example.com/game/");
    expect(url).toContain(REPLAY_HASH_PREFIX);
  });

  it("URL is decodable", () => {
    const data = makeReplayData();
    const url = buildReplayUrl(data);
    const hash = url.split("#")[1];
    const decoded = parseReplayFromHash("#" + hash);
    expect(decoded).toEqual(data);
  });
});

describe("parseReplayFromHash", () => {
  it("returns null for empty hash", () => {
    expect(parseReplayFromHash("")).toBeNull();
  });

  it("returns null for non-replay hash", () => {
    expect(parseReplayFromHash("#/settings")).toBeNull();
  });

  it("returns null for hash prefix with no data", () => {
    expect(parseReplayFromHash(REPLAY_HASH_PREFIX)).toBeNull();
  });

  it("returns null for corrupted replay data", () => {
    expect(parseReplayFromHash(REPLAY_HASH_PREFIX + "corrupted!!!")).toBeNull();
  });

  it("decodes valid replay from hash", () => {
    const data = makeReplayData();
    const encoded = encodeReplay(data);
    const result = parseReplayFromHash(REPLAY_HASH_PREFIX + encoded);
    expect(result).toEqual(data);
  });
});
